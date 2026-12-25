import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config.js';

export interface SessionPayload {
  sub: string;
  email: string;
  /** Session/token version. Bumping the user's token_version revokes all previously issued sessions. */
  tv?: number;
  iat?: number;
  exp?: number;
}

export async function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 10);
}

export function verifyPassword(pw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pw, hash);
}

export function signSession(payload: { sub: string; email: string; tv?: number }): string {
  return jwt.sign(payload, config.sessionSecret, {
    issuer: config.jwtIssuer,
    expiresIn: '7d',
  });
}

export function verifySession(token: string): SessionPayload | null {
  try {
    return jwt.verify(token, config.sessionSecret, {
      issuer: config.jwtIssuer,
    }) as SessionPayload;
  } catch {
    return null;
  }
}
