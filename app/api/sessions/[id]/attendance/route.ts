import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

// GET: list all active players with their attendance status for this session
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const db = getDb();
  const session = db.prepare('SELECT season_id FROM sessions WHERE id = ?').get(params.id) as
    | { season_id: number }
    | undefined;
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const players = db
    .prepare(`
      SELECT p.id, p.name, p.is_sub,
        COALESCE(a.present, 0) as present
      FROM players p
      LEFT JOIN attendance a ON a.player_id = p.id AND a.session_id = ?
      WHERE p.season_id = ? AND p.active = 1
      ORDER BY p.name ASC
    `)
    .all(params.id, session.season_id) as {
    id: number;
    name: string;
    is_sub: number;
    present: number;
  }[];

  return NextResponse.json(players);
}

// POST: set attendance for one or more players
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { playerId, present } = await req.json();
  const db = getDb();

  db.prepare(`
    INSERT INTO attendance (session_id, player_id, present)
    VALUES (?, ?, ?)
    ON CONFLICT(session_id, player_id) DO UPDATE SET present = excluded.present
  `).run(params.id, playerId, present ? 1 : 0);

  return NextResponse.json({ ok: true });
}

// PUT: bulk set attendance
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { playerIds }: { playerIds: number[] } = await req.json();
  const db = getDb();
  const session = db.prepare('SELECT season_id FROM sessions WHERE id = ?').get(params.id) as
    | { season_id: number }
    | undefined;
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const allPlayers = db
    .prepare('SELECT id FROM players WHERE season_id = ? AND active = 1')
    .all(session.season_id) as { id: number }[];

  const presentSet = new Set(playerIds);
  const upsert = db.prepare(`
    INSERT INTO attendance (session_id, player_id, present)
    VALUES (?, ?, ?)
    ON CONFLICT(session_id, player_id) DO UPDATE SET present = excluded.present
  `);

  const bulkUpsert = db.transaction(() => {
    for (const p of allPlayers) {
      upsert.run(params.id, p.id, presentSet.has(p.id) ? 1 : 0);
    }
  });
  bulkUpsert();

  return NextResponse.json({ ok: true });
}
