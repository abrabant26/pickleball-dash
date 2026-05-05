import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { buildLeaderboard } from '@/lib/scoring';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const seasonResult = await db.execute({
    sql: 'SELECT id, name FROM seasons WHERE active = 1 ORDER BY id DESC LIMIT 1',
    args: [],
  });
  const season = seasonResult.rows[0] as unknown as { id: number; name: string } | undefined;

  if (!season) {
    return NextResponse.json({ sessions: [], rows: [], seasonName: null });
  }

  const sessionsResult = await db.execute({
    sql: 'SELECT id, date FROM sessions WHERE season_id = ? ORDER BY date ASC',
    args: [season.id],
  });
  const sessions = sessionsResult.rows as unknown as { id: number; date: string }[];

  const rows = await buildLeaderboard(season.id);

  return NextResponse.json({ sessions, rows, seasonName: season.name });
}
