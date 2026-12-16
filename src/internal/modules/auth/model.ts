export interface User {
  id: number;
  username: string;
  password_hash: string;
}

export interface SessionUser {
  id: number;
  username: string;
  expires_at: string;
}

export interface Session {
  token: string;
  expires: Date;
}

export const SESSION_COOKIE = 'afuy_labs_session';
export const SESSION_DAYS = 30;
