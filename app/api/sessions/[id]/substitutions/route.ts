import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

// POST: assign a sub for an absent roster player
// Body: { rosterPlayerId, subName } — finds or creates the sub player, marks them present
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { rosterPlayerId, subName } = await req.json();
  if (!rosterPlayerId || !subName?.trim()) {
    return NextResponse.json({ error: 'rosterPlayerId and subName required' }, { status: 400 });
  }

  const db = getDb();
  const session = db.prepare('SELECT season_id FROM sessions WHERE id = ?').get(params.id) as
    | { season_id: number }
    | undefined;
  if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

  // Find or create the sub player (is_sub = 1, tied to the same season)
  let subPlayer = db
    .prepare('SELECT id FROM players WHERE name = ? AND season_id = ?')
    .get(subName.trim(), session.season_id) as { id: number } | undefined;

  if (!subPlayer) {
    const r = db
      .prepare('INSERT INTO players (name, active, is_sub, season_id) VALUES (?, 1, 1, ?)')
      .run(subName.trim(), session.season_id);
    subPlayer = { id: r.lastInsertRowid as number };
  }

  const subPlayerId = subPlayer.id;

  // Mark absent player as not present (they're not playing)
  db.prepare(`
    INSERT INTO attendance (session_id, player_id, present)
    VALUES (?, ?, 0)
    ON CONFLICT(session_id, player_id) DO UPDATE SET present = 0
  `).run(params.id, rosterPlayerId);

  // Mark sub as present
  db.prepare(`
    INSERT INTO attendance (session_id, player_id, present)
    VALUES (?, ?, 1)
    ON CONFLICT(session_id, player_id) DO UPDATE SET present = 1
  `).run(params.id, subPlayerId);

  // Create substitution record (upsert — one sub per absent player per session)
  db.prepare(`
    INSERT INTO session_substitutions (session_id, roster_player_id, sub_player_id)
    VALUES (?, ?, ?)
    ON CONFLICT(session_id, roster_player_id) DO UPDATE SET sub_player_id = excluded.sub_player_id
  `).run(params.id, rosterPlayerId, subPlayerId);

  return NextResponse.json({ ok: true, subPlayerId });
}

// DELETE: remove a substitution assignment
// Body: { rosterPlayerId }
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { rosterPlayerId } = await req.json();
  const db = getDb();

  // Find the sub before deleting
  const sub = db
    .prepare('SELECT sub_player_id FROM session_substitutions WHERE session_id = ? AND roster_player_id = ?')
    .get(params.id, rosterPlayerId) as { sub_player_id: number } | undefined;

  if (sub) {
    // Remove sub from attendance
    db.prepare('DELETE FROM attendance WHERE session_id = ? AND player_id = ?')
      .run(params.id, sub.sub_player_id);
  }

  db.prepare('DELETE FROM session_substitutions WHERE session_id = ? AND roster_player_id = ?')
    .run(params.id, rosterPlayerId);

  return NextResponse.json({ ok: true });
}
