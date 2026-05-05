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
  const session = db
    .prepare('SELECT * FROM sessions WHERE id = ?')
    .get(params.id) as Record<string, unknown> | undefined;

  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // LEFT JOIN so all roster players appear even before any attendance is recorded
  const session_row = session as { season_id: number };
  const attendance = db
    .prepare(`
      SELECT p.id as player_id, p.name, p.is_sub,
        COALESCE(a.present, 0) as present,
        COALESCE(a.sit_out_count, 0) as sit_out_count,
        ss.sub_player_id,
        sp.name as sub_name
      FROM players p
      LEFT JOIN attendance a ON a.player_id = p.id AND a.session_id = ?
      LEFT JOIN session_substitutions ss ON ss.roster_player_id = p.id AND ss.session_id = ?
      LEFT JOIN players sp ON sp.id = ss.sub_player_id
      WHERE p.season_id = ? AND p.active = 1 AND p.is_sub = 0
      ORDER BY p.name ASC
    `)
    .all(params.id, params.id, session_row.season_id) as {
      player_id: number; present: number; sit_out_count: number; name: string;
      is_sub: number; sub_player_id: number | null; sub_name: string | null;
    }[];

  const matches = db
    .prepare(`
      SELECT m.*,
        pa1.name as team_a_p1_name, pa2.name as team_a_p2_name,
        pb1.name as team_b_p1_name, pb2.name as team_b_p2_name
      FROM matches m
      JOIN players pa1 ON pa1.id = m.team_a_p1
      JOIN players pa2 ON pa2.id = m.team_a_p2
      JOIN players pb1 ON pb1.id = m.team_b_p1
      JOIN players pb2 ON pb2.id = m.team_b_p2
      WHERE m.session_id = ?
      ORDER BY m.round, m.court
    `)
    .all(params.id);

  const sitOuts = db
    .prepare(`
      SELECT s.round, s.player_id, p.name
      FROM sit_outs s JOIN players p ON p.id = s.player_id
      WHERE s.session_id = ?
      ORDER BY s.round
    `)
    .all(params.id) as { round: number; player_id: number; name: string }[];

  const scores = computeSessionScores(Number(params.id));

  return NextResponse.json({ session, attendance, matches, sitOuts, scores });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { status } = await req.json();
  const db = getDb();
  db.prepare('UPDATE sessions SET status = ? WHERE id = ?').run(status, params.id);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getDb();
  db.transaction(() => {
    db.prepare('DELETE FROM historical_scores WHERE session_id = ?').run(params.id);
    db.prepare('DELETE FROM session_substitutions WHERE session_id = ?').run(params.id);
    db.prepare('DELETE FROM sit_outs WHERE session_id = ?').run(params.id);
    db.prepare('DELETE FROM matches WHERE session_id = ?').run(params.id);
    db.prepare('DELETE FROM attendance WHERE session_id = ?').run(params.id);
    db.prepare('DELETE FROM sessions WHERE id = ?').run(params.id);
  })();

  return NextResponse.json({ ok: true });
}
