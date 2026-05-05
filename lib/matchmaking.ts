import { getDb } from './db';

export interface PlayerForMatchmaking {
  id: number;
  name: string;
  rank: number;
}

export interface RoundResult {
  matches: Array<{
    court: number;
    teamA: [number, number];
    teamB: [number, number];
  }>;
  sitOuts: number[];
}

export const COURTS = [5, 6, 7, 8];
export const GAMES_TARGET = 4;

function pairKey(a: number, b: number): string {
  return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

export async function buildHistory(seasonId: number, excludeSessionId?: number) {
  const db = getDb();

  const sql = excludeSessionId
    ? `SELECT m.team_a_p1, m.team_a_p2, m.team_b_p1, m.team_b_p2
       FROM matches m
       JOIN sessions s ON s.id = m.session_id
       WHERE s.season_id = ? AND m.status = 'completed' AND m.session_id != ?`
    : `SELECT m.team_a_p1, m.team_a_p2, m.team_b_p1, m.team_b_p2
       FROM matches m
       JOIN sessions s ON s.id = m.session_id
       WHERE s.season_id = ? AND m.status = 'completed'`;

  const args = excludeSessionId ? [seasonId, excludeSessionId] : [seasonId];
  const result = await db.execute({ sql, args });
  const matches = result.rows as unknown as {
    team_a_p1: number; team_a_p2: number;
    team_b_p1: number; team_b_p2: number;
  }[];

  const partnerCounts = new Map<string, number>();
  const opponentCounts = new Map<string, number>();

  for (const m of matches) {
    const inc = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
    inc(partnerCounts, pairKey(m.team_a_p1, m.team_a_p2));
    inc(partnerCounts, pairKey(m.team_b_p1, m.team_b_p2));
    for (const pa of [m.team_a_p1, m.team_a_p2]) {
      for (const pb of [m.team_b_p1, m.team_b_p2]) {
        inc(opponentCounts, pairKey(pa, pb));
      }
    }
  }

  return { partnerCounts, opponentCounts };
}

async function getSitOutCounts(sessionId: number): Promise<Map<number, number>> {
  const db = getDb();
  const result = await db.execute({
    sql: 'SELECT player_id, COUNT(*) as cnt FROM sit_outs WHERE session_id = ? GROUP BY player_id',
    args: [sessionId],
  });
  const rows = result.rows as unknown as { player_id: number; cnt: number }[];
  return new Map(rows.map((r) => [r.player_id, r.cnt]));
}

function scorePartner(p1: number, p2: number, partnerCounts: Map<string, number>, rankDiff: number): number {
  const repeats = partnerCounts.get(pairKey(p1, p2)) ?? 0;
  return -(repeats * 20) - rankDiff * 0.5;
}

function scoreOpponents(teamA: [number, number], teamB: [number, number], opponentCounts: Map<string, number>): number {
  let score = 0;
  for (const pa of teamA) {
    for (const pb of teamB) {
      score -= (opponentCounts.get(pairKey(pa, pb)) ?? 0) * 5;
    }
  }
  return score;
}

function matchHalf(
  players: PlayerForMatchmaking[],
  partnerCounts: Map<string, number>,
  opponentCounts: Map<string, number>,
  startCourt: number
): Array<{ court: number; teamA: [number, number]; teamB: [number, number] }> {
  if (players.length < 4) return [];

  const ids = players.map((p) => p.id);
  const rankOf = new Map(players.map((p) => [p.id, p.rank]));

  const available = [...ids];
  const pairs: [number, number][] = [];

  while (available.length >= 2) {
    const p1 = available.shift()!;
    let bestPartner = available[0];
    let bestScore = -Infinity;

    for (const p2 of available) {
      const rankDiff = Math.abs((rankOf.get(p1) ?? 0) - (rankOf.get(p2) ?? 0));
      const s = scorePartner(p1, p2, partnerCounts, rankDiff);
      if (s > bestScore) { bestScore = s; bestPartner = p2; }
    }

    pairs.push([p1, bestPartner]);
    available.splice(available.indexOf(bestPartner), 1);
  }

  const result: Array<{ court: number; teamA: [number, number]; teamB: [number, number] }> = [];
  const availPairs = [...pairs];
  let court = startCourt;

  while (availPairs.length >= 2) {
    const teamA = availPairs.shift()!;
    let bestTeamB = availPairs[0];
    let bestScore = -Infinity;

    for (const teamB of availPairs) {
      const s = scoreOpponents(teamA as [number, number], teamB as [number, number], opponentCounts);
      if (s > bestScore) { bestScore = s; bestTeamB = teamB; }
    }

    result.push({ court: court++, teamA: teamA as [number, number], teamB: bestTeamB as [number, number] });
    availPairs.splice(availPairs.indexOf(bestTeamB), 1);
  }

  return result;
}

export async function getPlayerGameCounts(sessionId: number): Promise<Map<number, number>> {
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT player_id, COUNT(*) as cnt FROM (
        SELECT team_a_p1 as player_id FROM matches WHERE session_id = ?
        UNION ALL SELECT team_a_p2 FROM matches WHERE session_id = ?
        UNION ALL SELECT team_b_p1 FROM matches WHERE session_id = ?
        UNION ALL SELECT team_b_p2 FROM matches WHERE session_id = ?
       ) GROUP BY player_id`,
    args: [sessionId, sessionId, sessionId, sessionId],
  });
  const rows = result.rows as unknown as { player_id: number; cnt: number }[];
  return new Map(rows.map((r) => [r.player_id, r.cnt]));
}

export async function getPlayersInPendingMatches(sessionId: number): Promise<Set<number>> {
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT team_a_p1, team_a_p2, team_b_p1, team_b_p2
          FROM matches WHERE session_id = ? AND status = 'pending'`,
    args: [sessionId],
  });
  const rows = result.rows as unknown as {
    team_a_p1: number; team_a_p2: number;
    team_b_p1: number; team_b_p2: number;
  }[];
  const s = new Set<number>();
  for (const r of rows) {
    s.add(r.team_a_p1); s.add(r.team_a_p2);
    s.add(r.team_b_p1); s.add(r.team_b_p2);
  }
  return s;
}

