'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetch('/api/auth')
      .then((r) => r.json())
      .then(({ authed }) => {
        if (authed) router.replace('/organizer/dashboard');
        else setChecking(false);
      })
      .catch(() => setChecking(false));
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setError('Incorrect password');
      } else {
        router.push('/organizer/dashboard');
      }
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  }

  if (checking) return null;

  return (
    <div className="min-h-screen flex items-center justify-center bg-rally-cream">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <p className="font-sans font-bold tracking-[0.25em] uppercase text-3xl text-rally-teal mb-1">
            RALLY
          </p>
          <p className="text-rally-teal/50 text-sm tracking-widest uppercase">Organizer</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl p-8 border border-rally-teal/10 shadow-sm"
        >
          <label className="block text-xs font-medium text-rally-teal/60 tracking-widest uppercase mb-2">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-rally-cream border border-rally-teal/20 rounded-lg px-4 py-3 text-rally-teal placeholder-rally-teal/30 focus:outline-none focus:ring-2 focus:ring-rally-teal/30 focus:border-rally-teal/40 text-sm"
            placeholder="Enter password"
            autoFocus
          />
          {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
          <button
            type="submit"
            disabled={loading || !password}
            className="w-full mt-5 bg-rally-teal hover:bg-rally-teal-mid disabled:bg-rally-teal/30 text-white font-medium py-3 rounded-lg transition-colors tracking-wider text-sm uppercase"
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-sm text-rally-teal/30 mt-5">
          <a href="/leaderboard" className="hover:text-rally-teal/60 transition-colors">
            ← Leaderboard
          </a>
        </p>
      </div>
    </div>
  );
}
