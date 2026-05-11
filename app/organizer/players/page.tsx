'use client';

import { useEffect, useState } from 'react';
import { UserPlus, Pencil, X, Check, Users, ChevronDown, Archive } from 'lucide-react';

interface Season {
  id: number;
  name: string;
  active: number;
}

interface Player {
  id: number;
  name: string;
  active: number;
  is_sub: number;
}

export default function PlayersPage() {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<number | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [newName, setNewName] = useState('');
  const [isSub, setIsSub] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/seasons')
      .then((r) => r.json())
      .then((rows: Season[]) => {
        setSeasons(rows);
        const active = rows.find((s) => s.active === 1);
        if (active) setSelectedSeasonId(active.id);
      });
  }, []);

  async function load(seasonId: number) {
    try {
      const res = await fetch(`/api/players?seasonId=${seasonId}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json();
      setPlayers(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Failed to load players', e);
    }
  }

  useEffect(() => {
    if (selectedSeasonId === null) return;
    load(selectedSeasonId);
  }, [selectedSeasonId]);

  const selectedSeason = seasons.find((s) => s.id === selectedSeasonId);
  const isActiveSeason = Boolean(selectedSeason?.active);

  async function addPlayer(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !selectedSeasonId) return;
    setLoading(true);
    await fetch('/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim(), isSub }),
    });
    setNewName('');
    setIsSub(false);
    await load(selectedSeasonId);
    setLoading(false);
  }

  async function saveEdit(id: number) {
    if (!selectedSeasonId) return;
    await fetch(`/api/players/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: editName.trim() }),
    });
    setEditId(null);
    await load(selectedSeasonId);
  }

  async function toggleActive(id: number, active: number) {
    if (!selectedSeasonId) return;
    await fetch(`/api/players/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: active ? 0 : 1 }),
    });
    await load(selectedSeasonId);
  }

  async function convertToRoster(id: number) {
    if (!selectedSeasonId) return;
    await fetch(`/api/players/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isSub: false }),
    });
    await load(selectedSeasonId);
  }

  const roster = players.filter((p) => p.active && !p.is_sub);
  const subs = players.filter((p) => p.active && p.is_sub);
  const inactive = players.filter((p) => !p.active);

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-serif text-rally-teal">Players</h1>
          {seasons.length > 1 && (
            <div className="relative">
              <select
                value={selectedSeasonId ?? ''}
                onChange={(e) => setSelectedSeasonId(Number(e.target.value))}
                className="appearance-none bg-white border border-rally-teal/20 text-rally-teal text-sm font-sans font-medium rounded-lg pl-3 pr-8 py-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-rally-teal/20 transition-colors hover:bg-rally-cream"
              >
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}{s.active ? ' · current' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-rally-teal/40" />
            </div>
          )}
        </div>
        <span className="text-sm text-rally-teal/40 font-sans">{roster.length} on roster</span>
      </div>

      {/* Past season banner */}
      {!isActiveSeason && selectedSeason && (
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl px-4 py-3 text-sm font-sans">
          <Archive className="w-4 h-4 shrink-0" />
          <span>
            Viewing <strong>{selectedSeason.name}</strong> — read only.
          </span>
        </div>
      )}

      {/* Add player form — active season only */}
      {isActiveSeason && (
        <form
          onSubmit={addPlayer}
          className="bg-white border border-rally-teal/10 rounded-2xl p-5 shadow-sm flex gap-3 items-end"
        >
          <div className="flex-1">
            <label className="block text-xs text-rally-teal/50 tracking-widest uppercase mb-1.5 font-sans">
              Name
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Player name"
              className="w-full bg-rally-cream border border-rally-teal/20 rounded-lg px-3 py-2 text-rally-teal placeholder-rally-teal/30 text-sm focus:outline-none focus:ring-2 focus:ring-rally-teal/20 font-sans"
            />
          </div>
          <div className="flex items-center gap-2 pb-2">
            <input
              type="checkbox"
              id="isSub"
              checked={isSub}
              onChange={(e) => setIsSub(e.target.checked)}
              className="rounded accent-rally-teal"
            />
            <label htmlFor="isSub" className="text-sm text-rally-teal/50 cursor-pointer whitespace-nowrap font-sans">
              Sub only
            </label>
          </div>
          <button
            type="submit"
            disabled={loading || !newName.trim()}
            className="flex items-center gap-2 bg-rally-teal hover:bg-rally-teal-mid disabled:bg-rally-teal/30 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap tracking-wide font-sans"
          >
            <UserPlus className="w-4 h-4" />
            Add
          </button>
        </form>
      )}

      {/* Roster */}
      <PlayerSection
        title="Season Roster"
        icon={<Users className="w-4 h-4" />}
        players={roster}
        readOnly={!isActiveSeason}
        editId={editId}
        editName={editName}
        onEdit={(p) => { setEditId(p.id); setEditName(p.name); }}
        onSaveEdit={saveEdit}
        onCancelEdit={() => setEditId(null)}
        setEditName={setEditName}
        onToggleActive={toggleActive}
      />

      {/* Subs */}
      {subs.length > 0 && (
        <PlayerSection
          title="Subs"
          players={subs}
          readOnly={!isActiveSeason}
          editId={editId}
          editName={editName}
          onEdit={(p) => { setEditId(p.id); setEditName(p.name); }}
          onSaveEdit={saveEdit}
          onCancelEdit={() => setEditId(null)}
          setEditName={setEditName}
          onToggleActive={toggleActive}
          extraAction={(p) => (
            <button
              onClick={() => convertToRoster(p.id)}
              className="text-xs text-rally-teal/50 hover:text-rally-teal transition-colors font-sans"
            >
              Add to roster
            </button>
          )}
        />
      )}

      {/* Inactive */}
      {inactive.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm text-rally-teal/40 hover:text-rally-teal/60 transition-colors font-sans">
            Inactive players ({inactive.length})
          </summary>
          <div className="mt-2">
            <PlayerSection
              title=""
              players={inactive}
              readOnly={!isActiveSeason}
              editId={editId}
              editName={editName}
              onEdit={(p) => { setEditId(p.id); setEditName(p.name); }}
              onSaveEdit={saveEdit}
              onCancelEdit={() => setEditId(null)}
              setEditName={setEditName}
              onToggleActive={toggleActive}
            />
          </div>
        </details>
      )}
    </div>
  );
}

