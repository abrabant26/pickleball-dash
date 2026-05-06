'use client';

import { useEffect, useState, useCallback } from 'react';
import { ChevronDown } from 'lucide-react';

interface Season {
  id: number;
  name: string;
  active: number;
}

interface Session {
  id: number;
  date: string;
}

interface LeaderboardRow {
  playerId: number;
  name: string;
  sessionScores: Record<string, number>;
  total: number;
  rank: number;
}

interface LeaderboardData {
  sessions: Session[];
  rows: LeaderboardRow[];
  seasonName: string | null;
  seasonId: number | null;
  isActive: boolean;
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr + 'T12:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function LeaderboardPage() {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<number | null>(null);
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/seasons')
      .then((r) => r.json())
      .then((rows: Season[]) => {
        setSeasons(rows);
        const active = rows.find((s) => s.active === 1);
        if (active) setSelectedSeasonId(active.id);
      });
  }, []);

  const fetchData = useCallback(async (seasonId: number | null) => {
    if (seasonId === null) return;
    try {
      const url = `/api/leaderboard?seasonId=${seasonId}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load');
      const json = await res.json();
      setData(json);
      setLastUpdated(new Date());
      setError(null);
    } catch {
      setError('Failed to load leaderboard');
    }
  }, []);

  useEffect(() => {
    if (selectedSeasonId === null) return;
    fetchData(selectedSeasonId);

    const activeSeason = seasons.find((s) => s.id === selectedSeasonId);
    if (!activeSeason?.active) return;

    const interval = setInterval(() => fetchData(selectedSeasonId), 5000);
    return () => clearInterval(interval);
  }, [selectedSeasonId, fetchData, seasons]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center text-rally-teal/50">
        {error} —{' '}
        <button onClick={() => fetchData(selectedSeasonId)} className="underline ml-2 hover:text-rally-teal">
          Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center text-rally-teal/40">
        Loading…
      </div>
    );
  }

  const { sessions, rows, seasonName, isActive } = data;
  const half = Math.ceil(rows.length / 2);

  return (
    <div className="min-h-screen bg-rally-cream">
      {/* Hero header */}
      <div className="bg-rally-sage px-6 py-10 md:py-14">
        <div className="max-w-5xl mx-auto">
          <p className="font-sans font-bold tracking-[0.25em] uppercase text-rally-teal text-sm mb-3">
            RALLY
          </p>
          <div className="flex flex-wrap items-end gap-4">
            <h1 className="font-serif text-4xl md:text-5xl text-rally-teal leading-tight">
              {seasonName ?? 'Leaderboard'}
            </h1>
            {seasons.length > 1 && (
              <div className="relative mb-1">
                <select
                  value={selectedSeasonId ?? ''}
                  onChange={(e) => setSelectedSeasonId(Number(e.target.value))}
                  className="appearance-none bg-rally-teal/10 hover:bg-rally-teal/20 border border-rally-teal/20 text-rally-teal text-sm font-sans font-medium rounded-lg pl-3 pr-8 py-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-rally-teal/20 transition-colors"
                >
                  {seasons.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}{s.active ? ' (current)' : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-rally-teal/50" />
              </div>
            )}
          </div>
          <p className="text-rally-teal/60 text-sm mt-2 font-sans">
            {isActive ? (
              <>
                Week {sessions.length} standings
                {sessions.length > 0 && (
                  <> · through {formatDate(sessions[sessions.length - 1].date)}</>
                )}
              </>
            ) : (
              <>
                Final standings · {sessions.length} {sessions.length === 1 ? 'week' : 'weeks'}
              </>
            )}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="bg-white rounded-2xl border border-rally-teal/10 shadow-sm overflow-hidden">

          {/* Legend */}
          <div className="flex items-center gap-5 px-5 py-3 border-b border-rally-teal/8 text-xs text-rally-teal/40 font-sans">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-rally-sage inline-block" />
              Top half
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-rally-cream-mid inline-block" />
              Bottom half
            </span>
            {lastUpdated && (
              <span className="ml-auto">
                Updated {lastUpdated.toLocaleTimeString()}
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-rally-cream/60 border-b border-rally-teal/10">
                  <th className="py-3 px-3 text-center font-sans font-semibold text-rally-teal/40 tracking-widest text-xs uppercase w-12 border-r border-rally-teal/8">
                    #
                  </th>
                  <th className="py-3 px-4 text-left font-sans font-semibold text-rally-teal/40 tracking-widest text-xs uppercase border-r border-rally-teal/8">
                    Player
                  </th>
                  {sessions.map((s, i) => (
                    <th
                      key={s.id}
                      className="py-3 px-3 text-center font-sans font-semibold text-rally-teal/40 tracking-widest text-xs uppercase whitespace-nowrap w-20"
                    >
                      Wk {i + 1}
                    </th>
                  ))}
                  <th className="py-3 px-4 text-center font-sans font-bold text-rally-teal tracking-widest text-xs uppercase w-20 border-l border-rally-teal/8">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const isTopHalf  = idx < half;
                  const isLastOfTop = idx === half - 1;

                  return (
                    <tr
                      key={row.playerId}
                      className={[
                        'border-t border-rally-teal/6 transition-colors',
                        isTopHalf
                          ? 'bg-rally-sage/10 hover:bg-rally-sage/20'
                          : 'bg-white hover:bg-rally-cream/40',
                        isLastOfTop ? 'border-b-2 border-b-rally-teal/20' : '',
                      ].join(' ')}
                    >
                      <td className="py-2.5 px-3 text-center border-r border-rally-teal/6">
                        <span
                          className={[
                            'inline-flex items-center justify-center w-6 h-6 rounded text-xs font-bold font-sans',
                            isTopHalf
                              ? 'bg-rally-sage text-rally-teal'
                              : 'bg-rally-cream-mid text-rally-teal/50',
                          ].join(' ')}
                        >
                          {row.rank}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 font-medium text-rally-teal border-r border-rally-teal/6 font-sans">
                        {row.name}
                      </td>

                      {sessions.map((s) => {
                        const pts = row.sessionScores[s.id] ?? 0;
                        return (
                          <td key={s.id} className="py-2.5 px-3 text-center text-rally-teal/70 font-sans">
                            {pts > 0 ? pts : <span className="text-rally-teal/20">—</span>}
                          </td>
                        );
                      })}

                      <td className="py-2.5 px-4 text-center font-bold text-rally-teal border-l border-rally-teal/8 bg-rally-sage/10 font-sans">
                        {row.total}
                      </td>
                    </tr>
                  );
                })}

                {rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={sessions.length + 3}
                      className="py-16 text-center text-rally-teal/30 font-sans"
                    >
                      No players yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-5 text-center text-xs text-rally-teal/25 font-sans">
          {isActive ? 'Auto-refreshes every 5 seconds · ' : 'Past season · '}
          <a href="/organizer/dashboard" className="hover:text-rally-teal/50 transition-colors">
            Organizer →
          </a>
        </div>
      </div>
    </div>
  );
}
