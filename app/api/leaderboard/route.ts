import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { buildLeaderboard } from '@/lib/scoring';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const seasonIdParam = searchParams.get('seasonId');

  const db = getDb();

  let season: { id: number; name: string; active: number } | undefined;

  if (seasonIdParam) {
    const result = await db.execute({
      sql: 'SELECT id, name, active FROM seasons WHERE id = ?',
      args: [Number(seasonIdParam)],
    });
    season = result.rows[0] as unknown as typeof season;
  } else {
    const result = await db.execute({
      sql: 'SELECT id, name, active FROM seasons WHERE active = 1 ORDER BY id DESC LIMIT 1',
      args: [],
    });
    season = result.rows[0] as unknown as typeof season;
  }

  if (!season) {
    return NextResponse.json({ sessions: [], rows: [], seasonName: null, seasonId: null, isActive: false });
  }

  const sessionsResult = await db.execute({
    sql: 'SELECT id, date FROM sessions WHERE season_id = ? ORDER BY date ASC',
    args: [season.id],
  });
  const sessions = sessionsResult.rows as unknown as { id: number; date: string }[];

  const rows = await buildLeaderboard(season.id);

  return NextResponse.json({
    sessions,
    rows,
    seasonName: season.name,
    seasonId: season.id,
    isActive: Boolean(season.active),
  });
}
