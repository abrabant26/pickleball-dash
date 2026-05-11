import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const seasonIdParam = searchParams.get('seasonId');

  const db = getDb();

  let seasonId: number;

  if (seasonIdParam) {
    seasonId = Number(seasonIdParam);
  } else {
    const seasonResult = await db.execute({
      sql: 'SELECT id FROM seasons WHERE active = 1 ORDER BY id DESC LIMIT 1',
      args: [],
    });
    const season = seasonResult.rows[0] as unknown as { id: number } | undefined;
    if (!season) return NextResponse.json([]);
    seasonId = season.id;
  }

  const result = await db.execute({
    sql: 'SELECT * FROM players WHERE season_id = ? ORDER BY name ASC',
    args: [seasonId],
  });
  return NextResponse.json(result.rows);
}

export async function POST(req: NextRequest) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { name, isSub } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: 'Name required' }, { status: 400 });

  const db = getDb();
  const seasonResult = await db.execute({
    sql: 'SELECT id FROM seasons WHERE active = 1 ORDER BY id DESC LIMIT 1',
    args: [],
  });
  const season = seasonResult.rows[0] as unknown as { id: number } | undefined;
  if (!season) return NextResponse.json({ error: 'No active season' }, { status: 400 });

  const result = await db.execute({
    sql: 'INSERT INTO players (name, active, is_sub, season_id) VALUES (?, 1, ?, ?)',
    args: [name.trim(), isSub ? 1 : 0, season.id],
  });

  return NextResponse.json({ id: Number(result.lastInsertRowid), name: name.trim(), isSub: !!isSub });
}
