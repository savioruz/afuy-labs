import { count, get, run } from '../../shared/db.ts';
import type { SessionUser, User } from './model.ts';

export const countUsers = () => count('SELECT COUNT(*) AS n FROM users');

export function findUser(username: string) {
  return get<User>('SELECT id, username, password_hash, created_at FROM users WHERE username = ?', username);
}

export function insertUser(username: string, passwordHash: string): number {
  return Number(run('INSERT INTO users (username, password_hash) VALUES (?, ?)', username, passwordHash).lastInsertRowid);
}

export function insertSession(token: string, userId: number, expiresAt: string) {
  run('DELETE FROM sessions WHERE expires_at < ?', new Date().toISOString());
  run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', token, userId, expiresAt);
}

export function findSessionUser(token: string) {
  return get<SessionUser>(
    `SELECT u.id, u.username, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`,
    token,
    new Date().toISOString()
  );
}

/** New password; every session of the user ends, so old browsers must sign in again. */
export function saveUserPassword(userId: number, passwordHash: string) {
  run('UPDATE users SET password_hash = ? WHERE id = ?', passwordHash, userId);
  run('DELETE FROM sessions WHERE user_id = ?', userId);
}

export function deleteSession(token: string) {
  run('DELETE FROM sessions WHERE token = ?', token);
}
