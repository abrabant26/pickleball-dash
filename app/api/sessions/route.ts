import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const season = db
    .prepare('SELECT id FROM seasons WHERE active = 1 ORDER BY id DESC LIMIT 1')
    .get() as { id: number } | undefined;
  if (!season) return NextResponse.json([]);

  const sessions = db
    .prepare('SELECT * FROM sessions WHERE season_id = ? ORDER BY date DESC')
    .all(season.id);

  return NextResponse.json(sessions);
}

export async function POST(req: NextRequest) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { date, numCourts, numRounds } = await req.json();

  const db = getDb();
  const season = db
    .prepare('SELECT id FROM seasons WHERE active = 1 ORDER BY id DESC LIMIT 1')
    .get() as { id: number } | undefined;
  if (!season) return NextResponse.json({ error: 'No active season' }, { status: 400 });

  const result = db
    .prepare(
      'INSERT INTO sessions (season_id, date, status, num_courts, num_rounds) VALUES (?, ?, ?, ?, ?)'
    )
    .run(season.id, date ?? new Date().toISOString().split('T')[0], 'pending', numCourts ?? 4, numRounds ?? 99);

  return NextResponse.json({ id: result.lastInsertRowid });
}
