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

  const players = db
    .prepare('SELECT * FROM players WHERE season_id = ? ORDER BY name ASC')
    .all(season.id);

  return NextResponse.json(players);
}

export async function POST(req: NextRequest) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { name, isSub } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: 'Name required' }, { status: 400 });

  const db = getDb();
  const season = db
    .prepare('SELECT id FROM seasons WHERE active = 1 ORDER BY id DESC LIMIT 1')
    .get() as { id: number } | undefined;
  if (!season) return NextResponse.json({ error: 'No active season' }, { status: 400 });

  const result = db
    .prepare('INSERT INTO players (name, active, is_sub, season_id) VALUES (?, 1, ?, ?)')
    .run(name.trim(), isSub ? 1 : 0, season.id);

  return NextResponse.json({ id: result.lastInsertRowid, name: name.trim(), isSub: !!isSub });
}
