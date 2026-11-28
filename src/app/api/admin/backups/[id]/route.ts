import { NextResponse } from 'next/server';
import { deleteBackup } from '@/lib/backups';
import { backupState, requireAdminUser } from '@/app/api/admin/guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Contrato de la ruta: sólo admite DELETE. Cualquier otro método recibe un
 * error JSON explícito (405) en lugar de una respuesta sin cuerpo.
 */
export function GET() {
  return NextResponse.json(
    { ok: false, error: 'Método no permitido. Usa DELETE para eliminar una copia.' },
    { status: 405, headers: { Allow: 'DELETE' } },
  );
}

function fail(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

/** Elimina una copia y su archivo, y devuelve la lista actualizada. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminUser();
  if (!guard.ok) return guard.response;

  const { id } = await ctx.params;
  const numeric = Number.parseInt(id, 10);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return fail('Solicitud inválida: falta el identificador de la copia.');
  }

  const result = await deleteBackup(numeric);
  if (!result.ok) {
    return fail(result.error ?? 'No se pudo eliminar la copia.');
  }

  return NextResponse.json({ ok: true, deleted: numeric, ...backupState() });
}
