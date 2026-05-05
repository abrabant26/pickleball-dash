'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Calendar, ChevronRight, CheckCircle, Clock, AlertCircle, Trash2 } from 'lucide-react';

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
  const [sessions, setSessions] = useState<Session[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [newCourts, setNewCourts] = useState(4);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    fetch('/api/sessions').then((r) => r.json()).then(setSessions);
  }, []);

  async function deleteSession(id: number) {
    if (!confirm('Delete this session and all its data?')) return;
    setDeletingId(id);
    await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
    setSessions((prev) => prev.filter((s) => s.id !== id));
    setDeletingId(null);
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

  const active    = sessions.find((s) => s.status === 'active');
  const pending   = sessions.find((s) => s.status === 'pending');
  const completed = sessions.filter((s) => s.status === 'completed' && !s.is_historical);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-serif text-rally-teal">Dashboard</h1>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-2 bg-rally-teal hover:bg-rally-teal-mid text-white px-4 py-2 rounded-lg font-medium text-sm transition-colors tracking-wide"
        >
          <Plus className="w-4 h-4" />
          New Session
        </button>
      </div>

      {/* New session form */}
      {showNew && (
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
      {(active || pending) && (
        <div>
          <h2 className="text-xs font-sans font-semibold text-rally-teal/40 uppercase tracking-widest mb-3">
            Current Session
          </h2>
          <SessionCard session={(active ?? pending)!} router={router} highlight onDelete={deleteSession} deleting={deletingId === (active ?? pending)!.id} />
        </div>
      )}

      {/* Recent completed sessions */}
      {completed.length > 0 && (
        <div>
          <h2 className="text-xs font-sans font-semibold text-rally-teal/40 uppercase tracking-widest mb-3">
            Recent Sessions
          </h2>
          <div className="space-y-2">
            {completed.slice(0, 5).map((s) => (
              <SessionCard key={s.id} session={s} router={router} onDelete={deleteSession} deleting={deletingId === s.id} />
            ))}
          </div>
        </div>
      )}

      {sessions.length === 0 && !showNew && (
        <div className="text-center py-20 text-rally-teal/30">
          <Calendar className="w-12 h-12 mx-auto mb-3 opacity-40" />
          <p className="font-serif text-lg">No sessions yet.</p>
          <p className="text-sm mt-1">Create your first session to get started.</p>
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
}: {
  session: Session;
  router: ReturnType<typeof useRouter>;
  highlight?: boolean;
  onDelete: (id: number) => void;
  deleting: boolean;
}) {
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
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(session.id); }}
          disabled={deleting}
          className="p-1.5 text-rally-teal/20 hover:text-red-400 transition-colors disabled:opacity-40"
          title="Delete session"
        >
          <Trash2 className="w-4 h-4" />
        </button>
        <ChevronRight
          onClick={() => router.push(`/organizer/session/${session.id}`)}
          className="w-4 h-4 text-rally-teal/20 group-hover:text-rally-teal/40 transition-colors cursor-pointer"
        />
      </div>
    </div>
  );
}
