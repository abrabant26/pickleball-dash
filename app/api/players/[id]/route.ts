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

  const setClauses: string[] = [];
  const args: (string | number)[] = [];

  if (name !== undefined) { setClauses.push('name = ?'); args.push(name.trim()); }
  if (active !== undefined) { setClauses.push('active = ?'); args.push(active ? 1 : 0); }
  if (isSub !== undefined) { setClauses.push('is_sub = ?'); args.push(isSub ? 1 : 0); }

  if (setClauses.length === 0) return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });

  args.push(params.id);
  await db.execute({ sql: `UPDATE players SET ${setClauses.join(', ')} WHERE id = ?`, args });

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getDb();
  await db.execute({ sql: 'UPDATE players SET active = 0 WHERE id = ?', args: [params.id] });
  return NextResponse.json({ ok: true });
}