function PlayerSection({
  title,
  icon,
  players,
  readOnly,
  editId,
  editName,
  onEdit,
  onSaveEdit,
  onCancelEdit,
  setEditName,
  onToggleActive,
  extraAction,
}: {
  title: string;
  icon?: React.ReactNode;
  players: Player[];
  readOnly?: boolean;
  editId: number | null;
  editName: string;
  onEdit: (p: Player) => void;
  onSaveEdit: (id: number) => void;
  onCancelEdit: () => void;
  setEditName: (s: string) => void;
  onToggleActive: (id: number, active: number) => void;
  extraAction?: (p: Player) => React.ReactNode;
}) {
  if (!players.length && !title) return null;

  return (
    <div>
      {title && (
        <h2 className="flex items-center gap-2 text-xs font-sans font-semibold text-rally-teal/40 uppercase tracking-widest mb-3">
          {icon}
          {title}
        </h2>
      )}
      <div className="bg-white border border-rally-teal/10 rounded-2xl overflow-hidden shadow-sm">
        {players.map((p, i) => (
          <div
            key={p.id}
            className={[
              'flex items-center gap-3 px-4 py-3',
              i > 0 ? 'border-t border-rally-teal/6' : '',
            ].join(' ')}
          >
            {!readOnly && editId === p.id ? (
              <>
                <input
                  autoFocus
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onSaveEdit(p.id);
                    if (e.key === 'Escape') onCancelEdit();
                  }}
                  className="flex-1 bg-rally-cream border border-rally-teal/20 rounded-lg px-3 py-1.5 text-rally-teal text-sm focus:outline-none focus:ring-2 focus:ring-rally-teal/20 font-sans"
                />
                <button onClick={() => onSaveEdit(p.id)}>
                  <Check className="w-4 h-4 text-rally-teal" />
                </button>
                <button onClick={onCancelEdit}>
                  <X className="w-4 h-4 text-rally-teal/30" />
                </button>
              </>
            ) : (
              <>
                <span className="flex-1 text-rally-teal text-sm font-sans font-medium">{p.name}</span>
                {!readOnly && extraAction?.(p)}
                {!readOnly && (
                  <button
                    onClick={() => onEdit(p)}
                    className="text-rally-teal/25 hover:text-rally-teal/60 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {!readOnly && (
                  <button
                    onClick={() => onToggleActive(p.id, p.active)}
                    className="text-xs text-rally-teal/30 hover:text-rally-teal/60 transition-colors font-sans"
                  >
                    {p.active ? 'Remove' : 'Restore'}
                  </button>
                )}
              </>
            )}
          </div>
        ))}
        {players.length === 0 && (
          <div className="px-4 py-8 text-center text-rally-teal/30 text-sm font-sans">None yet</div>
        )}
      </div>
    </div>
  );
}
