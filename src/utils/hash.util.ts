import { bytesToHex, hexToBytes, randomBytes } from '@noble/hashes/utils.js'

const SALT_BYTES = 16
const KEY_BYTES = 32

/** OWASP recommendation for PBKDF2-HMAC-SHA256. */
const PBKDF2_ITERATIONS = 600_000
const PBKDF2_HASH = 'SHA-256'

/** Reject absurd iteration counts from a tampered stored hash. */
const PBKDF2_MAX_ITERATIONS = 2_000_000

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false

  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i]
  }
  return diff === 0
}

async function deriveKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
  keyBytes: number,
): Promise<Uint8Array> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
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
 * Hashes a value using PBKDF2-HMAC-SHA256 from Web Crypto.
 * Returns a self-describing string:
 * `pbkdf2-sha256$i=600000$<saltHex>$<derivedKeyHex>`
 */
export async function createHash(value: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const derivedKey = await deriveKey(value, salt, PBKDF2_ITERATIONS, KEY_BYTES)

  return `pbkdf2-sha256$i=${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(derivedKey)}`
}

/**
 * Verifies a value against a stored PBKDF2 hash.
 * The iteration count and salt are read from the hash itself.
 */
export async function verifyHash(value: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$')
  if (parts.length !== 4) return false

  const [algorithm, paramsPart, saltHexString, derivedKeyHexString] = parts
  if (algorithm !== 'pbkdf2-sha256' || !saltHexString || !derivedKeyHexString) return false

  const match = /^i=(\d+)$/.exec(paramsPart)
  const iterations = match ? Number(match[1]) : Number.NaN
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_MAX_ITERATIONS) {
    return false
  }

  try {
    const salt = hexToBytes(saltHexString)
    const expectedKey = hexToBytes(derivedKeyHexString)
    if (expectedKey.length < 4) return false

    const derivedKey = await deriveKey(value, salt, iterations, expectedKey.length)
    return timingSafeEqual(derivedKey, expectedKey)
  } catch {
    return false
  }
}
