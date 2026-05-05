import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const seasons = db.prepare('SELECT * FROM seasons ORDER BY id DESC').all();
  return NextResponse.json(seasons);
}

export async function POST(req: NextRequest) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { name, startDate } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: 'Name required' }, { status: 400 });

  const db = getDb();
  db.prepare('UPDATE seasons SET active = 0').run();
  const result = db
    .prepare('INSERT INTO seasons (name, start_date, active) VALUES (?, ?, 1)')
    .run(name.trim(), startDate ?? new Date().toISOString().split('T')[0]);

  return NextResponse.json({ id: result.lastInsertRowid });
}
