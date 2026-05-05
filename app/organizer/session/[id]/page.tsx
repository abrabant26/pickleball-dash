'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Users, Zap, CheckSquare, Square, QrCode, Edit2, Check, X,
  UserPlus, CheckCheck, Clock, Trophy,
} from 'lucide-react';

const COURTS = [5, 6, 7, 8];
const GAMES_TARGET = 4;

interface AttendanceRow {
  player_id: number;
  name: string;
  present: number;
  sit_out_count: number;
  is_sub: number;
  sub_player_id: number | null;
  sub_name: string | null;
}

interface SessionData {
  session: {
    id: number;
    date: string;
    status: string;
    num_courts: number;
    num_rounds: number;
    is_historical: number;
    season_id: number;
  };
  attendance: AttendanceRow[];
  matches: MatchRow[];
  sitOuts: { round: number; player_id: number; name: string }[];
  scores: { playerId: number; sessionId: number; points: number; gamesPlayed: number }[];
}

interface MatchRow {
  id: number;
  round: number;
  court: number;
  team_a_p1: number; team_a_p2: number; team_b_p1: number; team_b_p2: number;
  team_a_p1_name: string; team_a_p2_name: string;
  team_b_p1_name: string; team_b_p2_name: string;
  score_a: number | null; score_b: number | null;
  status: string;
}

type Tab = 'checkin' | 'courts' | 'scores';

