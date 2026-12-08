import { describe, it, expect } from 'vitest'
import { createHash, verifyHash } from './hash.util.ts'

describe('hash utility', () => {
  it('should hash a password with PBKDF2-SHA256 and embed params and salt', async () => {
    const password = 'mySecretPassword123'
    const hash = await createHash(password)

    expect(hash).toBeDefined()
    const parts = hash.split('$')
    expect(parts).toHaveLength(5)
    expect(parts[0]).toBe('pbkdf2-sha256')
    expect(parts[1]).toMatch(/^i=\d+$/)
    expect(parts[2]).toBe('pv=1')
    expect(parts[3].length).toBe(32) // 16 bytes hex
    expect(parts[4].length).toBe(64) // 32 bytes hex
  })

  it('should not verify when the pepper changes', async () => {
    const password = 'mySecretPassword123'
    const hash = await createHash(password)
    const originalPepper = process.env.PEPPER

    process.env.PEPPER = 'a-different-pepper'
    try {
      expect(await verifyHash(password, hash)).toBe(false)
    } finally {
      process.env.PEPPER = originalPepper
    }
  })

  it('should verify a valid password against its hash', async () => {
    const password = 'mySecretPassword123'
    const hash = await createHash(password)

    const isValid = await verifyHash(password, hash)
    expect(isValid).toBe(true)
  })

  it('should reject an incorrect password', async () => {
    const password = 'mySecretPassword123'
    const hash = await createHash(password)

    const isValid = await verifyHash('wrongPassword', hash)
    expect(isValid).toBe(false)
  })

  it('should return false for invalid hash formats', async () => {
    expect(await verifyHash('password', 'invalidhash')).toBe(false)
    expect(await verifyHash('password', ':')).toBe(false)
    expect(await verifyHash('password', 'nothex:nothex')).toBe(false)
  })

  it('should reject hashes with an implausible iteration count', async () => {
    const password = 'mySecretPassword123'
    const hash = await createHash(password)
    const tampered = hash.replace(/i=\d+/, 'i=600001')

    expect(await verifyHash(password, tampered)).toBe(false)
  })

  it('should produce different hashes for the same password due to random salt', async () => {
    const password = 'samePassword'
    const hash1 = await createHash(password)
    const hash2 = await createHash(password)

    expect(hash1).not.toBe(hash2)
    expect(await verifyHash(password, hash1)).toBe(true)
    expect(await verifyHash(password, hash2)).toBe(true)
  })
})
