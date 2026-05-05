import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';
import { buildLeaderboard } from '@/lib/scoring';
import { generateCourtMatch, COURTS } from '@/lib/matchmaking';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const sessionId = Number(params.id);
  const db = getDb();

  const sessionResult = await db.execute({
    sql: 'SELECT * FROM sessions WHERE id = ?',
    args: [sessionId],
  });
  const session = sessionResult.rows[0] as unknown as
    | { season_id: number; num_courts: number; status: string }
    | undefined;
  if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

  if (session.status === 'completed') {
    return NextResponse.json({ error: 'Session is already completed' }, { status: 400 });
  }

  const body = await req.json().catch(() => ({})) as { court?: number };
  const singleCourt: number | null = typeof body.court === 'number' ? body.court : null;

  // ── Mode 2: manual single-court generation ────────────────────────────────
  if (singleCourt !== null) {
    if (session.status !== 'active') {
      return NextResponse.json({ error: 'Session is not active' }, { status: 400 });
    }

    const pendingResult = await db.execute({
      sql: `SELECT id FROM matches WHERE session_id = ? AND court = ? AND status = 'pending'`,
      args: [sessionId, singleCourt],
    });
    if (pendingResult.rows.length > 0) {
      return NextResponse.json({ error: 'Court already has a pending match' }, { status: 400 });
    }

    const players = await buildPlayers(sessionId, session.season_id);
    if (players.length < 4) {
      return NextResponse.json({ error: 'Need at least 4 present players' }, { status: 400 });
    }

    const match = await generateCourtMatch(players, sessionId, session.season_id, singleCourt);
    if (!match) {
      return NextResponse.json(
        { error: 'Not enough available players for a new match right now' },
        { status: 400 }
      );
    }

    const maxRoundResult = await db.execute({
      sql: 'SELECT MAX(round) as maxRound FROM matches WHERE session_id = ?',
      args: [sessionId],
    });
    const maxRound = (maxRoundResult.rows[0] as unknown as { maxRound: number | null }).maxRound;

    await db.execute({
      sql: `INSERT INTO matches (session_id, round, court, team_a_p1, team_a_p2, team_b_p1, team_b_p2, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      args: [sessionId, (maxRound ?? 0) + 1, singleCourt, match.teamA[0], match.teamA[1], match.teamB[0], match.teamB[1]],
    });

    return NextResponse.json({ ok: true });
  }

  // ── Mode 1: start session (all courts) ────────────────────────────────────
  const countResult = await db.execute({
    sql: 'SELECT COUNT(*) as cnt FROM matches WHERE session_id = ?',
    args: [sessionId],
  });
  const cnt = (countResult.rows[0] as unknown as { cnt: number }).cnt;
  if (cnt > 0) {
    return NextResponse.json({ error: 'Session already started' }, { status: 400 });
  }

  const players = await buildPlayers(sessionId, session.season_id);
  if (players.length < 4) {
    return NextResponse.json({ error: 'Need at least 4 present players' }, { status: 400 });
  }

  let matchNum = 1;
  const inserts: { sql: string; args: (number | string)[] }[] = [
    { sql: `UPDATE sessions SET status = 'active' WHERE id = ?`, args: [sessionId] },
  ];

  for (const court of COURTS) {
    const match = await generateCourtMatch(players, sessionId, session.season_id, court);
    if (match) {
      inserts.push({
        sql: `INSERT INTO matches (session_id, round, court, team_a_p1, team_a_p2, team_b_p1, team_b_p2, status)
              VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
        args: [sessionId, matchNum++, court, match.teamA[0], match.teamA[1], match.teamB[0], match.teamB[1]],
      });
    }
  }

  await db.batch(inserts, 'write');

  return NextResponse.json({ ok: true });
}

async function buildPlayers(sessionId: number, seasonId: number) {
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT p.id, p.name FROM players p
          JOIN attendance a ON a.player_id = p.id
          WHERE a.session_id = ? AND a.present = 1`,
    args: [sessionId],
  });
  const presentPlayers = result.rows as unknown as { id: number; name: string }[];

  const leaderboard = await buildLeaderboard(seasonId);
  const rankMap = new Map(leaderboard.map((r) => [r.playerId, r.rank]));

  return presentPlayers.map((p) => ({
    id: p.id,
    name: p.name,
    rank: rankMap.get(p.id) ?? 9999,
  }));
}