function formatDate(d: string) {
  return new Date(d + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  });
}

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<SessionData | null>(null);
  const [tab, setTab] = useState<Tab>('checkin');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const res = await fetch(`/api/sessions/${id}`);
    if (res.status === 401) { router.push('/organizer'); return; }
    setData(await res.json());
  }, [id, router]);

  useEffect(() => {
    load();
    const iv = setInterval(load, 8000);
    return () => clearInterval(iv);
  }, [load]);

  useEffect(() => {
    if (data?.session?.status === 'active') setTab('courts');
  }, [data?.session?.status]);

  async function togglePresent(playerId: number, current: number) {
    await fetch(`/api/sessions/${id}/attendance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId, present: !current }),
    });
    load();
  }

  async function markAllPresent() {
    const playerIds = (data?.attendance ?? []).map((p) => p.player_id);
    await fetch(`/api/sessions/${id}/attendance`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerIds }),
    });
    load();
  }

  async function assignSub(rosterPlayerId: number, subName: string) {
    await fetch(`/api/sessions/${id}/substitutions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rosterPlayerId, subName }),
    });
    load();
  }

  async function removeSub(rosterPlayerId: number) {
    await fetch(`/api/sessions/${id}/substitutions`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rosterPlayerId }),
    });
    load();
  }

  async function startSession() {
    setStarting(true);
    setError('');
    const res = await fetch(`/api/sessions/${id}/matchmaking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      const j = await res.json();
      setError(j.error ?? 'Failed to start session');
    } else {
      setTab('courts');
      load();
    }
    setStarting(false);
  }

  async function closeSession() {
    if (!confirm('Close this session? You can reopen it afterward if needed.')) return;
    await fetch(`/api/sessions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed' }),
    });
    load();
  }

  async function reopenSession() {
    await fetch(`/api/sessions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'active' }),
    });
    load();
  }

  if (!data) {
    return <div className="text-rally-teal/40 py-12 text-center font-sans">Loading session…</div>;
  }

  const { session, attendance, matches, scores } = data;
  const effectivelyPlaying = attendance.filter((p) => p.present || p.sub_player_id);
  const totalPlayers = effectivelyPlaying.length;

  const playerGameCounts = new Map<number, number>();
  for (const m of matches) {
    for (const pid of [m.team_a_p1, m.team_a_p2, m.team_b_p1, m.team_b_p2]) {
      playerGameCounts.set(pid, (playerGameCounts.get(pid) ?? 0) + 1);
    }
  }

  const doneCount = effectivelyPlaying.filter(
    (p) => (playerGameCounts.get(p.player_id) ?? 0) >= GAMES_TARGET
  ).length;

  const sessionDone = session.status === 'completed';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-serif text-rally-teal">{formatDate(session.date)}</h1>
          <div className="flex items-center gap-3 mt-1.5">
            <StatusBadge status={session.status} />
            <span className="text-xs text-rally-teal/50 font-sans">
              {totalPlayers} players · Courts {COURTS[0]}–{COURTS[COURTS.length - 1]} ·{' '}
              {doneCount}/{totalPlayers} finished {GAMES_TARGET} games
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          {session.status === 'active' && (
            <button
              onClick={closeSession}
              className="text-sm px-4 py-2 border border-rally-teal/20 hover:border-rally-teal/40 text-rally-teal/60 hover:text-rally-teal rounded-lg transition-colors font-sans"
            >
              Close Session
            </button>
          )}
          {sessionDone && (
            <button
              onClick={reopenSession}
              className="text-sm px-4 py-2 border border-amber-300 hover:border-amber-400 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors font-sans"
            >
              Reopen Session
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white border border-rally-teal/10 p-1 rounded-lg w-fit shadow-sm">
        <TabBtn active={tab === 'checkin'} onClick={() => setTab('checkin')}>
          <Users className="w-4 h-4" /> Check-in ({effectivelyPlaying.length})
        </TabBtn>
        <TabBtn active={tab === 'courts'} onClick={() => setTab('courts')}>
          <Zap className="w-4 h-4" /> Courts
        </TabBtn>
        <TabBtn active={tab === 'scores'} onClick={() => setTab('scores')}>
          <Trophy className="w-4 h-4" /> Scores
        </TabBtn>
      </div>

      {/* ── CHECK-IN TAB ── */}
      {tab === 'checkin' && (
        <div className="space-y-4 max-w-2xl">
          {!sessionDone && (
            <div className="flex items-center gap-3">
              <button
                onClick={markAllPresent}
                className="flex items-center gap-1.5 text-sm px-3 py-1.5 border border-rally-teal/20 hover:border-rally-teal/40 text-rally-teal/60 hover:text-rally-teal rounded-lg transition-colors font-sans"
              >
                <CheckCheck className="w-4 h-4" /> Mark all present
              </button>
              <span className="text-xs text-rally-teal/30 font-sans">
                Tap a name to toggle · use Sub to replace an absent player
              </span>
            </div>
          )}

          <div className="bg-white border border-rally-teal/10 rounded-xl overflow-hidden shadow-sm">
            {attendance.map((p, i) => (
              <PlayerRow
                key={p.player_id}
                player={p}
                isLast={i === attendance.length - 1}
                sessionCompleted={sessionDone}
                onToggle={() => togglePresent(p.player_id, p.present)}
                onAssignSub={(name) => assignSub(p.player_id, name)}
                onRemoveSub={() => removeSub(p.player_id)}
              />
            ))}
            {attendance.length === 0 && (
              <div className="px-4 py-8 text-center text-rally-teal/30 text-sm font-sans">
                No players on roster.{' '}
                <a href="/organizer/players" className="text-rally-teal underline">
                  Add players first.
                </a>
              </div>
            )}
          </div>

          {session.status === 'pending' && (
            <div className="flex items-center gap-4 pt-1">
              <button
                onClick={startSession}
                disabled={starting || effectivelyPlaying.length < 4}
                className="flex items-center gap-2 bg-rally-teal hover:bg-rally-teal-mid disabled:bg-rally-teal/20 disabled:text-rally-teal/30 text-white px-5 py-2.5 rounded-lg font-medium transition-colors font-sans tracking-wide text-sm"
              >
                <Zap className="w-4 h-4" />
                {starting ? 'Starting…' : `Start Session (${effectivelyPlaying.length} players)`}
              </button>
              {effectivelyPlaying.length < 4 && (
                <span className="text-sm text-amber-600 font-sans">Need at least 4 players</span>
              )}
              {error && <span className="text-sm text-red-500 font-sans">{error}</span>}
            </div>
          )}
        </div>
      )}

      {/* ── COURTS TAB ── */}
      {tab === 'courts' && (
        <div className="space-y-6">
          {session.status === 'pending' ? (
            <div className="text-rally-teal/40 text-sm py-8 text-center font-sans">
              Check in players and hit <strong className="text-rally-teal">Start Session</strong> to begin.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {COURTS.map((court) => (
                  <CourtColumn
                    key={court}
                    court={court}
                    matches={matches.filter((m) => m.court === court)}
                    allMatches={matches}
                    sessionId={id}
                    sessionDone={sessionDone}
                    presentPlayers={effectivelyPlaying}
                    onScored={load}
                  />
                ))}
              </div>

              <PlayerProgress
                attendance={effectivelyPlaying}
                playerGameCounts={playerGameCounts}
                gamesTarget={GAMES_TARGET}
              />
            </>
          )}
        </div>
      )}

      {/* ── SCORES TAB ── */}
      {tab === 'scores' && (
        <div className="max-w-lg">
          {scores.length === 0 ? (
            <div className="text-rally-teal/30 text-sm py-8 text-center font-sans">No scores yet.</div>
          ) : (
            <div className="bg-white border border-rally-teal/10 rounded-xl overflow-hidden shadow-sm">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-rally-teal/8 bg-rally-cream/50">
                    <th className="px-4 py-2.5 text-left text-xs text-rally-teal/40 font-sans uppercase tracking-widest">Player</th>
                    <th className="px-4 py-2.5 text-right text-xs text-rally-teal/40 font-sans uppercase tracking-widest">Games</th>
                    <th className="px-4 py-2.5 text-right text-xs text-rally-teal font-sans uppercase tracking-widest">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {scores
                    .sort((a, b) => b.points - a.points)
                    .map((s) => {
                      const att = attendance.find((a) => a.player_id === s.playerId);
                      return (
                        <tr key={s.playerId} className="border-t border-rally-teal/6">
                          <td className="px-4 py-2.5 text-rally-teal font-sans">{att?.name ?? `Player ${s.playerId}`}</td>
                          <td className="px-4 py-2.5 text-right text-rally-teal/50 font-sans">{s.gamesPlayed}</td>
                          <td className="px-4 py-2.5 text-right font-bold text-rally-teal font-sans">
                            {s.points}
                            {s.gamesPlayed > GAMES_TARGET && (
                              <span className="text-xs text-amber-500 ml-1">★</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── CourtColumn ────────────────────────────────────────────────────────────────

function CourtColumn({
  court, matches, allMatches, sessionId, sessionDone, presentPlayers, onScored,
}: {
  court: number;
  matches: MatchRow[];
  allMatches: MatchRow[];
  sessionId: string;
  sessionDone: boolean;
  presentPlayers: AttendanceRow[];
  onScored: () => void;
}) {
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');

  const pending   = matches.filter((m) => m.status === 'pending');
  const completed = matches.filter((m) => m.status === 'completed').reverse();

  async function generateMatch() {
    setGenerating(true);
    setGenError('');
    const res = await fetch(`/api/sessions/${sessionId}/matchmaking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ court }),
    });
    if (!res.ok) {
      const j = await res.json();
      setGenError(j.error ?? 'Could not generate match');
    } else {
      onScored();
    }
    setGenerating(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-xs font-sans font-semibold text-rally-teal/40 uppercase tracking-widest">
        Court {court}
      </h2>

      {pending.length > 0 ? (
        <MatchCard
          key={pending[0].id}
          match={pending[0]}
          sessionId={sessionId}
          isLive
          presentPlayers={presentPlayers}
          allMatches={allMatches}
          onScored={onScored}
        />
      ) : (
        <div className="bg-white border border-rally-teal/10 rounded-xl p-4 space-y-2 shadow-sm">
          {sessionDone ? (
            <div className="flex items-center gap-2 text-rally-teal/30 text-sm font-sans">
              <Check className="w-4 h-4 text-rally-sage-dark" />
              <span>Done</span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 text-rally-teal/30 text-sm font-sans">
                <Clock className="w-4 h-4" />
                <span>Waiting for players…</span>
              </div>
              <button
                onClick={generateMatch}
                disabled={generating}
                className="w-full flex items-center justify-center gap-1.5 text-sm py-1.5 border border-rally-teal/20 hover:border-rally-teal/40 hover:bg-rally-cream/50 disabled:opacity-40 text-rally-teal/60 hover:text-rally-teal rounded-lg transition-colors font-sans"
              >
                <Zap className="w-3.5 h-3.5" />
                {generating ? 'Generating…' : 'Generate Match'}
              </button>
              {genError && <p className="text-xs text-red-500 font-sans">{genError}</p>}
            </>
          )}
        </div>
      )}

      {completed.map((m) => (
        <MatchCard
          key={m.id}
          match={m}
          sessionId={sessionId}
          isLive={false}
          presentPlayers={presentPlayers}
          allMatches={allMatches}
          onScored={onScored}
        />
      ))}
    </div>
  );
}

