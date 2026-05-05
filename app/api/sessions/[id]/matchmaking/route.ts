import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';
import { buildLeaderboard } from '@/lib/scoring';
import { generateCourtMatch, COURTS } from '@/lib/matchmaking';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

/**
 * POST /api/sessions/:id/matchmaking
 *
 * Two modes depending on the request body:
 *
 * 1. Start session (no body / empty body):
 *    Generates the first match on every court (5-8) and marks the session active.
 *
 * 2. Manual single-court generation ({ court: number }):
 *    Generates one new match for the specified court.
 *    Used when auto-generation after score entry didn't fire (e.g. not enough
 *    free players at that moment) and the organiser manually retries.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const sessionId = Number(params.id);
  const db = getDb();

  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId) as
    | { season_id: number; num_courts: number; status: string }
    | undefined;
  if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

  if (session.status === 'completed') {
    return NextResponse.json({ error: 'Session is already completed' }, { status: 400 });
  }

  // Parse optional court from body
  const body = await req.json().catch(() => ({})) as { court?: number };
  const singleCourt: number | null = typeof body.court === 'number' ? body.court : null;

  // ── Mode 2: manual single-court generation ─────────────────────────────────
  if (singleCourt !== null) {
    if (session.status !== 'active') {
      return NextResponse.json({ error: 'Session is not active' }, { status: 400 });
    }

    // Make sure the court has no pending match already
    const pending = db
      .prepare(`SELECT id FROM matches WHERE session_id = ? AND court = ? AND status = 'pending'`)
      .get(sessionId, singleCourt);
    if (pending) {
      return NextResponse.json({ error: 'Court already has a pending match' }, { status: 400 });
    }

    const players = buildPlayers(db, sessionId, session.season_id);
    if (players.length < 4) {
      return NextResponse.json({ error: 'Need at least 4 present players' }, { status: 400 });
    }

    const match = generateCourtMatch(players, sessionId, session.season_id, singleCourt);
    if (!match) {
      return NextResponse.json(
        { error: 'Not enough available players for a new match right now' },
        { status: 400 }
      );
    }

    const { maxRound } = db
      .prepare('SELECT MAX(round) as maxRound FROM matches WHERE session_id = ?')
      .get(sessionId) as { maxRound: number | null };

    db.prepare(
      `INSERT INTO matches (session_id, round, court, team_a_p1, team_a_p2, team_b_p1, team_b_p2, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
    ).run(
      sessionId,
      (maxRound ?? 0) + 1,
      singleCourt,
      match.teamA[0],
      match.teamA[1],
      match.teamB[0],
      match.teamB[1]
    );

    return NextResponse.json({ ok: true });
  }

  // ── Mode 1: start session (all courts) ────────────────────────────────────
  const existingMatches = db
    .prepare('SELECT COUNT(*) as cnt FROM matches WHERE session_id = ?')
    .get(sessionId) as { cnt: number };
  if (existingMatches.cnt > 0) {
    return NextResponse.json({ error: 'Session already started' }, { status: 400 });
  }

  const players = buildPlayers(db, sessionId, session.season_id);
  if (players.length < 4) {
    return NextResponse.json({ error: 'Need at least 4 present players' }, { status: 400 });
  }

  const insertMatch = db.prepare(
    `INSERT INTO matches (session_id, round, court, team_a_p1, team_a_p2, team_b_p1, team_b_p2, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
  );
  const updateStatus = db.prepare(`UPDATE sessions SET status = 'active' WHERE id = ?`);

  let matchNum = 1;

  db.transaction(() => {
    updateStatus.run(sessionId);
    for (const court of COURTS) {
      const match = generateCourtMatch(players, sessionId, session.season_id, court);
      if (match) {
        insertMatch.run(
          sessionId,
          matchNum++,
          court,
          match.teamA[0],
          match.teamA[1],
          match.teamB[0],
          match.teamB[1]
        );
      }
    }
  })();

  return NextResponse.json({ ok: true });
}

// ── helpers ──────────────────────────────────────────────────────────────────

import Database from 'better-sqlite3';

function buildPlayers(
  db: Database.Database,
  sessionId: number,
  seasonId: number
) {
  const presentPlayers = db
    .prepare(
      `SELECT p.id, p.name FROM players p
       JOIN attendance a ON a.player_id = p.id
       WHERE a.session_id = ? AND a.present = 1`
    )
    .all(sessionId) as { id: number; name: string }[];

  const leaderboard = buildLeaderboard(seasonId);
  const rankMap = new Map(leaderboard.map((r) => [r.playerId, r.rank]));

  return presentPlayers.map((p) => ({
    id: p.id,
    name: p.name,
    rank: rankMap.get(p.id) ?? 9999,
  }));
}
