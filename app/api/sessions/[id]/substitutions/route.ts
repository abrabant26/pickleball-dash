import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { rosterPlayerId, subName } = await req.json();
  if (!rosterPlayerId || !subName?.trim()) {
    return NextResponse.json({ error: 'rosterPlayerId and subName required' }, { status: 400 });
  }

  const db = getDb();
  const sessionResult = await db.execute({
    sql: 'SELECT season_id FROM sessions WHERE id = ?',
    args: [params.id],
  });
  const session = sessionResult.rows[0] as unknown as { season_id: number } | undefined;
  if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

  const existingResult = await db.execute({
    sql: 'SELECT id FROM players WHERE name = ? AND season_id = ?',
    args: [subName.trim(), session.season_id],
  });

  let subPlayerId: number;
  if (existingResult.rows.length > 0) {
    subPlayerId = (existingResult.rows[0] as unknown as { id: number }).id;
  } else {
    const insertResult = await db.execute({
      sql: 'INSERT INTO players (name, active, is_sub, season_id) VALUES (?, 1, 1, ?)',
      args: [subName.trim(), session.season_id],
    });
    subPlayerId = Number(insertResult.lastInsertRowid);
  }

  await db.batch(
    [
      {
        sql: `INSERT INTO attendance (session_id, player_id, present) VALUES (?, ?, 0)
              ON CONFLICT(session_id, player_id) DO UPDATE SET present = 0`,
        args: [params.id, rosterPlayerId],
      },
      {
        sql: `INSERT INTO attendance (session_id, player_id, present) VALUES (?, ?, 1)
              ON CONFLICT(session_id, player_id) DO UPDATE SET present = 1`,
        args: [params.id, subPlayerId],
      },
      {
        sql: `INSERT INTO session_substitutions (session_id, roster_player_id, sub_player_id) VALUES (?, ?, ?)
              ON CONFLICT(session_id, roster_player_id) DO UPDATE SET sub_player_id = excluded.sub_player_id`,
        args: [params.id, rosterPlayerId, subPlayerId],
      },
    ],
    'write'
  );

  return NextResponse.json({ ok: true, subPlayerId });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { rosterPlayerId } = await req.json();
  const db = getDb();

  const subResult = await db.execute({
    sql: 'SELECT sub_player_id FROM session_substitutions WHERE session_id = ? AND roster_player_id = ?',
    args: [params.id, rosterPlayerId],
  });
  const sub = subResult.rows[0] as unknown as { sub_player_id: number } | undefined;

  if (sub) {
    await db.execute({
      sql: 'DELETE FROM attendance WHERE session_id = ? AND player_id = ?',
      args: [params.id, sub.sub_player_id],
    });
  }

  await db.execute({
    sql: 'DELETE FROM session_substitutions WHERE session_id = ? AND roster_player_id = ?',
    args: [params.id, rosterPlayerId],
  });

  return NextResponse.json({ ok: true });
}