// ── PlayerProgress ─────────────────────────────────────────────────────────────

function PlayerProgress({
  attendance, playerGameCounts, gamesTarget,
}: {
  attendance: AttendanceRow[];
  playerGameCounts: Map<number, number>;
  gamesTarget: number;
}) {
  return (
    <div>
      <h2 className="text-xs font-sans font-semibold text-rally-teal/40 uppercase tracking-widest mb-3">
        Player Progress
      </h2>
      <div className="bg-white border border-rally-teal/10 rounded-xl overflow-hidden shadow-sm">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
          {attendance
            .sort((a, b) => {
              const ag = playerGameCounts.get(a.player_id) ?? 0;
              const bg = playerGameCounts.get(b.player_id) ?? 0;
              if (bg !== ag) return bg - ag;
              return a.name.localeCompare(b.name);
            })
            .map((p) => {
              const games = playerGameCounts.get(p.player_id) ?? 0;
              const done  = games >= gamesTarget;
              return (
                <div
                  key={p.player_id}
                  className="flex items-center gap-2 px-3 py-2.5 text-sm border-b border-r border-rally-teal/6 font-sans"
                >
                  <div className="flex-1 min-w-0 truncate">
                    <span className={done ? 'text-rally-teal/30' : 'text-rally-teal'}>
                      {p.sub_name ?? p.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 flex-shrink-0">
                    {Array.from({ length: gamesTarget }).map((_, idx) => (
                      <div
                        key={idx}
                        className={[
                          'w-2 h-2 rounded-full',
                          idx < games ? 'bg-rally-teal' : 'bg-rally-cream-dark',
                        ].join(' ')}
                      />
                    ))}
                  </div>
                  <span className={['text-xs w-6 text-right', done ? 'text-rally-sage-dark' : 'text-rally-teal/30'].join(' ')}>
                    {games}/{gamesTarget}
                  </span>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

// ── PlayerRow ──────────────────────────────────────────────────────────────────
function PlayerRow({
  player, isLast, sessionCompleted, onToggle, onAssignSub, onRemoveSub,
}: {
  player: AttendanceRow;
  isLast: boolean;
  sessionCompleted: boolean;
  onToggle: () => void;
  onAssignSub: (name: string) => void;
  onRemoveSub: () => void;
}) {
  const [showSubInput, setShowSubInput] = useState(false);
  const [subName, setSubName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showSubInput) inputRef.current?.focus();
  }, [showSubInput]);

  function submitSub(e: React.FormEvent) {
    e.preventDefault();
    if (!subName.trim()) return;
    onAssignSub(subName.trim());
    setSubName('');
    setShowSubInput(false);
  }

  const isPlaying = player.present || !!player.sub_player_id;

  return (
    <div className={['px-4 py-3', !isLast ? 'border-b border-rally-teal/6' : ''].join(' ')}>
      <div className="flex items-center gap-3">
        <button
          onClick={sessionCompleted ? undefined : onToggle}
          disabled={sessionCompleted || !!player.sub_player_id}
          className="flex-shrink-0 disabled:opacity-30"
        >
          {player.present && !player.sub_player_id ? (
            <CheckSquare className="w-5 h-5 text-rally-teal" />
          ) : (
            <Square className="w-5 h-5 text-rally-teal/20" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <span className={['font-medium text-sm font-sans', isPlaying ? 'text-rally-teal' : 'text-rally-teal/30'].join(' ')}>
            {player.name}
          </span>
          {player.sub_player_id && (
            <span className="ml-2 text-xs text-amber-600">
              → sub: <span className="font-semibold">{player.sub_name}</span>
            </span>
          )}
        </div>

        {!sessionCompleted && (
          <div className="flex items-center gap-1 flex-shrink-0">
            {player.sub_player_id ? (
              <button
                onClick={onRemoveSub}
                className="flex items-center gap-1 text-xs text-rally-teal/30 hover:text-red-500 transition-colors px-2 py-1 rounded font-sans"
              >
                <X className="w-3.5 h-3.5" /> Remove sub
              </button>
            ) : !player.present ? (
              showSubInput ? (
                <form onSubmit={submitSub} className="flex items-center gap-1">
                  <input
                    ref={inputRef}
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder="Sub's name"
                    className="w-32 text-xs bg-rally-cream border border-rally-teal/20 rounded px-2 py-1 text-rally-teal focus:outline-none focus:ring-1 focus:ring-rally-teal/30 font-sans"
                    onKeyDown={(e) => e.key === 'Escape' && setShowSubInput(false)}
                  />
                  <button type="submit" disabled={!subName.trim()} className="text-rally-teal disabled:opacity-30">
                    <Check className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => setShowSubInput(false)} className="text-rally-teal/30 hover:text-rally-teal">
                    <X className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <button
                  onClick={() => setShowSubInput(true)}
                  className="flex items-center gap-1 text-xs text-amber-600 hover:text-amber-700 transition-colors px-2 py-1 rounded hover:bg-amber-50 font-sans"
                >
                  <UserPlus className="w-3.5 h-3.5" /> Sub
                </button>
              )
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

// ── MatchCard ──────────────────────────────────────────────────────────────────
function MatchCard({
  match, sessionId, isLive, presentPlayers, allMatches, onScored,
}: {
  match: MatchRow;
  sessionId: string;
  isLive: boolean;
  presentPlayers: AttendanceRow[];
  allMatches: MatchRow[];
  onScored: () => void;
}) {
  const busyPlayerIds = new Set(
    allMatches
      .filter((m) => m.status === 'pending' && m.id !== match.id)
      .flatMap((m) => [m.team_a_p1, m.team_a_p2, m.team_b_p1, m.team_b_p2])
  );

  const [editingScore,  setEditingScore]  = useState(false);
  const [scoreA,        setScoreA]        = useState(match.score_a?.toString() ?? '');
  const [scoreB,        setScoreB]        = useState(match.score_b?.toString() ?? '');
  const [editingLineup, setEditingLineup] = useState(false);
  const [lineupA1,      setLineupA1]      = useState(match.team_a_p1);
  const [lineupA2,      setLineupA2]      = useState(match.team_a_p2);
  const [lineupB1,      setLineupB1]      = useState(match.team_b_p1);
  const [lineupB2,      setLineupB2]      = useState(match.team_b_p2);
  const [saving,        setSaving]        = useState(false);
  const [err,           setErr]           = useState('');
  const [showQr,        setShowQr]        = useState(false);

  const done = match.status === 'completed';

  const courtUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/organizer/session/${sessionId}/court/${match.court}?round=${match.round}&matchId=${match.id}`
      : '';

  async function saveScore() {
    setSaving(true); setErr('');
    const res = await fetch(`/api/matches/${match.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scoreA: Number(scoreA), scoreB: Number(scoreB) }),
    });
    if (!res.ok) { const j = await res.json(); setErr(j.error ?? 'Error'); }
    else { setEditingScore(false); onScored(); }
    setSaving(false);
  }

  async function saveLineup() {
    if (new Set([lineupA1, lineupA2, lineupB1, lineupB2]).size !== 4) {
      setErr('All four players must be different'); return;
    }
    setSaving(true); setErr('');
    const res = await fetch(`/api/matches/${match.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamA: [lineupA1, lineupA2], teamB: [lineupB1, lineupB2] }),
    });
    if (!res.ok) { const j = await res.json(); setErr(j.error ?? 'Error saving lineup'); }
    else { setEditingLineup(false); onScored(); }
    setSaving(false);
  }

  function openLineupEdit() {
    setLineupA1(match.team_a_p1); setLineupA2(match.team_a_p2);
    setLineupB1(match.team_b_p1); setLineupB2(match.team_b_p2);
    setErr(''); setEditingLineup(true);
  }

  return (
    <div className={[
      'bg-white border rounded-xl p-4 shadow-sm',
      isLive && !done ? 'border-rally-teal' : 'border-rally-teal/10',
    ].join(' ')}>

      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        {isLive && !done ? (
          <span className="text-xs font-sans font-semibold text-rally-teal uppercase tracking-widest">Live</span>
        ) : (
          <span className="text-xs text-rally-teal/25 font-sans">Game {match.round}</span>
        )}
        <div className="flex items-center gap-2">
          <button onClick={() => setShowQr(!showQr)} className="text-rally-teal/20 hover:text-rally-teal/50 transition-colors" title="Score entry link">
            <QrCode className="w-4 h-4" />
          </button>
          {!done && !editingLineup && (
            <button onClick={openLineupEdit} className="text-rally-teal/20 hover:text-rally-teal/50 transition-colors" title="Edit lineup">
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          )}
          {done && !editingScore && (
            <button onClick={() => { setScoreA(match.score_a?.toString() ?? ''); setScoreB(match.score_b?.toString() ?? ''); setEditingScore(true); }} className="text-rally-teal/20 hover:text-rally-teal/50 transition-colors" title="Edit score">
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Lineup edit */}
      {editingLineup ? (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-xs text-rally-teal/40 font-sans font-medium uppercase tracking-widest">Team A</p>
            <PlayerSelect value={lineupA1} onChange={setLineupA1} players={presentPlayers} exclude={[lineupA2, lineupB1, lineupB2]} busy={busyPlayerIds} />
            <PlayerSelect value={lineupA2} onChange={setLineupA2} players={presentPlayers} exclude={[lineupA1, lineupB1, lineupB2]} busy={busyPlayerIds} />
          </div>
          <div className="border-t border-rally-teal/8" />
          <div className="space-y-1.5">
            <p className="text-xs text-rally-teal/40 font-sans font-medium uppercase tracking-widest">Team B</p>
            <PlayerSelect value={lineupB1} onChange={setLineupB1} players={presentPlayers} exclude={[lineupA1, lineupA2, lineupB2]} busy={busyPlayerIds} />
            <PlayerSelect value={lineupB2} onChange={setLineupB2} players={presentPlayers} exclude={[lineupA1, lineupA2, lineupB1]} busy={busyPlayerIds} />
          </div>
          {err && <p className="text-xs text-red-500 font-sans">{err}</p>}
          <div className="flex gap-2 pt-1">
            <button onClick={saveLineup} disabled={saving} className="flex-1 flex items-center justify-center gap-1.5 bg-rally-teal hover:bg-rally-teal-mid disabled:opacity-40 text-white py-1.5 rounded-lg text-sm font-medium transition-colors font-sans">
              <Check className="w-4 h-4" /> Save Lineup
            </button>
            <button onClick={() => { setEditingLineup(false); setErr(''); }} className="px-3 py-1.5 border border-rally-teal/15 hover:border-rally-teal/30 text-rally-teal/50 rounded-lg text-sm transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Players */}
          <div className="flex items-center gap-3">
            <div className="flex-1 text-sm font-sans">
              <div className="font-medium text-rally-teal">{match.team_a_p1_name}</div>
              <div className="text-rally-teal/50">{match.team_a_p2_name}</div>
            </div>
            <div className="text-center">
              {done && !editingScore ? (
                <div className="font-bold text-lg font-sans">
                  <span className={match.score_a! > match.score_b! ? 'text-rally-teal' : 'text-rally-teal/30'}>{match.score_a}</span>
                  <span className="text-rally-teal/20 mx-1">–</span>
                  <span className={match.score_b! > match.score_a! ? 'text-rally-teal' : 'text-rally-teal/30'}>{match.score_b}</span>
                </div>
              ) : editingScore ? (
                <div className="flex items-center gap-1">
                  <ScoreInput value={scoreA} onChange={setScoreA} />
                  <span className="text-rally-teal/30 font-sans">–</span>
                  <ScoreInput value={scoreB} onChange={setScoreB} />
                </div>
              ) : (
                <span className="text-rally-teal/25 text-sm font-sans">vs</span>
              )}
            </div>
            <div className="flex-1 text-sm text-right font-sans">
              <div className="font-medium text-rally-teal">{match.team_b_p1_name}</div>
              <div className="text-rally-teal/50">{match.team_b_p2_name}</div>
            </div>
          </div>

          {!done && !editingScore && (
            <button onClick={() => setEditingScore(true)} className="w-full mt-3 text-sm py-1.5 border border-rally-teal/15 hover:border-rally-teal/30 hover:bg-rally-cream/50 text-rally-teal/60 hover:text-rally-teal rounded-lg transition-colors font-sans">
              Enter Score
            </button>
          )}
          {editingScore && (
            <div className="mt-3 space-y-2">
              {err && <p className="text-xs text-red-500 font-sans">{err}</p>}
              <div className="flex gap-2">
                <button onClick={saveScore} disabled={saving} className="flex-1 flex items-center justify-center gap-1.5 bg-rally-teal hover:bg-rally-teal-mid disabled:opacity-40 text-white py-1.5 rounded-lg text-sm font-medium transition-colors font-sans">
                  <Check className="w-4 h-4" /> Save
                </button>
                <button onClick={() => { setEditingScore(false); setErr(''); }} className="px-3 py-1.5 border border-rally-teal/15 hover:border-rally-teal/30 text-rally-teal/50 rounded-lg text-sm transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {showQr && (
        <div className="mt-3 pt-3 border-t border-rally-teal/8 text-center">
          <p className="text-xs text-rally-teal/30 mb-1 font-sans">Score entry link · Court {match.court}</p>
          <a href={courtUrl} target="_blank" rel="noopener" className="text-xs text-rally-teal hover:text-rally-teal-mid break-all font-sans">
            {courtUrl}
          </a>
        </div>
      )}
    </div>
  );
}

// ── PlayerSelect ───────────────────────────────────────────────────────────────
function PlayerSelect({
  value, onChange, players, exclude, busy,
}: {
  value: number;
  onChange: (id: number) => void;
  players: AttendanceRow[];
  exclude: number[];
  busy: Set<number>;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full bg-rally-cream border border-rally-teal/20 rounded px-2 py-1.5 text-rally-teal text-sm focus:outline-none focus:ring-1 focus:ring-rally-teal/30 font-sans"
    >
      {players.map((p) => {
        const displayName  = p.sub_name ?? p.name;
        const inThisMatch  = exclude.includes(p.player_id);
        const onOtherCourt = busy.has(p.player_id);
        const disabled     = inThisMatch || onOtherCourt;
        const label        = inThisMatch   ? `${displayName} (in this match)`
                           : onOtherCourt ? `${displayName} (playing on another court)`
                           : displayName;
        return (
          <option key={p.player_id} value={p.player_id} disabled={disabled}>
            {label}
          </option>
        );
      })}
    </select>
  );
}

function ScoreInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      type="number" min={0} max={9} value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-10 text-center bg-rally-cream border border-rally-teal/20 rounded px-1 py-0.5 text-rally-teal text-sm focus:outline-none focus:ring-1 focus:ring-rally-teal/30 font-sans"
    />
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles = ({
    pending:   'bg-amber-50 text-amber-700 border border-amber-200',
    active:    'bg-rally-sage/30 text-rally-teal border border-rally-sage',
    completed: 'bg-rally-cream-mid text-rally-teal/40 border border-rally-teal/10',
  } as Record<string, string>)[status] ?? 'bg-rally-cream-mid text-rally-teal/40';

  const labels: Record<string, string> = {
    pending: 'Check-in', active: 'In Progress', completed: 'Completed',
  };

  return (
    <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium font-sans ${styles}`}>
      {labels[status] ?? status}
    </span>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={[
        'flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium transition-colors font-sans',
        active
          ? 'bg-rally-teal text-white'
          : 'text-rally-teal/50 hover:text-rally-teal hover:bg-rally-teal/5',
      ].join(' ')}
    >
      {children}
    </button>
  );
}
