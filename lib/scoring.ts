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
  sessionScores: Record<number, number>; // sessionId -> points
  total: number;
  rank: number;
}

// Returns per-player per-session points, applying superscoring (best 4 of N games).
// For historical sessions uses historical_scores table directly.
export function computeSessionScores(sessionId: number): PlayerSessionScore[] {
  const db = getDb();

  const session = db.prepare('SELECT is_historical FROM sessions WHERE id = ?').get(sessionId) as
    | { is_historical: number }
    | undefined;
  if (!session) return [];

  if (session.is_historical) {
    const rows = db
      .prepare('SELECT player_id, session_id, points FROM historical_scores WHERE session_id = ?')
      .all(sessionId) as { player_id: number; session_id: number; points: number }[];
    return rows.map((r) => ({
      playerId: r.player_id,
      sessionId: r.session_id,
      points: r.points,
      gamesPlayed: 4,
    }));
  }

  // Compute from matches with superscoring: best 4 game scores per player
  const matches = db
    .prepare(
      `SELECT team_a_p1, team_a_p2, team_b_p1, team_b_p2, score_a, score_b
       FROM matches WHERE session_id = ? AND status = 'completed'`
    )
    .all(sessionId) as {
    team_a_p1: number;
    team_a_p2: number;
    team_b_p1: number;
    team_b_p2: number;
    score_a: number;
    score_b: number;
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

  // Build sub→roster mapping for this session
  const subs = db
    .prepare('SELECT roster_player_id, sub_player_id FROM session_substitutions WHERE session_id = ?')
    .all(sessionId) as { roster_player_id: number; sub_player_id: number }[];
  const subToRoster = new Map(subs.map((s) => [s.sub_player_id, s.roster_player_id]));

  const results: PlayerSessionScore[] = [];
  for (const [playerId, games] of playerGames) {
    const sorted = [...games].sort((a, b) => b - a);
    const best4 = sorted.slice(0, 4);
    // Remap sub → their roster player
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

export function buildLeaderboard(seasonId: number): LeaderboardRow[] {
  const db = getDb();

  const sessions = db
    .prepare('SELECT id FROM sessions WHERE season_id = ? ORDER BY date ASC')
    .all(seasonId) as { id: number }[];

  const players = db
    .prepare('SELECT id, name FROM players WHERE season_id = ? AND active = 1 AND is_sub = 0')
    .all(seasonId) as { id: number; name: string }[];

  const playerMap = new Map(players.map((p) => [p.id, p.name]));
  const scoreMap: Map<number, Record<number, number>> = new Map();

  // Initialize all players
  for (const p of players) {
    scoreMap.set(p.id, {});
  }

  for (const session of sessions) {
    const scores = computeSessionScores(session.id);
    for (const s of scores) {
      if (!scoreMap.has(s.playerId)) {
        // Sub or removed player — include in totals but they won't appear unless active
        scoreMap.set(s.playerId, {});
      }
      scoreMap.get(s.playerId)![session.id] = s.points;
    }
  }

  const rows: LeaderboardRow[] = [];
  for (const [playerId, sessionScores] of scoreMap) {
    if (!playerMap.has(playerId)) continue; // Skip inactive/subs
    const total = Object.values(sessionScores).reduce((s, p) => s + p, 0);
    rows.push({
      playerId,
      name: playerMap.get(playerId)!,
      sessionScores,
      total,
      rank: 0,
    });
  }

  // Sort by total descending, then alphabetically
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  rows.forEach((r, i) => (r.rank = i + 1));

  return rows;
}
