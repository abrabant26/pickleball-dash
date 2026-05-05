import { getDb } from './db';

export interface PlayerSessionScore {
  playerId: number;
  sessionId: number;
  points: number;
  gamesPlayed: number;
}

export interface LeaderboardRow {
  playerId: number;
  name: string;
  sessionScores: Record<number, number>;
  total: number;
  rank: number;
}

export async function computeSessionScores(sessionId: number): Promise<PlayerSessionScore[]> {
  const db = getDb();

  const sessionResult = await db.execute({
    sql: 'SELECT is_historical FROM sessions WHERE id = ?',
    args: [sessionId],
  });
  const session = sessionResult.rows[0] as unknown as { is_historical: number } | undefined;
  if (!session) return [];

  if (session.is_historical) {
    const result = await db.execute({
      sql: 'SELECT player_id, session_id, points FROM historical_scores WHERE session_id = ?',
      args: [sessionId],
    });
    return (result.rows as unknown as { player_id: number; session_id: number; points: number }[]).map((r) => ({
      playerId: r.player_id,
      sessionId: r.session_id,
      points: r.points,
      gamesPlayed: 4,
    }));
  }

  const matchResult = await db.execute({
    sql: `SELECT team_a_p1, team_a_p2, team_b_p1, team_b_p2, score_a, score_b
          FROM matches WHERE session_id = ? AND status = 'completed'`,
    args: [sessionId],
  });
  const matches = matchResult.rows as unknown as {
    team_a_p1: number; team_a_p2: number;
    team_b_p1: number; team_b_p2: number;
    score_a: number; score_b: number;
  }[];

  const playerGames: Map<number, number[]> = new Map();
  for (const m of matches) {
    const addGame = (pid: number, pts: number) => {
      if (!playerGames.has(pid)) playerGames.set(pid, []);
      playerGames.get(pid)!.push(pts);
    };
    addGame(m.team_a_p1, m.score_a);
    addGame(m.team_a_p2, m.score_a);
    addGame(m.team_b_p1, m.score_b);
    addGame(m.team_b_p2, m.score_b);
  }

  const subsResult = await db.execute({
    sql: 'SELECT roster_player_id, sub_player_id FROM session_substitutions WHERE session_id = ?',
    args: [sessionId],
  });
  const subs = subsResult.rows as unknown as { roster_player_id: number; sub_player_id: number }[];
  const subToRoster = new Map(subs.map((s) => [s.sub_player_id, s.roster_player_id]));

  const results: PlayerSessionScore[] = [];
  for (const [playerId, games] of playerGames) {
    const sorted = [...games].sort((a, b) => b - a);
    const best4 = sorted.slice(0, 4);
    const creditTo = subToRoster.get(playerId) ?? playerId;
    results.push({
      playerId: creditTo,
      sessionId,
      points: best4.reduce((s, p) => s + p, 0),
      gamesPlayed: games.length,
    });
  }
  return results;
}

export async function buildLeaderboard(seasonId: number): Promise<LeaderboardRow[]> {
  const db = getDb();

  const sessionsResult = await db.execute({
    sql: 'SELECT id FROM sessions WHERE season_id = ? ORDER BY date ASC',
    args: [seasonId],
  });
  const sessions = sessionsResult.rows as unknown as { id: number }[];

  const playersResult = await db.execute({
    sql: 'SELECT id, name FROM players WHERE season_id = ? AND active = 1 AND is_sub = 0',
    args: [seasonId],
  });
  const players = playersResult.rows as unknown as { id: number; name: string }[];

  const playerMap = new Map(players.map((p) => [p.id, p.name]));
  const scoreMap: Map<number, Record<number, number>> = new Map();

  for (const p of players) {
    scoreMap.set(p.id, {});
  }

  for (const session of sessions) {
    const scores = await computeSessionScores(session.id);
    for (const s of scores) {
      if (!scoreMap.has(s.playerId)) {
        scoreMap.set(s.playerId, {});
      }
      scoreMap.get(s.playerId)![session.id] = s.points;
    }
  }

  const rows: LeaderboardRow[] = [];
  for (const [playerId, sessionScores] of scoreMap) {
    if (!playerMap.has(playerId)) continue;
    const total = Object.values(sessionScores).reduce((s, p) => s + p, 0);
    rows.push({ playerId, name: playerMap.get(playerId)!, sessionScores, total, rank: 0 });
  }

  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  rows.forEach((r, i) => (r.rank = i + 1));

  return rows;
}