function findBestMatch(
  candidates: PlayerForMatchmaking[],
  partnerCounts: Map<string, number>,
  opponentCounts: Map<string, number>
): { teamA: [number, number]; teamB: [number, number] } | null {
  if (candidates.length < 4) return null;

  const rankOf = new Map(candidates.map((p) => [p.id, p.rank]));
  const ids = candidates.map((p) => p.id);

  let bestMatch: { teamA: [number, number]; teamB: [number, number] } | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < ids.length - 3; i++) {
    for (let j = i + 1; j < ids.length - 2; j++) {
      for (let k = j + 1; k < ids.length - 1; k++) {
        for (let l = k + 1; l < ids.length; l++) {
          const four = [ids[i], ids[j], ids[k], ids[l]];
          const splits: [[number, number], [number, number]][] = [
            [[four[0], four[1]], [four[2], four[3]]],
            [[four[0], four[2]], [four[1], four[3]]],
            [[four[0], four[3]], [four[1], four[2]]],
          ];
          for (const [tA, tB] of splits) {
            const rdA = Math.abs((rankOf.get(tA[0]) ?? 0) - (rankOf.get(tA[1]) ?? 0));
            const rdB = Math.abs((rankOf.get(tB[0]) ?? 0) - (rankOf.get(tB[1]) ?? 0));
            const s =
              scorePartner(tA[0], tA[1], partnerCounts, rdA) +
              scorePartner(tB[0], tB[1], partnerCounts, rdB) +
              scoreOpponents(tA, tB, opponentCounts);
            if (s > bestScore) {
              bestScore = s;
              bestMatch = { teamA: tA as [number, number], teamB: tB as [number, number] };
            }
          }
        }
      }
    }
  }
  return bestMatch;
}

export async function generateCourtMatch(
  presentPlayers: PlayerForMatchmaking[],
  sessionId: number,
  seasonId: number,
  _court: number,
  gamesTarget: number = GAMES_TARGET
): Promise<{ teamA: [number, number]; teamB: [number, number] } | null> {
  const [gameCounts, inPending] = await Promise.all([
    getPlayerGameCounts(sessionId),
    getPlayersInPendingMatches(sessionId),
  ]);

  const available = presentPlayers
    .filter((p) => !inPending.has(p.id) && (gameCounts.get(p.id) ?? 0) < gamesTarget)
    .sort((a, b) => {
      const diff = (gameCounts.get(a.id) ?? 0) - (gameCounts.get(b.id) ?? 0);
      if (diff !== 0) return diff;
      return a.rank - b.rank;
    });

  if (available.length < 4) return null;

  const { partnerCounts, opponentCounts } = await buildHistory(seasonId);
  const candidates = available.slice(0, Math.min(8, available.length));
  return findBestMatch(candidates, partnerCounts, opponentCounts);
}

export async function generateRound(
  players: PlayerForMatchmaking[],
  sessionId: number,
  seasonId: number,
  numCourts: number = 4
): Promise<RoundResult> {
  const n = players.length;
  if (n < 4) throw new Error('Need at least 4 players to generate a round');

  const activeCourts = Math.min(numCourts, Math.floor(n / 4));
  const numPlaying = activeCourts * 4;

  const [sitOutCounts, { partnerCounts, opponentCounts }] = await Promise.all([
    getSitOutCounts(sessionId),
    buildHistory(seasonId),
  ]);

  const sorted = [...players].sort((a, b) => {
    const aSit = sitOutCounts.get(a.id) ?? 0;
    const bSit = sitOutCounts.get(b.id) ?? 0;
    if (aSit !== bSit) return aSit - bSit;
    return b.rank - a.rank;
  });

  const sittingOutIds = new Set(sorted.slice(0, n - numPlaying).map((p) => p.id));
  const playing = players
    .filter((p) => !sittingOutIds.has(p.id))
    .sort((a, b) => a.rank - b.rank);

  const half = numPlaying / 2;
  const topHalf = playing.slice(0, half);
  const bottomHalf = playing.slice(half);
  const topCourts = Math.ceil(activeCourts / 2);

  const topMatches = matchHalf(topHalf, partnerCounts, opponentCounts, 1);
  const bottomMatches = matchHalf(bottomHalf, partnerCounts, opponentCounts, topCourts + 1);

  return {
    matches: [...topMatches, ...bottomMatches],
    sitOuts: Array.from(sittingOutIds),
  };
}
