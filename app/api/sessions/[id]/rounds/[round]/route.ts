import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string; round: string } }
) {
  const db = getDb();

  const matchesResult = await db.execute({
    sql: `SELECT m.*,
        pa1.name as team_a_p1_name, pa2.name as team_a_p2_name,
        pb1.name as team_b_p1_name, pb2.name as team_b_p2_name
      FROM matches m
      JOIN players pa1 ON pa1.id = m.team_a_p1
      JOIN players pa2 ON pa2.id = m.team_a_p2
      JOIN players pb1 ON pb1.id = m.team_b_p1
      JOIN players pb2 ON pb2.id = m.team_b_p2
      WHERE m.session_id = ? AND m.round = ?
      ORDER BY m.court ASC`,
    args: [params.id, params.round],
  });

  const sitOutsResult = await db.execute({
    sql: `SELECT s.player_id, p.name
      FROM sit_outs s JOIN players p ON p.id = s.player_id
      WHERE s.session_id = ? AND s.round = ?`,
    args: [params.id, params.round],
  });

  return NextResponse.json({ matches: matchesResult.rows, sitOuts: sitOutsResult.rows });
}
