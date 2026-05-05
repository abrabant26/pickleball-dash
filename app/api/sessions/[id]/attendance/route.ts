import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const db = getDb();
  const sessionResult = await db.execute({
    sql: 'SELECT season_id FROM sessions WHERE id = ?',
    args: [params.id],
  });
  const session = sessionResult.rows[0] as unknown as { season_id: number } | undefined;
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const result = await db.execute({
    sql: `SELECT p.id, p.name, p.is_sub,
        COALESCE(a.present, 0) as present
      FROM players p
      LEFT JOIN attendance a ON a.player_id = p.id AND a.session_id = ?
      WHERE p.season_id = ? AND p.active = 1
      ORDER BY p.name ASC`,
    args: [params.id, session.season_id],
  });

  return NextResponse.json(result.rows);
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { playerId, present } = await req.json();
  const db = getDb();

  await db.execute({
    sql: `INSERT INTO attendance (session_id, player_id, present)
          VALUES (?, ?, ?)
          ON CONFLICT(session_id, player_id) DO UPDATE SET present = excluded.present`,
    args: [params.id, playerId, present ? 1 : 0],
  });

  return NextResponse.json({ ok: true });
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { playerIds }: { playerIds: number[] } = await req.json();
  const db = getDb();

  const sessionResult = await db.execute({
    sql: 'SELECT season_id FROM sessions WHERE id = ?',
    args: [params.id],
  });
  const session = sessionResult.rows[0] as unknown as { season_id: number } | undefined;
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const playersResult = await db.execute({
    sql: 'SELECT id FROM players WHERE season_id = ? AND active = 1',
    args: [session.season_id],
  });
  const allPlayers = playersResult.rows as unknown as { id: number }[];
  const presentSet = new Set(playerIds);

  await db.batch(
    allPlayers.map((p) => ({
      sql: `INSERT INTO attendance (session_id, player_id, present)
            VALUES (?, ?, ?)
            ON CONFLICT(session_id, player_id) DO UPDATE SET present = excluded.present`,
      args: [params.id, p.id, presentSet.has(p.id) ? 1 : 0],
    })),
    'write'
  );

  return NextResponse.json({ ok: true });
}
