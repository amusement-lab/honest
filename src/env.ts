export type AppEnv = {
  NODE_ENV: string
  PORT: number
  DATABASE_URL: string
  JWT_SECRET: string
  JWT_EXPIRES_IN: string
  PEPPER: string
}

type RawEnv = Record<string, string | undefined>

/** Reads a required environment variable or fails fast. */
function required(raw: RawEnv, name: string): string {
  const value = raw[name]
  if (!value) throw new Error(`${name} is required`)
  return value
}

/**
 * Single source of truth for environment configuration.
 *
 * Import `getEnv` from here instead of touching `process.env` directly so every
 * value is read (and validated) in one place.
 */
export function getEnv(): AppEnv {
  const raw: RawEnv = process.env

  return {
    NODE_ENV: raw.NODE_ENV ?? 'development',
    PORT: Number(required(raw, 'PORT')),
    DATABASE_URL: required(raw, 'DATABASE_URL'),
    JWT_SECRET: required(raw, 'JWT_SECRET'),
    JWT_EXPIRES_IN: required(raw, 'JWT_EXPIRES_IN'),
    PEPPER: required(raw, 'PEPPER'),
  }
}
