import { NextResponse } from 'next/server';
import { restoreBackup } from '@/lib/backups';
import { backupState, requireAdminUser } from '@/app/api/admin/guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Esta ruta sólo admite POST; el resto recibe un 405 JSON explícito. */
export function GET() {
  return NextResponse.json(
    { ok: false, error: 'Método no permitido. Usa POST para restaurar una copia.' },
    { status: 405, headers: { Allow: 'POST' } },
  );
}
export const maxDuration = 300;

function fail(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

/** Restaura una copia: primero protege el estado actual y luego reemplaza los datos. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminUser();
  if (!guard.ok) return guard.response;

  const { id } = await ctx.params;
  const numeric = Number.parseInt(id, 10);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return fail('Solicitud inválida: falta el identificador de la copia.');
  }

  let body: { confirm?: string } = {};
  try {
    body = (await request.json()) as { confirm?: string };
  } catch {
    // Sin cuerpo no hay confirmación explícita.
  }
  if (body?.confirm !== 'RESTAURAR') {
    return fail('Confirma la restauración para continuar.');
  }

  const result = await restoreBackup(numeric, guard.userId);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    rows: result.rows,
    tables: result.tables,
    safety: result.safety,
    ...backupState(),
  });
}
