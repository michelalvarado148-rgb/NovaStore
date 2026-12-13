import { NextResponse } from 'next/server';
import { importBackup } from '@/lib/backups';
import { backupState, requireAdminUser } from '@/app/api/admin/guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Esta ruta sólo admite POST; el resto recibe un 405 JSON explícito. */
export function GET() {
  return NextResponse.json(
    { ok: false, error: 'Método no permitido. Usa POST para importar una copia.' },
    { status: 405, headers: { Allow: 'POST' } },
  );
}
export const maxDuration = 300;

/** Tope del archivo de respaldo aceptado al importar. */
const MAX_IMPORT_BYTES = 64 * 1024 * 1024;

function fail(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

/** Importa un archivo JSON de respaldo y devuelve la lista actualizada. */
export async function POST(request: Request) {
  const guard = await requireAdminUser();
  if (!guard.ok) return guard.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('No se pudo leer el archivo. Inténtalo de nuevo.');
  }

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return fail('Selecciona un archivo JSON de respaldo de NEXUS MARKET.');
  }
  if (file.size > MAX_IMPORT_BYTES) {
    return fail('El archivo supera los 64 MB. Elige una copia más liviana.');
  }

  let text: string;
  try {
    text = await file.text();
  } catch {
    return fail('No se pudo leer el contenido del archivo.');
  }

  const result = await importBackup(text, guard.userId);
  if (!result.ok) {
    return fail(result.error, 400);
  }

  return NextResponse.json({ ok: true, backup: result.backup, ...backupState() });
}
