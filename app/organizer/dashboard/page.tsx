'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Calendar, ChevronRight, CheckCircle, Clock, AlertCircle, Trash2, ChevronDown, Archive } from 'lucide-react';

interface Season {
  id: number;
  name: string;
  active: number;
  start_date: string;
}

interface Session {
  id: number;
  date: string;
  status: 'pending' | 'active' | 'completed';
  num_courts: number;
  num_rounds: number;
  is_historical: number;
}

const STATUS_ICON = {
  pending:   <Clock className="w-4 h-4 text-amber-500" />,
  active:    <AlertCircle className="w-4 h-4 text-rally-teal" />,
  completed: <CheckCircle className="w-4 h-4 text-rally-teal/30" />,
};
const STATUS_LABEL = { pending: 'Check-in', active: 'In progress', completed: 'Completed' };

function formatDate(d: string) {
  return new Date(d + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function DashboardPage() {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<number | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [showNewSeason, setShowNewSeason] = useState(false);
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [newCourts, setNewCourts] = useState(4);
  const [newSeasonName, setNewSeasonName] = useState('');
  const [loading, setLoading] = useState(false);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    fetch('/api/seasons')
      .then((r) => r.json())
      .then((rows: Season[]) => {
        setSeasons(rows);
        const active = rows.find((s) => s.active === 1);
        if (active) setSelectedSeasonId(active.id);
      });
  }, []);

  useEffect(() => {
    if (selectedSeasonId === null) return;
    fetch(`/api/sessions?seasonId=${selectedSeasonId}`)
      .then((r) => r.json())
      .then(setSessions);
  }, [selectedSeasonId]);

  const selectedSeason = seasons.find((s) => s.id === selectedSeasonId);
  const isViewingActiveSeason = Boolean(selectedSeason?.active);

  async function deleteSession(id: number) {
    setDeletingId(id);
    const res = await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
    }
    setDeletingId(null);
    setConfirmDeleteId(null);
  }

  async function createSession() {
    setLoading(true);
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: newDate, numCourts: newCourts }),
    });
    const { id } = await res.json();
    setLoading(false);
    router.push(`/organizer/session/${id}`);
  }

  async function createSeason() {
    if (!newSeasonName.trim()) return;
    setSeasonLoading(true);
    const res = await fetch('/api/seasons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newSeasonName.trim() }),
    });
    const { id } = await res.json();
    setSeasonLoading(false);
    setShowNewSeason(false);
    setNewSeasonName('');

    // Reload seasons and switch to the new one
    const updated = await fetch('/api/seasons').then((r) => r.json()) as Season[];
    setSeasons(updated);
    setSelectedSeasonId(id);
    setSessions([]);
    // Invalidate router cache so players/leaderboard pages re-fetch for the new season
    router.refresh();
  }

  const activeSess    = sessions.find((s) => s.status === 'active');
  const pendingSess   = sessions.find((s) => s.status === 'pending');
  const completed     = sessions.filter((s) => s.status === 'completed' && !s.is_historical);

  return (
    <div className="space-y-8">
      {/* Header row */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-serif text-rally-teal">Dashboard</h1>
          {seasons.length > 1 && (
            <div className="relative">
              <select
                value={selectedSeasonId ?? ''}
                onChange={(e) => {
                  setSelectedSeasonId(Number(e.target.value));
                  setShowNew(false);
                }}
                className="appearance-none bg-white border border-rally-teal/20 text-rally-teal text-sm font-sans font-medium rounded-lg pl-3 pr-8 py-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-rally-teal/20 transition-colors hover:bg-rally-cream"
              >
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}{s.active ? ' ·  current' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-rally-teal/40" />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => { setShowNewSeason(true); setShowNew(false); }}
            className="flex items-center gap-2 border border-rally-teal/20 hover:border-rally-teal/40 text-rally-teal/70 hover:text-rally-teal px-4 py-2 rounded-lg font-medium text-sm transition-colors tracking-wide"
          >
            <Archive className="w-4 h-4" />
            New Season
          </button>
          {isViewingActiveSeason && (
            <button
              onClick={() => { setShowNew(true); setShowNewSeason(false); }}
              className="flex items-center gap-2 bg-rally-teal hover:bg-rally-teal-mid text-white px-4 py-2 rounded-lg font-medium text-sm transition-colors tracking-wide"
            >
              <Plus className="w-4 h-4" />
              New Session
            </button>
          )}
        </div>
      </div>

      {/* Past season banner */}
      {!isViewingActiveSeason && selectedSeason && (
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl px-4 py-3 text-sm font-sans">
          <Archive className="w-4 h-4 shrink-0" />
          <span>
            Viewing <strong>{selectedSeason.name}</strong> — read only.
            Switch to the current season to create or manage sessions.
          </span>
        </div>
      )}

      {/* New Season form */}
      {showNewSeason && (
        <div className="bg-white border border-rally-teal/10 rounded-2xl p-6 shadow-sm">
          <h2 className="font-serif text-xl text-rally-teal mb-1">Create New Season</h2>
          <p className="text-sm text-rally-teal/50 mb-5 font-sans">
            The current season will be archived. The new season starts with an empty roster and no sessions.
          </p>
          <div className="mb-4">
            <label className="block text-xs text-rally-teal/50 tracking-widest uppercase mb-1.5">
              Season name
            </label>
            <input
              type="text"
              value={newSeasonName}
              onChange={(e) => setNewSeasonName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && createSeason()}
              placeholder="e.g. Fall 2025"
              className="w-full bg-rally-cream border border-rally-teal/20 rounded-lg px-3 py-2 text-rally-teal text-sm focus:outline-none focus:ring-2 focus:ring-rally-teal/20 placeholder:text-rally-teal/25"
            />
          </div>
          <div className="flex gap-3">
            <button
              onClick={createSeason}
              disabled={seasonLoading || !newSeasonName.trim()}
              className="bg-rally-teal hover:bg-rally-teal-mid disabled:bg-rally-teal/30 text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors tracking-wide"
            >
              {seasonLoading ? 'Creating…' : 'Create Season'}
            </button>
            <button
              onClick={() => { setShowNewSeason(false); setNewSeasonName(''); }}
              className="text-rally-teal/50 hover:text-rally-teal px-4 py-2 rounded-lg text-sm transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* New session form */}
      {showNew && isViewingActiveSeason && (
        <div className="bg-white border border-rally-teal/10 rounded-2xl p-6 shadow-sm">
          <h2 className="font-serif text-xl text-rally-teal mb-5">Create Session</h2>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs text-rally-teal/50 tracking-widest uppercase mb-1.5">Date</label>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full bg-rally-cream border border-rally-teal/20 rounded-lg px-3 py-2 text-rally-teal text-sm focus:outline-none focus:ring-2 focus:ring-rally-teal/20"
              />
            </div>
            <div>
              <label className="block text-xs text-rally-teal/50 tracking-widest uppercase mb-1.5">Courts</label>
              <select
                value={newCourts}
                onChange={(e) => setNewCourts(Number(e.target.value))}
                className="w-full bg-rally-cream border border-rally-teal/20 rounded-lg px-3 py-2 text-rally-teal text-sm focus:outline-none focus:ring-2 focus:ring-rally-teal/20"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs text-rally-teal/40 mb-5">
            Matchups auto-generated per court — everyone plays 4 games.
          </p>
          <div className="flex gap-3">
            <button
              onClick={createSession}
              disabled={loading}
              className="bg-rally-teal hover:bg-rally-teal-mid disabled:bg-rally-teal/30 text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors tracking-wide"
            >
              {loading ? 'Creating…' : 'Create & Start Check-in'}
            </button>
            <button
              onClick={() => setShowNew(false)}
              className="text-rally-teal/50 hover:text-rally-teal px-4 py-2 rounded-lg text-sm transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Active / Pending Session */}
      {(activeSess || pendingSess) && (
        <div>
          <h2 className="text-xs font-sans font-semibold text-rally-teal/40 uppercase tracking-widest mb-3">
            Current Session
          </h2>
          <SessionCard
            session={(activeSess ?? pendingSess)!}
            router={router}
            highlight
            onDelete={isViewingActiveSeason ? deleteSession : undefined}
            deleting={deletingId === (activeSess ?? pendingSess)!.id}
            confirming={confirmDeleteId === (activeSess ?? pendingSess)!.id}
            onConfirmRequest={isViewingActiveSeason ? setConfirmDeleteId : undefined}
            onCancelDelete={() => setConfirmDeleteId(null)}
          />
        </div>
      )}

      {/* Completed sessions */}
      {completed.length > 0 && (
        <div>
          <h2 className="text-xs font-sans font-semibold text-rally-teal/40 uppercase tracking-widest mb-3">
            {isViewingActiveSeason ? 'Recent Sessions' : 'Sessions'}
          </h2>
          <div className="space-y-2">
            {completed.slice(0, isViewingActiveSeason ? 5 : completed.length).map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                router={router}
                onDelete={isViewingActiveSeason ? deleteSession : undefined}
                deleting={deletingId === s.id}
                confirming={confirmDeleteId === s.id}
                onConfirmRequest={isViewingActiveSeason ? setConfirmDeleteId : undefined}
                onCancelDelete={() => setConfirmDeleteId(null)}
              />
            ))}
          </div>
        </div>
      )}

      {sessions.length === 0 && !showNew && !showNewSeason && (
        <div className="text-center py-20 text-rally-teal/30">
          <Calendar className="w-12 h-12 mx-auto mb-3 opacity-40" />
          <p className="font-serif text-lg">No sessions yet.</p>
          <p className="text-sm mt-1">
            {isViewingActiveSeason ? 'Create your first session to get started.' : 'No sessions were recorded this season.'}
          </p>
        </div>
      )}
    </div>
  );
}

function SessionCard({
  session,
  router,
  highlight,
  onDelete,
  deleting,
  confirming,
  onConfirmRequest,
  onCancelDelete,
}: {
  session: Session;
  router: ReturnType<typeof useRouter>;
  highlight?: boolean;
  onDelete?: (id: number) => void;
  deleting: boolean;
  confirming: boolean;
  onConfirmRequest?: (id: number) => void;
  onCancelDelete?: () => void;
}) {
  if (confirming) {
    return (
      <div className={[
        'w-full flex items-center justify-between px-4 py-3 rounded-xl border',
        highlight ? 'bg-rally-sage/20 border-rally-sage' : 'bg-white border-rally-teal/10',
      ].join(' ')}>
        <span className="text-sm text-rally-teal/70 font-sans">
          Delete <strong className="text-rally-teal">{formatDate(session.date)}</strong>? This cannot be undone.
        </span>
        <div className="flex items-center gap-2 ml-4 shrink-0">
          <button
            onClick={() => onDelete?.(session.id)}
            disabled={deleting}
            className="bg-red-500 hover:bg-red-600 disabled:bg-red-300 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
          <button
            onClick={onCancelDelete}
            className="text-rally-teal/50 hover:text-rally-teal px-3 py-1.5 rounded-lg text-xs transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={[
        'w-full flex items-center justify-between p-4 rounded-xl border transition-all group',
        highlight
          ? 'bg-rally-sage/20 border-rally-sage'
          : 'bg-white border-rally-teal/10',
      ].join(' ')}
    >
      <button
        onClick={() => router.push(`/organizer/session/${session.id}`)}
        className="flex items-center gap-3 flex-1 text-left hover:opacity-80 transition-opacity"
      >
        {STATUS_ICON[session.status]}
        <div>
          <div className="font-medium text-rally-teal text-sm">{formatDate(session.date)}</div>
          <div className="text-xs text-rally-teal/50 mt-0.5">
            {STATUS_LABEL[session.status]} · {session.num_courts} courts
          </div>
        </div>
      </button>
      <div className="flex items-center gap-2">
        {onConfirmRequest && (
          <button
            onClick={(e) => { e.stopPropagation(); onConfirmRequest(session.id); }}
            className="p-1.5 text-rally-teal/20 hover:text-red-400 transition-colors"
            title="Delete session"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
        <ChevronRight
          onClick={() => router.push(`/organizer/session/${session.id}`)}
          className="w-4 h-4 text-rally-teal/20 group-hover:text-rally-teal/40 transition-colors cursor-pointer"
        />
      </div>
    </div>
  );
}
