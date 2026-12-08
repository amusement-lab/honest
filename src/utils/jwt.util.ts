import { sign, verify } from 'hono/jwt';

import { getEnv } from '../env.ts';
import type { UserRole } from '../modules/user/user.entity.ts';

const { JWT_SECRET: jwtSecret, JWT_EXPIRES_IN: jwtExpiresIn } = getEnv();

export type JwtPayload = {
  sub: string;
  email: string;
  username: string;
  role: UserRole;
  iat: number;
  exp: number;
};

const DURATION_UNITS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 60 * 60,
  d: 24 * 60 * 60,
};

/** Turns values like `7d`, `12h`, `30m`, or `3600` into seconds. */
function parseDuration(value: string): number {
  if (/^\d+$/.test(value)) return Number(value);

  const match = /^(\d+)([smhd])$/.exec(value);
  const amount = match ? Number(match[1]) : Number.NaN;
  const unit = match ? DURATION_UNITS[match[2]] : undefined;

  if (!Number.isInteger(amount) || amount < 1 || unit === undefined) {
    throw new Error(`Invalid JWT_EXPIRES_IN: ${value}`);
  }

  return amount * unit;
}

const tokenLifetimeSeconds = parseDuration(jwtExpiresIn);

export async function createToken(
  user: { id: string; email: string; username: string; role: UserRole },
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  return sign(
    {
      sub: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      iat: now,
      exp: now + tokenLifetimeSeconds,
    } satisfies JwtPayload,
    jwtSecret,
    'HS256',
  );
}

export async function verifyToken(token: string): Promise<JwtPayload> {
  const payload = await verify(token, jwtSecret, 'HS256');

  if (
    typeof payload.sub !== 'string' ||
    typeof payload.email !== 'string' ||
    typeof payload.username !== 'string' ||
    (payload.role !== 'admin' && payload.role !== 'user')
  ) {
    throw new Error('Invalid token payload');
  }

  return payload as JwtPayload;
}
