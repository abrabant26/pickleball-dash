import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { buildLeaderboard } from '@/lib/scoring';
import { generateCourtMatch } from '@/lib/matchmaking';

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

  const matchResult = await db.execute({
    sql: 'SELECT id, session_id, court FROM matches WHERE id = ?',
    args: [params.id],
  });
  const match = matchResult.rows[0] as unknown as { id: number; session_id: number; court: number } | undefined;
  if (!match) return NextResponse.json({ error: 'Match not found' }, { status: 404 });

  await db.execute({
    sql: `UPDATE matches SET score_a = ?, score_b = ?, status = 'completed' WHERE id = ?`,
    args: [scoreA, scoreB, params.id],
  });

  const sessionResult = await db.execute({
    sql: 'SELECT season_id, status FROM sessions WHERE id = ?',
    args: [match.session_id],
  });
  const session = sessionResult.rows[0] as unknown as { season_id: number; status: string } | undefined;

  if (session?.status === 'active') {
    const presentResult = await db.execute({
      sql: `SELECT p.id, p.name FROM players p
            JOIN attendance a ON a.player_id = p.id
            WHERE a.session_id = ? AND a.present = 1`,
      args: [match.session_id],
    });
    const presentRows = presentResult.rows as unknown as { id: number; name: string }[];

    const leaderboard = await buildLeaderboard(session.season_id);
    const rankMap = new Map(leaderboard.map((r) => [r.playerId, r.rank]));
    const players = presentRows.map((p) => ({
      id: p.id,
      name: p.name,
      rank: rankMap.get(p.id) ?? 9999,
    }));

    const nextMatch = await generateCourtMatch(players, match.session_id, session.season_id, match.court);

    if (nextMatch) {
      const maxRoundResult = await db.execute({
        sql: 'SELECT MAX(round) as maxRound FROM matches WHERE session_id = ?',
        args: [match.session_id],
      });
      const maxRound = (maxRoundResult.rows[0] as unknown as { maxRound: number | null }).maxRound;

      await db.execute({
        sql: `INSERT INTO matches (session_id, round, court, team_a_p1, team_a_p2, team_b_p1, team_b_p2, status)
              VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
        args: [
          match.session_id, (maxRound ?? 0) + 1, match.court,
          nextMatch.teamA[0], nextMatch.teamA[1], nextMatch.teamB[0], nextMatch.teamB[1],
        ],
      });
    }
  }

  return NextResponse.json({ ok: true });
}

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

  const matchResult = await db.execute({
    sql: 'SELECT id, session_id, status FROM matches WHERE id = ?',
    args: [params.id],
  });
  const match = matchResult.rows[0] as unknown as { id: number; session_id: number; status: string } | undefined;
  if (!match) return NextResponse.json({ error: 'Match not found' }, { status: 404 });
  if (match.status !== 'pending') {
    return NextResponse.json({ error: 'Can only edit pending matches' }, { status: 400 });
  }

  const presentResult = await db.execute({
    sql: 'SELECT player_id FROM attendance WHERE session_id = ? AND present = 1',
    args: [match.session_id],
  });
  const presentIds = new Set(
    (presentResult.rows as unknown as { player_id: number }[]).map((r) => r.player_id)
  );

  const missing = allFour.filter((id) => !presentIds.has(id));
  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Player(s) not present in this session: ${missing.join(', ')}` },
      { status: 400 }
    );
  }

  await db.execute({
    sql: 'UPDATE matches SET team_a_p1 = ?, team_a_p2 = ?, team_b_p1 = ?, team_b_p2 = ? WHERE id = ?',
    args: [teamA[0], teamA[1], teamB[0], teamB[1], params.id],
  });

  return NextResponse.json({ ok: true });
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT m.*,
         pa1.name as team_a_p1_name, pa2.name as team_a_p2_name,
         pb1.name as team_b_p1_name, pb2.name as team_b_p2_name
       FROM matches m
       JOIN players pa1 ON pa1.id = m.team_a_p1
       JOIN players pa2 ON pa2.id = m.team_a_p2
       JOIN players pb1 ON pb1.id = m.team_b_p1
       JOIN players pb2 ON pb2.id = m.team_b_p2
       WHERE m.id = ?`,
    args: [params.id],
  });

  const match = result.rows[0];
  if (!match) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(match);
}
