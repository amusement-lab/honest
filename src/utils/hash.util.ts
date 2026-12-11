import { timingSafeEqual } from 'node:crypto'

import { getEnv } from '../env.ts'

const SALT_BYTES = 16
const KEY_BYTES = 32

/**
 * Highest production count ever issued, so older hashes still verify when the
 * configured count is lowered (for example in tests). Reject anything above it.
 */
const PBKDF2_HISTORICAL_MAX_ITERATIONS = 600_000
const PBKDF2_HASH = 'SHA-256'
const ALGORITHM = 'pbkdf2-sha256'

/**
 * Recorded in each hash so a future pepper rotation can tell which pepper
 * produced it. `verifyHash` currently accepts only this version.
 */
const PEPPER_VERSION = '1'

const encoder = new TextEncoder()

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length))
}

/** JS-standard hex codec (Node 25+ / V8 14); Web Crypto has no hex helpers. */
function bytesToHex(bytes: Uint8Array): string {
  return bytes.toHex()
}

function hexToBytes(hex: string): Uint8Array {
  return Uint8Array.fromHex(hex)
}

/**
 * Mixes the app-wide secret pepper into the value with HMAC-SHA256. The pepper
 * is never stored in the database, so a database leak alone cannot be cracked.
 */
async function applyPepper(value: string, pepper: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pepper) as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )

  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value) as BufferSource)

  return new Uint8Array(signature)
}

async function deriveKey(
  password: Uint8Array,
  salt: Uint8Array,
  iterations: number,
  keyBytes: number,
): Promise<Uint8Array> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    password as BufferSource,
    'PBKDF2',
    false,
    ['deriveBits'],
  )

  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: PBKDF2_HASH, salt: salt as BufferSource, iterations },
    baseKey,
    keyBytes * 8,
  )

  return new Uint8Array(bits)
}

/**
 * Hashes a value using PBKDF2-HMAC-SHA256 from Web Crypto, with the value
 * peppered first. Returns a self-describing string:
 * `pbkdf2-sha256$i=600000$pv=1$<saltHex>$<derivedKeyHex>`
 */
export async function createHash(value: string): Promise<string> {
  const { PEPPER, PBKDF2_ITERATIONS } = getEnv()

  const salt = randomBytes(SALT_BYTES)
  const peppered = await applyPepper(value, PEPPER)
  const derivedKey = await deriveKey(peppered, salt, PBKDF2_ITERATIONS, KEY_BYTES)

  return `${ALGORITHM}$i=${PBKDF2_ITERATIONS}$pv=${PEPPER_VERSION}$${bytesToHex(salt)}$${bytesToHex(derivedKey)}`
}

/**
 * Verifies a value against a stored peppered PBKDF2 hash.
 * The iteration count, pepper version, and salt are read from the hash itself.
 */
export async function verifyHash(value: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$')
  if (parts.length !== 5) return false

  const [algorithm, paramsPart, pepperPart, saltHexString, derivedKeyHexString] = parts
  if (algorithm !== ALGORITHM || !saltHexString || !derivedKeyHexString) return false
  if (pepperPart !== `pv=${PEPPER_VERSION}`) return false

  const { PEPPER, PBKDF2_ITERATIONS } = getEnv()
  const maxIterations = Math.max(PBKDF2_ITERATIONS, PBKDF2_HISTORICAL_MAX_ITERATIONS)

  const match = /^i=(\d+)$/.exec(paramsPart)
  const iterations = match ? Number(match[1]) : Number.NaN
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > maxIterations) {
    return false
  }

  try {
    const salt = hexToBytes(saltHexString)
    const expectedKey = hexToBytes(derivedKeyHexString)
    if (expectedKey.length !== KEY_BYTES) return false

    const peppered = await applyPepper(value, PEPPER)
    const derivedKey = await deriveKey(peppered, salt, iterations, KEY_BYTES)
    return timingSafeEqual(derivedKey, expectedKey)
  } catch {
    return false
  }
}
