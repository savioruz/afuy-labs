// Single-user local auth: scrypt password hash, random session token in an httpOnly cookie.
import crypto from 'node:crypto';
import { AppError } from '../../shared/errors.ts';
import type { Credentials } from './dto.ts';
import { SESSION_DAYS, type Session, type SessionUser } from './model.ts';
import { countUsers, findSessionUser, findUser, insertSession, insertUser, saveUserPassword } from './repository.ts';

const SCRYPT = { N: 16384, r: 8, p: 1 };

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64, SCRYPT).toString('hex');
  return `scrypt:${SCRYPT.N}:${SCRYPT.r}:${SCRYPT.p}:${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [kind, N, r, p, salt, hash] = stored.split(':');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length, { N: Number(N), r: Number(r), p: Number(p) });
  return crypto.timingSafeEqual(expected, actual);
}

function openSession(userId: number): Session {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  insertSession(token, userId, expires.toISOString());
  return { token, expires };
}

/** Create the only account of this studio and sign it in. */
export function register({ username, password }: Credentials): Session {
  if (countUsers() > 0) throw new AppError('errors.auth.exists');
  return openSession(insertUser(username, hashPassword(password)));
}

/** Forgotten password, from the terminal (scripts/reset-password.mjs). */
export function resetPassword(username: string, password: string) {
  const user = findUser(username);
  if (!user) throw new AppError('errors.auth.noUser', { username });
  if (password.length < 8) throw new AppError('errors.auth.passwordLength');
  saveUserPassword(user.id, hashPassword(password));
}

export function login({ username, password }: Credentials): Session | null {
  const user = findUser(username);
  return user && verifyPassword(password, user.password_hash) ? openSession(user.id) : null;
}

export function sessionUser(token: string | undefined): SessionUser | null {
  return (token && findSessionUser(token)) || null;
}
