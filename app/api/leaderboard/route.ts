import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { buildLeaderboard } from '@/lib/scoring';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const season = db
    .prepare('SELECT id, name FROM seasons WHERE active = 1 ORDER BY id DESC LIMIT 1')
    .get() as { id: number; name: string } | undefined;

  if (!season) {
    return NextResponse.json({ sessions: [], rows: [], seasonName: null });
  }

  const sessions = db
    .prepare('SELECT id, date FROM sessions WHERE season_id = ? ORDER BY date ASC')
    .all(season.id) as { id: number; date: string }[];

  const rows = buildLeaderboard(season.id);

  return NextResponse.json({ sessions, rows, seasonName: season.name });
}
