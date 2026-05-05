import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { buildLeaderboard } from '@/lib/scoring';
import { generateCourtMatch } from '@/lib/matchmaking';

// No auth required for score entry — per-court links are publicly accessible
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { scoreA, scoreB } = await req.json();

  if (typeof scoreA !== 'number' || typeof scoreB !== 'number') {
    return NextResponse.json({ error: 'Scores must be numbers' }, { status: 400 });
  }
  if (scoreA < 0 || scoreB < 0 || scoreA > 9 || scoreB > 9) {
    return NextResponse.json({ error: 'Scores must be 0-9' }, { status: 400 });
  }
  if (scoreA !== 9 && scoreB !== 9) {
    return NextResponse.json({ error: 'One team must reach 9' }, { status: 400 });
  }
  if (scoreA === scoreB) {
    return NextResponse.json({ error: 'Scores cannot be tied' }, { status: 400 });
  }

  const db = getDb();

  // Fetch match info before updating (need session_id + court for auto-generation)
  const match = db
    .prepare('SELECT id, session_id, court FROM matches WHERE id = ?')
    .get(params.id) as { id: number; session_id: number; court: number } | undefined;

  if (!match) return NextResponse.json({ error: 'Match not found' }, { status: 404 });

  // Save the score
  db.prepare(
    `UPDATE matches SET score_a = ?, score_b = ?, status = 'completed' WHERE id = ?`
  ).run(scoreA, scoreB, params.id);

  // ── Auto-generate the next match for this court ──────────────────────────
  const session = db
    .prepare('SELECT season_id, status FROM sessions WHERE id = ?')
    .get(match.session_id) as { season_id: number; status: string } | undefined;

  if (session && session.status === 'active') {
    // Build present-player list with rankings
    const presentRows = db
      .prepare(
        `SELECT p.id, p.name FROM players p
         JOIN attendance a ON a.player_id = p.id
         WHERE a.session_id = ? AND a.present = 1`
      )
      .all(match.session_id) as { id: number; name: string }[];

    const leaderboard = buildLeaderboard(session.season_id);
    const rankMap = new Map(leaderboard.map((r) => [r.playerId, r.rank]));
    const players = presentRows.map((p) => ({
      id: p.id,
      name: p.name,
      rank: rankMap.get(p.id) ?? 9999,
    }));

    // generateCourtMatch reads the DB for pending/game counts, so the
    // just-completed score is already visible.
    const nextMatch = generateCourtMatch(players, match.session_id, session.season_id, match.court);

    if (nextMatch) {
      const { maxRound } = db
        .prepare('SELECT MAX(round) as maxRound FROM matches WHERE session_id = ?')
        .get(match.session_id) as { maxRound: number | null };

      db.prepare(
        `INSERT INTO matches (session_id, round, court, team_a_p1, team_a_p2, team_b_p1, team_b_p2, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
      ).run(
        match.session_id,
        (maxRound ?? 0) + 1,
        match.court,
        nextMatch.teamA[0],
        nextMatch.teamA[1],
        nextMatch.teamB[0],
        nextMatch.teamB[1]
      );
    }
  }
  // ─────────────────────────────────────────────────────────────────────────

  return NextResponse.json({ ok: true });
}

/**
 * PUT /api/matches/:id
 * Edit the players in a pending match.
 * Body: { teamA: [p1id, p2id], teamB: [p1id, p2id] }
 */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 });

  const { teamA, teamB } = body as { teamA: number[]; teamB: number[] };

  if (
    !Array.isArray(teamA) || teamA.length !== 2 ||
    !Array.isArray(teamB) || teamB.length !== 2 ||
    [...teamA, ...teamB].some((id) => typeof id !== 'number')
  ) {
    return NextResponse.json(
      { error: 'teamA and teamB must each be an array of 2 player IDs' },
      { status: 400 }
    );
  }

  const allFour = [...teamA, ...teamB];
  if (new Set(allFour).size !== 4) {
    return NextResponse.json({ error: 'All four players must be distinct' }, { status: 400 });
  }

  const db = getDb();

  const match = db
    .prepare('SELECT id, session_id, status FROM matches WHERE id = ?')
    .get(params.id) as { id: number; session_id: number; status: string } | undefined;

  if (!match) return NextResponse.json({ error: 'Match not found' }, { status: 404 });
  if (match.status !== 'pending') {
    return NextResponse.json({ error: 'Can only edit pending matches' }, { status: 400 });
  }

  // Verify all four players are present in the session
  const presentIds = new Set(
    (db
      .prepare(
        `SELECT player_id FROM attendance WHERE session_id = ? AND present = 1`
      )
      .all(match.session_id) as { player_id: number }[]).map((r) => r.player_id)
  );

  const missing = allFour.filter((id) => !presentIds.has(id));
  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Player(s) not present in this session: ${missing.join(', ')}` },
      { status: 400 }
    );
  }

  db.prepare(
    `UPDATE matches SET team_a_p1 = ?, team_a_p2 = ?, team_b_p1 = ?, team_b_p2 = ? WHERE id = ?`
  ).run(teamA[0], teamA[1], teamB[0], teamB[1], params.id);

  return NextResponse.json({ ok: true });
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const db = getDb();
  const match = db
    .prepare(
      `SELECT m.*,
         pa1.name as team_a_p1_name, pa2.name as team_a_p2_name,
         pb1.name as team_b_p1_name, pb2.name as team_b_p2_name
       FROM matches m
       JOIN players pa1 ON pa1.id = m.team_a_p1
       JOIN players pa2 ON pa2.id = m.team_a_p2
       JOIN players pb1 ON pb1.id = m.team_b_p1
       JOIN players pb2 ON pb2.id = m.team_b_p2
       WHERE m.id = ?`
    )
    .get(params.id);

  if (!match) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(match);
}
