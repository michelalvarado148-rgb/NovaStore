'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { saveAutoBackupAction } from '@/app/actions/backups';
import type { BackupSettings, BackupSummary } from '@/lib/backup-types';
import { KIND_LABELS, STATUS_LABELS, backupStatusTone } from '@/lib/backup-types';
import { formatBytes, formatDateTime, timeAgo } from '@/lib/format';

type Phase = 'idle' | 'procesando' | 'restaurando' | 'eliminando' | 'importando' | 'completado' | 'error';

type Notice = { tone: 'ok' | 'error' | 'info'; text: string } | null;

type ApiState = {
  ok?: boolean;
  error?: string;
  backups?: BackupSummary[];
  settings?: BackupSettings;
  backup?: BackupSummary;
  rows?: number;
  tables?: number;
};

const PHASE_LABEL: Record<Phase, string> = {
  idle: '',
  procesando: 'Procesando',
  restaurando: 'Restaurando',
  eliminando: 'Eliminando',
  importando: 'Importando',
  completado: 'Completado',
  error: 'Error',
};

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function BackupsManager({
  initialBackups,
  initialSettings,
}: {
  initialBackups: BackupSummary[];
  initialSettings: BackupSettings;
}) {
  const [backups, setBackups] = useState<BackupSummary[]>(initialBackups);
  const [settings, setSettings] = useState<BackupSettings>(initialSettings);
  const [busy, setBusy] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [notice, setNotice] = useState<Notice>(null);
  const [progress, setProgress] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const working = busy !== null;
  const totalBytes = useMemo(
    () => backups.reduce((sum, item) => sum + (item.size_bytes ?? 0), 0),
    [backups],
  );
  const lastBackup = backups[0] ?? null;

  /** Aplica la lista y la configuración que devuelve el servidor. */
  const applyState = useCallback((data: ApiState) => {
    if (Array.isArray(data.backups)) setBackups(data.backups);
    if (data.settings) setSettings(data.settings);
  }, []);

  const fail = useCallback((error: unknown) => {
    setPhase('error');
    setNotice({ tone: 'error', text: errorText(error) });
  }, []);

  /** Vuelve a leer la lista sin recargar la página. */
  const reload = useCallback(
    async (silent = false) => {
      if (!silent) {
        setBusy('listar');
        setPhase('procesando');
      }
      try {
        const res = await fetch('/api/admin/backups', { cache: 'no-store' });
        const data = (await res.json()) as ApiState;
        if (!res.ok || !data.ok) throw new Error(data.error ?? 'No se pudo leer la lista de copias.');
        applyState(data);
        if (!silent) {
          setPhase('completado');
          setNotice({ tone: 'ok', text: 'Lista actualizada.' });
        }
      } catch (error) {
        if (!silent) fail(error);
      } finally {
        if (!silent) setBusy(null);
      }
    },
    [applyState, fail],
  );

  async function createNow() {
    setBusy('crear');
    setPhase('procesando');
    setNotice({ tone: 'info', text: 'Creando la copia y verificando su integridad…' });
    try {
      const res = await fetch('/api/admin/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as ApiState;
      if (!res.ok || !data.ok) throw new Error(data.error ?? 'No se pudo crear la copia.');
      applyState(data);
      setPhase('completado');
      setNotice({
        tone: 'ok',
        text: `Copia «${data.backup?.name ?? 'manual'}» creada y verificada (${formatBytes(
          data.backup?.size_bytes ?? 0,
        )}).`,
      });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function removeBackup(backup: BackupSummary) {
    const ok = window.confirm(
      `¿Eliminar la copia «${backup.name}»?\n\nSe borrará su archivo guardado. Esta acción no se puede deshacer; las demás copias se conservan.`,
    );
    if (!ok) return;

    setBusy(`eliminar:${backup.id}`);
    setPhase('eliminando');
    setNotice({ tone: 'info', text: `Eliminando «${backup.name}»…` });
    // Se quita de la lista al instante; si el servidor falla, se vuelve a leer.
    setBackups((prev) => prev.filter((item) => item.id !== backup.id));
    try {
      const res = await fetch(`/api/admin/backups/${backup.id}`, { method: 'DELETE' });
      const data = (await res.json()) as ApiState;
      if (!res.ok || !data.ok) throw new Error(data.error ?? 'No se pudo eliminar la copia.');
      applyState(data);
      setPhase('completado');
      setNotice({ tone: 'ok', text: 'Copia eliminada. La lista ya está actualizada.' });
    } catch (error) {
      await reload(true);
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function restore(backup: BackupSummary) {
    const ok = window.confirm(
      `¿Restaurar la copia «${backup.name}»?\n\nSe reemplazarán los datos actuales de la tienda por los de esta copia.\n\nAntes de tocar nada se guarda automáticamente una copia del estado actual, y si la restauración falla no se borra nada.`,
    );
    if (!ok) return;

    setBusy(`restaurar:${backup.id}`);
    setPhase('restaurando');
    setNotice({
      tone: 'info',
      text: 'Protegiendo el estado actual y restaurando los datos. No cierres esta pestaña…',
    });
    try {
      const res = await fetch(`/api/admin/backups/${backup.id}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'RESTAURAR' }),
      });
      const data = (await res.json()) as ApiState;
      if (!res.ok || !data.ok) throw new Error(data.error ?? 'No se pudo restaurar la copia.');
      applyState(data);
      setPhase('completado');
      setNotice({
        tone: 'ok',
        text: `Restauración completada: ${data.rows ?? 0} registros en ${
          data.tables ?? 0
        } tablas. La copia de seguridad del estado anterior quedó en el historial.`,
      });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  function importFile(file: File) {
    const form = new FormData();
    form.append('file', file);
    setBusy('importar');
    setPhase('importando');
    setProgress(1);
    setNotice({ tone: 'info', text: `Subiendo «${file.name}»…` });

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/backups/import');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setProgress(Math.max(1, Math.min(100, Math.round((event.loaded / event.total) * 100))));
      }
    };
    xhr.upload.onload = () => {
      setProgress(100);
      setPhase('procesando');
      setNotice({ tone: 'info', text: 'Archivo recibido. Validando y guardando la copia…' });
    };
    xhr.onerror = () => {
      setBusy(null);
      fail(new Error('No se pudo subir el archivo. Revisa tu conexión e inténtalo otra vez.'));
    };
    xhr.onload = () => {
      setBusy(null);
      let data: ApiState = {};
      try {
        data = JSON.parse(xhr.responseText) as ApiState;
      } catch {
        fail(new Error('El servidor no respondió con datos válidos.'));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300 || !data.ok) {
        fail(new Error(data.error ?? 'No se pudo importar el archivo.'));
        return;
      }
      applyState(data);
      setPhase('completado');
      setNotice({
        tone: 'ok',
        text: `Copia «${data.backup?.name ?? file.name}» importada. Ya aparece en el historial y puedes restaurarla.`,
      });
      if (fileRef.current) fileRef.current.value = '';
    };
    xhr.send(form);
  }

  const phaseTone =
    phase === 'error'
      ? 'badge badge-danger'
      : phase === 'completado'
        ? 'badge badge-success'
        : 'badge badge-info';

  return (
    <>
      {phase !== 'idle' ? (
        <div className="panel flex flex-wrap items-center gap-3 p-3">
          <span className={phaseTone}>
            {working ? <span className="mr-1 inline-block animate-pulse">•</span> : null}
            {PHASE_LABEL[phase]}
          </span>
          <p
            className={`min-w-0 flex-1 text-xs ${
              notice?.tone === 'error' ? 'text-rose-300' : 'text-slate-300'
            }`}
          >
            {notice?.text ?? ''}
          </p>
          {phase === 'importando' || (busy === 'importar' && progress > 0) ? (
            <div className="w-full">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-700">
                <div
                  className="h-full rounded-full bg-sky-400 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-1 text-right text-[0.65rem] text-slate-400">{progress}%</p>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Copia manual */}
        <section className="panel space-y-3 p-4">
          <h2 className="text-sm font-bold text-white">Copia manual</h2>
          <p className="text-xs text-slate-400">
            Crea ahora una copia completa. Se guarda en Supabase y se verifica su integridad antes de
            darla por buena.
          </p>
          <p className="text-xs text-slate-500">
            Última copia: <span className="text-slate-300">{formatDateTime(lastBackup?.created_at)}</span>
            {lastBackup ? <span className="text-slate-500"> ({timeAgo(lastBackup.created_at)})</span> : null}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm w-full"
            onClick={createNow}
            disabled={working}
          >
            {busy === 'crear' ? 'Creando copia…' : 'Crear copia de seguridad'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs w-full"
            onClick={() => void reload()}
            disabled={working}
          >
            {busy === 'listar' ? 'Actualizando…' : 'Actualizar lista'}
          </button>
        </section>

        {/* Copias automáticas */}
        <section className="panel space-y-3 p-4">
          <h2 className="text-sm font-bold text-white">Copias automáticas</h2>
          <form action={saveAutoBackupAction} className="space-y-3">
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input type="checkbox" name="auto_enabled" defaultChecked={settings.enabled} />
              Activar copias automáticas
            </label>
            <label className="field">
              <span>Frecuencia</span>
              <select name="frequency" defaultValue={settings.frequency}>
                <option value="diaria">Diaria (cada 24 horas)</option>
                <option value="semanal">Semanal (cada 7 días)</option>
              </select>
            </label>
            <button type="submit" className="btn btn-outline btn-sm w-full" disabled={working}>
              Guardar programación
            </button>
          </form>
          <p className="text-xs text-slate-500">
            Última automática: <span className="text-slate-300">{formatDateTime(settings.lastRunAt)}</span>
          </p>
        </section>

        {/* Importar */}
        <section className="panel space-y-3 p-4">
          <h2 className="text-sm font-bold text-white">Importar una copia</h2>
          <p className="text-xs text-slate-400">
            Sube un archivo JSON descargado antes. Se añade al historial como copia importada y luego
            puedes restaurarla.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="w-full text-xs text-slate-300"
            disabled={working}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) importFile(file);
            }}
          />
          <p className="text-[0.7rem] text-slate-500">
            Se sube directamente al servidor; verás el porcentaje de carga y el resultado sin salir de
            esta página.
          </p>
        </section>
      </div>

      <p className="text-xs text-slate-500">
        {backups.length} copias · {formatBytes(totalBytes)} en total · Las copias se guardan en Supabase
        junto con los comprobantes. Las sesiones y los intentos de acceso no se copian por seguridad.
      </p>

      <div className="panel overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Copia</th>
              <th>Fecha y hora</th>
              <th>Tamaño</th>
              <th>Tipo</th>
              <th>Estado</th>
              <th>Registros</th>
              <th className="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {backups.map((backup) => {
              const deleting = busy === `eliminar:${backup.id}`;
              const restoring = busy === `restaurar:${backup.id}`;
              return (
                <tr key={backup.id} className={deleting ? 'opacity-50' : undefined}>
                  <td>
                    <p className="text-sm font-semibold text-white">{backup.name}</p>
                    {backup.note ? <p className="text-[0.7rem] text-slate-500">{backup.note}</p> : null}
                  </td>
                  <td className="whitespace-nowrap text-[0.7rem] text-slate-400">
                    {formatDateTime(backup.created_at)}
                  </td>
                  <td className="whitespace-nowrap text-slate-300">{formatBytes(backup.size_bytes)}</td>
                  <td>
                    <span className="badge badge-info">{KIND_LABELS[backup.kind] ?? backup.kind}</span>
                  </td>
                  <td>
                    <span className={backupStatusTone(backup.status)}>
                      {STATUS_LABELS[backup.status] ?? backup.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-[0.7rem] text-slate-400">
                    {backup.rows_count} en {backup.tables_count} tablas
                  </td>
                  <td>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        onClick={() => void restore(backup)}
                        disabled={working}
                      >
                        {restoring ? 'Restaurando…' : 'Restaurar'}
                      </button>
                      <Link
                        href={`/admin/backups/${backup.id}/descargar`}
                        className="btn btn-ghost btn-xs"
                        prefetch={false}
                      >
                        Descargar
                      </Link>
                      <button
                        type="button"
                        className="btn btn-danger btn-xs"
                        onClick={() => void removeBackup(backup)}
                        disabled={working}
                      >
                        {deleting ? 'Eliminando…' : 'Eliminar'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {backups.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-sm text-slate-400">
                  Todavía no hay copias. Usa «Crear copia de seguridad» para guardar la primera.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500">
        Restaurar recupera los datos tal como estaban al crear la copia, sin duplicar registros: cada
        tabla se reemplaza por su contenido guardado. La copia previa queda en el historial para
        deshacer cualquier restauración.
      </p>
    </>
  );
}
