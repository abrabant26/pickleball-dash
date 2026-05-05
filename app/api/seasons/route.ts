import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const result = await db.execute({ sql: 'SELECT * FROM seasons ORDER BY id DESC', args: [] });
  return NextResponse.json(result.rows);
}

export async function POST(req: NextRequest) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { name, startDate } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: 'Name required' }, { status: 400 });

  const db = getDb();
  await db.execute({ sql: 'UPDATE seasons SET active = 0', args: [] });
  const result = await db.execute({
    sql: 'INSERT INTO seasons (name, start_date, active) VALUES (?, ?, 1)',
    args: [name.trim(), startDate ?? new Date().toISOString().split('T')[0]],
  });

  return NextResponse.json({ id: Number(result.lastInsertRowid) });
}
