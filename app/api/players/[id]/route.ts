import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

function isAuthed() {
  return cookies().get('rally_auth')?.value === (process.env.SESSION_SECRET ?? 'dev-secret');
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { name, active, isSub } = await req.json();
  const db = getDb();

  const updates: string[] = [];
  const values: (string | number)[] = [];

  if (name !== undefined) { updates.push('name = ?'); values.push(name.trim()); }
  if (active !== undefined) { updates.push('active = ?'); values.push(active ? 1 : 0); }
  if (isSub !== undefined) { updates.push('is_sub = ?'); values.push(isSub ? 1 : 0); }

  if (updates.length === 0) return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });

  values.push(params.id);
  db.prepare(`UPDATE players SET ${updates.join(', ')} WHERE id = ?`).run(...values);

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getDb();
  db.prepare('UPDATE players SET active = 0 WHERE id = ?').run(params.id);
  return NextResponse.json({ ok: true });
}
