/**
 * Tipos y etiquetas de las copias de seguridad.
 *
 * Este módulo es puro (no importa la base de datos ni Supabase) para que la
 * interfaz del panel pueda usarlo en el navegador sin arrastrar el servidor.
 */

export type BackupKind = 'manual' | 'automatica' | 'importada';
export type BackupStatus = 'completa' | 'incompleta' | 'error';

export type BackupSummary = {
  id: number;
  name: string;
  kind: BackupKind;
  status: BackupStatus;
  size_bytes: number;
  rows_count: number;
  tables_count: number;
  checksum: string;
  origin: string | null;
  note: string | null;
  created_by: number | null;
  created_at: string;
};

export type BackupSettings = {
  enabled: boolean;
  frequency: 'diaria' | 'semanal';
  lastRunAt: string | null;
  lastBackupAt: string | null;
};

export const KIND_LABELS: Record<BackupKind, string> = {
  manual: 'Manual',
  automatica: 'Automática',
  importada: 'Importada',
};

export const STATUS_LABELS: Record<BackupStatus, string> = {
  completa: 'Completa',
  incompleta: 'Incompleta',
  error: 'Error',
};

export function backupStatusTone(status: string): string {
  if (status === 'completa') return 'badge badge-success';
  if (status === 'incompleta') return 'badge badge-warning';
  return 'badge badge-danger';
}
