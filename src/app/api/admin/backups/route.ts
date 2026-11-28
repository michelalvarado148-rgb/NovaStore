import { NextResponse } from 'next/server';
import { createBackup, prepareBackups } from '@/lib/backups';
import { backupState, requireAdminUser } from '@/app/api/admin/guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Lista de copias: lectura local instantánea, sin esperar a Supabase. */
export async function GET() {
  const guard = await requireAdminUser();
  if (!guard.ok) return guard.response;

  await prepareBackups();
  return NextResponse.json({ ok: true, ...backupState() });
}

/** Crea una copia manual y devuelve la lista ya actualizada. */
export async function POST(request: Request) {
  const guard = await requireAdminUser();
  if (!guard.ok) return guard.response;

  let body: { name?: string; note?: string | null } = {};
  try {
    body = (await request.json()) as { name?: string; note?: string | null };
  } catch {
    // Sin cuerpo: se usa el nombre automático.
  }

  const result = await createBackup({
    kind: 'manual',
    name: typeof body?.name === 'string' ? body.name : undefined,
    note: typeof body?.note === 'string' ? body.note : null,
    createdBy: guard.userId,
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 500 });
  }

  return NextResponse.json({ ok: true, backup: result.backup, ...backupState() });
}
