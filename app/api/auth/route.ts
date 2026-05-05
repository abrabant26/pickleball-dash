import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const COOKIE_NAME = 'rally_auth';

export async function GET() {
  const authed =
    cookies().get(COOKIE_NAME)?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
  return NextResponse.json({ authed });
}

export async function POST(req: NextRequest) {
  const { password } = await req.json();
  const correctPassword = process.env.ORGANIZER_PASSWORD ?? 'rally2024';

  if (password !== correctPassword) {
    return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
  }

  const secret = process.env.SESSION_SECRET ?? 'dev-secret';
  const cookieStore = cookies();
  cookieStore.set(COOKIE_NAME, secret, {
    httpOnly: true,
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
    sameSite: 'lax',
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const cookieStore = cookies();
  cookieStore.delete(COOKIE_NAME);
  return NextResponse.json({ ok: true });
}
