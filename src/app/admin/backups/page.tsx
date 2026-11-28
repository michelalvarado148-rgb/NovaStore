import BackupsManager from '@/components/admin/BackupsManager';
import { requireAdmin } from '@/lib/auth';
import { getBackupSettings, listBackups, maybeRunAutomaticBackup } from '@/lib/backups';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Copias de seguridad' };

export default async function AdminBackupsPage() {
  await requireAdmin('/admin/backups');

  // Lectura local instantánea: la lista no espera a Supabase ni a la copia
  // automática, que se ejecuta en segundo plano sin bloquear la página.
  const backups = listBackups();
  const settings = getBackupSettings();
  void maybeRunAutomaticBackup().catch(() => {
    // Si falla, se reintenta en la próxima visita o con el temporizador.
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black text-white">Copias de seguridad</h1>
        <p className="text-sm text-slate-400">
          Guarda, descarga y restaura toda la tienda: productos, categorías, imágenes y URL, precios,
          stock, usuarios, saldos, pedidos, comprobantes y configuraciones.
        </p>
      </div>

      <BackupsManager initialBackups={backups} initialSettings={settings} />
    </div>
  );
}
