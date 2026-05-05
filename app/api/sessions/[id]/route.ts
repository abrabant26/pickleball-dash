import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';
import { computeSessionScores } from '@/lib/scoring';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const db = getDb();

  const sessionResult = await db.execute({
    sql: 'SELECT * FROM sessions WHERE id = ?',
    args: [params.id],
  });
  const session = sessionResult.rows[0] as unknown as Record<string, unknown> | undefined;
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const seasonId = session.season_id as number;

  const attendanceResult = await db.execute({
    sql: `SELECT p.id as player_id, p.name, p.is_sub,
        COALESCE(a.present, 0) as present,
        COALESCE(a.sit_out_count, 0) as sit_out_count,
        ss.sub_player_id,
        sp.name as sub_name
      FROM players p
      LEFT JOIN attendance a ON a.player_id = p.id AND a.session_id = ?
      LEFT JOIN session_substitutions ss ON ss.roster_player_id = p.id AND ss.session_id = ?
      LEFT JOIN players sp ON sp.id = ss.sub_player_id
      WHERE p.season_id = ? AND p.active = 1 AND p.is_sub = 0
      ORDER BY p.name ASC`,
    args: [params.id, params.id, seasonId],
  });

  const matchesResult = await db.execute({
    sql: `SELECT m.*,
        pa1.name as team_a_p1_name, pa2.name as team_a_p2_name,
        pb1.name as team_b_p1_name, pb2.name as team_b_p2_name
      FROM matches m
      JOIN players pa1 ON pa1.id = m.team_a_p1
      JOIN players pa2 ON pa2.id = m.team_a_p2
      JOIN players pb1 ON pb1.id = m.team_b_p1
      JOIN players pb2 ON pb2.id = m.team_b_p2
      WHERE m.session_id = ?
      ORDER BY m.round, m.court`,
    args: [params.id],
  });

  const sitOutsResult = await db.execute({
    sql: `SELECT s.round, s.player_id, p.name
      FROM sit_outs s JOIN players p ON p.id = s.player_id
      WHERE s.session_id = ?
      ORDER BY s.round`,
    args: [params.id],
  });

  const scores = await computeSessionScores(Number(params.id));

  return NextResponse.json({
    session,
    attendance: attendanceResult.rows,
    matches: matchesResult.rows,
    sitOuts: sitOutsResult.rows,
    scores,
  });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { status } = await req.json();
  const db = getDb();
  await db.execute({ sql: 'UPDATE sessions SET status = ? WHERE id = ?', args: [status, params.id] });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getDb();
  await db.batch(
    [
      { sql: 'DELETE FROM historical_scores WHERE session_id = ?', args: [params.id] },
      { sql: 'DELETE FROM session_substitutions WHERE session_id = ?', args: [params.id] },
      { sql: 'DELETE FROM sit_outs WHERE session_id = ?', args: [params.id] },
      { sql: 'DELETE FROM matches WHERE session_id = ?', args: [params.id] },
      { sql: 'DELETE FROM attendance WHERE session_id = ?', args: [params.id] },
      { sql: 'DELETE FROM sessions WHERE id = ?', args: [params.id] },
    ],
    'write'
  );

  return NextResponse.json({ ok: true });
}
