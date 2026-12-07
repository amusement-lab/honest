import { getEnv } from '../env.ts'

const SALT_BYTES = 16
const KEY_BYTES = 32

/**
 * Tuned for the Cloudflare Workers free plan CPU budget. This is below OWASP's
 * current recommendation (600,000), so pair it with rate limiting and MFA.
 */
const PBKDF2_ITERATIONS = 100_000
const PBKDF2_HASH = 'SHA-256'
const ALGORITHM = 'pbkdf2-sha256'

/** Reject absurd iteration counts from a tampered stored hash. */
const PBKDF2_MAX_ITERATIONS = 2_000_000

/** Stored in each hash so the pepper can be rotated later. */
const PEPPER_VERSION = '1'

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length))
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = ''
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0')
  return hex
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) {
    throw new Error('Invalid hex string')
  }

  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false

  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i]
  }
  return diff === 0
}

/**
 * Mixes the app-wide secret pepper into the value with HMAC-SHA256. The pepper
 * is never stored in the database, so a database leak alone cannot be cracked.
 */
async function applyPepper(value: string, pepper: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pepper) as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(value) as BufferSource,
  )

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
 * `pbkdf2-sha256$i=100000$pv=1$<saltHex>$<derivedKeyHex>`
 */
export async function createHash(value: string): Promise<string> {
  const { PEPPER } = getEnv()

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

  const match = /^i=(\d+)$/.exec(paramsPart)
  const iterations = match ? Number(match[1]) : Number.NaN
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_MAX_ITERATIONS) {
    return false
  }

  const { PEPPER } = getEnv()

  try {
    const salt = hexToBytes(saltHexString)
    const expectedKey = hexToBytes(derivedKeyHexString)
    if (expectedKey.length < 4) return false

    const peppered = await applyPepper(value, PEPPER)
    const derivedKey = await deriveKey(peppered, salt, iterations, expectedKey.length)
    return timingSafeEqual(derivedKey, expectedKey)
  } catch {
    return false
  }
}
