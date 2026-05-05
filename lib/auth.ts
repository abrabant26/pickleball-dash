import { cookies } from 'next/headers';

const COOKIE_NAME = 'rally_auth';
const SECRET = process.env.SESSION_SECRET ?? 'dev-secret';

export function checkAuth(): boolean {
  const cookieStore = cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return token === SECRET;
}

export function setAuthCookie() {
  const cookieStore = cookies();
  cookieStore.set(COOKIE_NAME, SECRET, {
    httpOnly: true,
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 1 week
    sameSite: 'lax',
  });
}

export function clearAuthCookie() {
  const cookieStore = cookies();
  cookieStore.delete(COOKIE_NAME);
}
