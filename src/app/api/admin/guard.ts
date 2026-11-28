import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getBackupSettings, listBackups } from '@/lib/backups';

export type AdminGuard = { ok: true; userId: number } | { ok: false; response: NextResponse };

/** Sólo el administrador autenticado puede tocar las copias de seguridad. */
export async function requireAdminUser(): Promise<AdminGuard> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Tu sesión expiró. Vuelve a iniciar sesión como administrador.' },
        { status: 401 },
      ),
    };
  }
  if (user.role !== 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Solo el administrador puede gestionar las copias de seguridad.' },
        { status: 403 },
      ),
    };
  }
  return { ok: true, userId: user.id };
}

/** Estado que devuelve cada operación para refrescar la lista sin recargar. */
export function backupState() {
  return { backups: listBackups(), settings: getBackupSettings() };
}
