import { sign, verify } from 'hono/jwt';

import { getEnv } from '../env.ts';

export type JwtPayload = {
  sub: string;
  email: string;
  username: string;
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

export async function createToken(user: { id: string; email: string; username: string }): Promise<string> {
  const { JWT_SECRET, JWT_EXPIRES_IN } = getEnv();
  const tokenLifetimeSeconds = parseDuration(JWT_EXPIRES_IN);
  const now = Math.floor(Date.now() / 1000);

  return sign(
    {
      sub: user.id,
      email: user.email,
      username: user.username,
      iat: now,
      exp: now + tokenLifetimeSeconds,
    } satisfies JwtPayload,
    JWT_SECRET,
    'HS256',
  );
}

export async function verifyToken(token: string): Promise<JwtPayload> {
  const payload = await verify(token, getEnv().JWT_SECRET, 'HS256');

  if (
    typeof payload.sub !== 'string' ||
    typeof payload.email !== 'string' ||
    typeof payload.username !== 'string'
  ) {
    throw new Error('Invalid token payload');
  }

  return payload as JwtPayload;
}
