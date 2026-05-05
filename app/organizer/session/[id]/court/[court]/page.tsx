'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { CheckCircle } from 'lucide-react';

interface MatchData {
  id: number;
  round: number;
  court: number;
  team_a_p1_name: string;
  team_a_p2_name: string;
  team_b_p1_name: string;
  team_b_p2_name: string;
  score_a: number | null;
  score_b: number | null;
  status: string;
}

export default function CourtPage() {
  const { id: sessionId, court } = useParams<{ id: string; court: string }>();
  const searchParams = useSearchParams();
  const matchId = searchParams.get('matchId');

  const [match, setMatch] = useState<MatchData | null>(null);
  const [scoreA, setScoreA] = useState('');
  const [scoreB, setScoreB] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!matchId) return;
    fetch(`/api/matches/${matchId}`)
      .then((r) => r.json())
      .then((data) => {
        setMatch(data);
        if (data.score_a != null) setScoreA(data.score_a.toString());
        if (data.score_b != null) setScoreB(data.score_b.toString());
        if (data.status === 'completed') setSaved(true);
      });
  }, [matchId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!matchId) return;
    setError('');
    setSaving(true);

    const res = await fetch(`/api/matches/${matchId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scoreA: Number(scoreA), scoreB: Number(scoreB) }),
    });

    if (!res.ok) {
      const j = await res.json();
      setError(j.error ?? 'Something went wrong');
    } else {
      setSaved(true);
    }
    setSaving(false);
  }

  if (!matchId) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6 text-center">
        <div className="text-gray-400">
          <div className="text-4xl mb-3">🏓</div>
          <p className="text-lg font-semibold text-white mb-1">Court {court}</p>
          <p>No active match found for this court.</p>
          <p className="text-sm mt-2">Ask the organizer to share a QR code with the match link.</p>
        </div>
      </div>
    );
  }

  if (!match) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center text-gray-400">
        Loading…
      </div>
    );
  }

  if (saved && match.status === 'completed' && scoreA && scoreB) {
    const a = Number(scoreA);
    const b = Number(scoreB);
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
        <div className="max-w-sm w-full text-center">
          <CheckCircle className="w-16 h-16 text-emerald-400 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-white mb-2">Score Submitted!</h1>
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 mt-4">
            <p className="text-gray-400 text-sm mb-3">Court {match.court} · Round {match.round}</p>
            <div className="flex items-center justify-between gap-4 text-lg">
              <div className="text-left flex-1">
                <div className={`font-bold ${a > b ? 'text-emerald-400' : 'text-gray-300'}`}>
                  {match.team_a_p1_name}
                </div>
                <div className={`${a > b ? 'text-emerald-300' : 'text-gray-400'}`}>
                  {match.team_a_p2_name}
                </div>
              </div>
              <div className="font-bold text-2xl text-white whitespace-nowrap">
                <span className={a > b ? 'text-emerald-400' : 'text-gray-400'}>{a}</span>
                <span className="text-gray-600 mx-2">–</span>
                <span className={b > a ? 'text-emerald-400' : 'text-gray-400'}>{b}</span>
              </div>
              <div className="text-right flex-1">
                <div className={`font-bold ${b > a ? 'text-emerald-400' : 'text-gray-300'}`}>
                  {match.team_b_p1_name}
                </div>
                <div className={`${b > a ? 'text-emerald-300' : 'text-gray-400'}`}>
                  {match.team_b_p2_name}
                </div>
              </div>
            </div>
          </div>
          <button
            onClick={() => setSaved(false)}
            className="mt-4 text-sm text-gray-500 hover:text-gray-400 transition-colors"
          >
            Edit score
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
      <div className="max-w-sm w-full">
        <div className="text-center mb-6">
          <div className="text-3xl mb-2">🏓</div>
          <h1 className="text-xl font-bold text-white">Court {match.court}</h1>
          <p className="text-gray-400 text-sm">Round {match.round} · Enter Final Score</p>
        </div>

        <form onSubmit={submit} className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-5">
          {/* Team A */}
          <div>
            <div className="mb-2">
              <div className="font-semibold text-white">{match.team_a_p1_name}</div>
              <div className="text-gray-400 text-sm">{match.team_a_p2_name}</div>
            </div>
            <input
              type="number"
              min={0}
              max={9}
              value={scoreA}
              onChange={(e) => setScoreA(e.target.value)}
              placeholder="Score (0–9)"
              required
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-white text-xl text-center font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="text-center text-gray-600 font-bold">vs</div>

          {/* Team B */}
          <div>
            <div className="mb-2">
              <div className="font-semibold text-white">{match.team_b_p1_name}</div>
              <div className="text-gray-400 text-sm">{match.team_b_p2_name}</div>
            </div>
            <input
              type="number"
              min={0}
              max={9}
              value={scoreB}
              onChange={(e) => setScoreB(e.target.value)}
              placeholder="Score (0–9)"
              required
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-white text-xl text-center font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {error && <p className="text-red-400 text-sm text-center">{error}</p>}

          <button
            type="submit"
            disabled={saving || !scoreA || !scoreB}
            className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-700 disabled:text-gray-500 text-white font-bold py-3 rounded-lg text-lg transition-colors"
          >
            {saving ? 'Submitting…' : 'Submit Score'}
          </button>

          <p className="text-xs text-center text-gray-600">
            One team must reach 9. No ties.
          </p>
        </form>
      </div>
    </div>
  );
}
