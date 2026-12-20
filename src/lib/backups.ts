/**
 * Copias de seguridad de NEXUS MARKET.
 *
 * Cada copia guarda el contenido completo de las tablas de la tienda en un JSON
 * (comprimido con gzip y codificado en base64). El historial se guarda en la
 * tabla local `backups` y se espeja en la tabla `settings` de Supabase con el
 * prefijo reservado `backup:`, que ya está replicada. Los
 * comprobantes de pago viajan dentro de la copia como datos binarios, así que no
 * hace falta un bucket externo para no perderlos.
 *
 * Garantías:
 *  - Toda copia se verifica al guardarse (se vuelve a leer y se compara su
 *    SHA-256) y queda con estado "completa" o "error".
 *  - Restaurar exige una copia previa del estado actual, creada automáticamente.
 *  - Restaurar vacía cada tabla y vuelve a insertar las filas con su id original:
 *    nunca se duplican registros.
 *  - Las sesiones y los intentos de acceso no se copian ni se restauran: son
 *    datos efímeros y devolver sesiones antiguas abriría un agujero de seguridad.
 */
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import type { Db } from './db';
import { ensureAdmin, getDb, nowIso } from './db';
import { persistenceReady, syncTablesNow, withSuppressedFlush } from './persistence';
import { sbDeleteIn, sbUpsert, supabaseConfigured } from './supabase-rest';

type Row = Record<string, unknown>;

export const BACKUP_FORMAT = 'novastore-backup';
export const BACKUP_VERSION = 1;

/** Prefijos reservados en `settings` para el historial de copias en Supabase. */
const MIRROR_PREFIX = 'backup:row:';
const AUTO_PREFIX = 'backup:auto:';

/**
 * Claves de `settings` que pertenecen al historial de copias y a su
 * configuración: se replican por separado y NUNCA se restauran desde una copia.
 */
const RESERVED_SETTING_PREFIXES = [MIRROR_PREFIX, AUTO_PREFIX] as const;

function isReservedSettingKey(key: unknown): boolean {
  const text = String(key ?? '');
  return RESERVED_SETTING_PREFIXES.some((prefix) => text.startsWith(prefix));
}

/** Tablas que se guardan en cada copia, en orden padre → hijo. */
export const BACKUP_TABLES = [
  'users',
  'categories',
  'products',
  'product_variants',
  'product_options',
  'offers',
  'carts',
  'cart_items',
  'orders',
  'order_items',
  'payment_proofs',
  'balance_movements',
  'payment_methods',
  'settings',
  'recharge_requests',
  'support_threads',
  'support_messages',
] as const;

/** Columnas binarias: se codifican en base64 dentro del JSON. */
const BLOB_COLUMNS: Record<string, string[]> = {
  payment_proofs: ['data'],
  recharge_requests: ['data'],
};

import type {
  BackupKind,
  BackupSettings,
  BackupStatus,
  BackupSummary,
} from './backup-types';

export type { BackupKind, BackupSettings, BackupStatus, BackupSummary } from './backup-types';
export { KIND_LABELS, STATUS_LABELS } from './backup-types';

export type BackupSnapshot = {
  format: string;
  version: number;
  store: string;
  created_at: string;
  counts: Record<string, number>;
  tables: Record<string, Row[]>;
};

const SUMMARY_COLUMNS =
  'id, name, kind, status, size_bytes, rows_count, tables_count, checksum, origin, note, created_by, created_at';

/* ------------------------------------------------------------------ */
/* Serialización                                                      */
/* ------------------------------------------------------------------ */

function encodeValue(value: unknown): unknown {
  if (Buffer.isBuffer(value)) return { $blob: value.toString('base64') };
  if (value instanceof Uint8Array) return { $blob: Buffer.from(value).toString('base64') };
  if (typeof value === 'bigint') return Number(value);
  return value;
}

function decodeValue(value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value) && '$blob' in (value as Row)) {
    return Buffer.from(String((value as Row).$blob ?? ''), 'base64');
  }
  return value;
}

function localColumns(db: Db, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((row) => row.name);
}

/** Lee todas las tablas de la tienda y devuelve la instantánea. */
export function buildSnapshot(db: Db): BackupSnapshot {
  const tables: Record<string, Row[]> = {};
  const counts: Record<string, number> = {};

  for (const name of BACKUP_TABLES) {
    // Una base antigua sin alguna tabla no debe romper la copia: se registra vacía.
    const exists = db
      .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(name);
    if (!exists) {
      tables[name] = [];
      counts[name] = 0;
      continue;
    }
    // Las copias guardadas viven en `settings` con prefijo reservado: nunca se
    // incluyen dentro de otra copia ni se pierden al restaurar.
    const query =
      name === 'settings'
        ? `SELECT * FROM settings WHERE key NOT LIKE '${MIRROR_PREFIX}%' AND key NOT LIKE '${AUTO_PREFIX}%'`
        : `SELECT * FROM ${name}`;
    const rows = db.prepare(query).all() as Row[];
    const blobs = BLOB_COLUMNS[name] ?? [];
    tables[name] = rows.map((row) => {
      const encoded: Row = {};
      for (const [key, value] of Object.entries(row)) {
        encoded[key] = blobs.includes(key) ? encodeValue(value) : value;
      }
      return encoded;
    });
    counts[name] = rows.length;
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    store: 'NOVASTORE',
    created_at: nowIso(),
    counts,
    tables,
  };
}

function serialize(snapshot: BackupSnapshot) {
  const json = JSON.stringify(snapshot);
  const checksum = crypto.createHash('sha256').update(json).digest('hex');
  const compressed = zlib.gzipSync(Buffer.from(json, 'utf8'), { level: 9 }).toString('base64');
  return { json, checksum, compressed, size: Buffer.byteLength(json, 'utf8') };
}

function decompress(payload: string): string {
  return zlib.gunzipSync(Buffer.from(payload, 'base64')).toString('utf8');
}

function checksumOf(json: string): string {
  return crypto.createHash('sha256').update(json).digest('hex');
}

function defaultName(kind: BackupKind, date: Date): string {
  const stamp = date
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ')
    .replace(/-/g, '/');
  if (kind === 'automatica') return `Copia automática ${stamp}`;
  if (kind === 'importada') return `Copia importada ${stamp}`;
  return `Copia manual ${stamp}`;
}

/* ------------------------------------------------------------------ */
/* Espejo en Supabase (tabla settings)                                */
/* ------------------------------------------------------------------ */

function upsertSetting(db: Db, key: string, value: string): void {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, value, nowIso());
}

/** Escribe en `settings` sin disparar el empuje de toda la tabla. */
function writeSettingQuiet(db: Db, key: string, value: string): void {
  withSuppressedFlush(() => upsertSetting(db, key, value));
}

function removeSettingQuiet(db: Db, key: string): void {
  withSuppressedFlush(() => {
    db.prepare('DELETE FROM settings WHERE key = ?').run(key);
  });
}

const MIRROR_TIMEOUT_MS = 6000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      const timer = setTimeout(() => reject(new Error(`tiempo de espera agotado (${ms} ms)`)), ms);
      if (typeof timer.unref === 'function') timer.unref();
    }),
  ]);
}

/**
 * Copia UNA fila del historial a la tabla `settings`, que sí está replicada en
 * Supabase. Antes se reescribía el historial completo en cada operación y eso
 * reenviaba toda la tienda; ahora sólo la copia que cambió.
 */
function mirrorRowLocal(db: Db, id: number): string | null {
  const row = db.prepare('SELECT * FROM backups WHERE id = ?').get(id) as Row | undefined;
  if (!row) return null;
  const key = `${MIRROR_PREFIX}${id}`;
  writeSettingQuiet(db, key, JSON.stringify(row));
  return key;
}

/** Espeja la configuración de copias automáticas y devuelve sus claves. */
function mirrorAutoLocal(db: Db): string[] {
  const rows = db.prepare('SELECT key, value FROM backup_settings').all() as {
    key: string;
    value: string;
  }[];
  const keys: string[] = [];
  for (const row of rows) {
    const key = `${AUTO_PREFIX}${row.key}`;
    writeSettingQuiet(db, key, row.value);
    keys.push(key);
  }
  return keys;
}

/** Replica en Supabase sólo las claves indicadas. */
async function pushMirrorKeys(db: Db, keys: string[]): Promise<boolean> {
  if (!supabaseConfigured() || keys.length === 0) return false;
  const rows: Row[] = [];
  for (const key of keys) {
    const row = db.prepare('SELECT key, value, updated_at FROM settings WHERE key = ?').get(key) as
      | Row
      | undefined;
    if (row) rows.push(row);
  }
  if (rows.length === 0) return false;
  await withTimeout(sbUpsert('settings', rows, 'key'), MIRROR_TIMEOUT_MS);
  return true;
}

async function deleteMirrorKeys(keys: string[]): Promise<boolean> {
  if (!supabaseConfigured() || keys.length === 0) return false;
  await withTimeout(sbDeleteIn('settings', 'key', keys), MIRROR_TIMEOUT_MS);
  return true;
}

/** Réplica en segundo plano: nunca bloquea la respuesta al administrador. */
function pushMirrorInBackground(db: Db, keys: (string | null)[]): void {
  const pending = keys.filter((key): key is string => Boolean(key));
  if (pending.length === 0) return;
  void pushMirrorKeys(db, pending).catch((error) => {
    console.warn(
      '[novastore] el historial de copias se replicará en el próximo intento:',
      error instanceof Error ? error.message : String(error),
    );
  });
}

function removeMirrorInBackground(keys: string[]): void {
  if (keys.length === 0) return;
  void deleteMirrorKeys(keys).catch((error) => {
    console.warn(
      '[novastore] no se pudo borrar la copia en Supabase (se reintentará):',
      error instanceof Error ? error.message : String(error),
    );
  });
}

/** Reconstruye el historial local desde Supabase (contenedor nuevo). */
function hydrateFromSettings(db: Db): void {
  const local = db.prepare('SELECT COUNT(*) AS total FROM backups').get() as { total: number };
  if (local.total > 0) return;

  const rows = db
    .prepare(`SELECT key, value FROM settings WHERE key LIKE '${MIRROR_PREFIX}%'`)
    .all() as { key: string; value: string }[];

  const insert = db.prepare(
    `INSERT OR REPLACE INTO backups
      (id, name, kind, status, size_bytes, rows_count, tables_count, checksum, origin, note, payload, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  for (const row of rows) {
    try {
      const data = JSON.parse(row.value) as Row;
      insert.run(
        Number(data.id),
        String(data.name),
        String(data.kind ?? 'manual'),
        String(data.status ?? 'completa'),
        Number(data.size_bytes ?? 0),
        Number(data.rows_count ?? 0),
        Number(data.tables_count ?? 0),
        String(data.checksum ?? ''),
        (data.origin ?? null) as string | null,
        (data.note ?? null) as string | null,
        String(data.payload ?? ''),
        (data.created_by ?? null) as number | null,
        String(data.created_at ?? nowIso()),
      );
    } catch {
      // Una fila ilegible no debe impedir recuperar el resto del historial.
    }
  }

  const auto = db
    .prepare(`SELECT key, value FROM settings WHERE key LIKE '${AUTO_PREFIX}%'`)
    .all() as { key: string; value: string }[];
  for (const row of auto) {
    setBackupSetting(db, row.key.slice(AUTO_PREFIX.length), row.value);
  }
}

let prepared = false;
let hydrateRetries = 0;

/**
 * Deja el historial listo sin esperar a Supabase.
 *
 * La hidratación es local (instantánea). Si el contenedor es nuevo y el
 * historial todavía está vacío, se reintenta en segundo plano cuando termina
 * la restauración desde Supabase, en lugar de bloquear la página.
 */
export async function prepareBackups(db: Db = getDb()): Promise<void> {
  if (!prepared) {
    try {
      hydrateFromSettings(db);
    } catch (error) {
      console.warn(
        '[novastore] no se pudo recuperar el historial de copias:',
        error instanceof Error ? error.message : String(error),
      );
    }
    prepared = true;
  }

  if (countBackups(db) === 0 && hydrateRetries < 5) {
    hydrateRetries += 1;
    void persistenceReady()
      .then(() => {
        try {
          hydrateFromSettings(db);
        } catch {
          // Todavía no hay historial remoto.
        }
      })
      .catch(() => undefined);
  }
}

/**
 * Espeja la configuración de copias automáticas.
 * Se conserva por compatibilidad: ya no reenvía la tabla `settings` completa.
 */
export async function flushBackups(db: Db = getDb()): Promise<void> {
  try {
    pushMirrorInBackground(db, mirrorAutoLocal(db));
  } catch (error) {
    console.warn(
      '[novastore] no se pudo espejar el historial de copias:',
      error instanceof Error ? error.message : String(error),
    );
  }
}

/* ------------------------------------------------------------------ */
/* Crear                                                              */
/* ------------------------------------------------------------------ */

export type CreateBackupOptions = {
  kind?: BackupKind;
  name?: string;
  note?: string | null;
  origin?: string | null;
  createdBy?: number | null;
};

export async function createBackup(
  options: CreateBackupOptions = {},
): Promise<{ ok: true; backup: BackupSummary } | { ok: false; error: string }> {
  const db = getDb();
  await prepareBackups(db);
  const kind: BackupKind = options.kind ?? 'manual';

  let snapshot: BackupSnapshot;
  try {
    snapshot = buildSnapshot(db);
  } catch (error) {
    return {
      ok: false,
      error: `No se pudo leer la base de datos: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  const { checksum, compressed, size } = serialize(snapshot);
  const rowsCount = Object.values(snapshot.counts).reduce((total, value) => total + value, 0);
  const tablesCount = Object.values(snapshot.counts).filter((value) => value > 0).length;
  const createdAt = nowIso();
  const name = (options.name?.trim() || defaultName(kind, new Date())).slice(0, 120);

  const info = db
    .prepare(
      `INSERT INTO backups
        (name, kind, status, size_bytes, rows_count, tables_count, checksum, origin, note, payload, created_by, created_at)
       VALUES (?, ?, 'incompleta', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      name,
      kind,
      size,
      rowsCount,
      tablesCount,
      checksum,
      options.origin ?? 'panel',
      options.note ?? null,
      compressed,
      options.createdBy ?? null,
      createdAt,
    );

  const id = Number(info.lastInsertRowid);

  // Verificación real: se relee lo guardado, se descomprime y se compara el hash.
  const stored = db.prepare('SELECT payload, checksum FROM backups WHERE id = ?').get(id) as
    | { payload: string; checksum: string }
    | undefined;

  let verified = false;
  if (stored) {
    try {
      verified = checksumOf(decompress(stored.payload)) === stored.checksum;
    } catch {
      verified = false;
    }
  }

  db.prepare('UPDATE backups SET status = ? WHERE id = ?').run(verified ? 'completa' : 'error', id);

  if (!verified) {
    return { ok: false, error: 'La copia se guardó incompleta: no pasó la verificación de integridad.' };
  }

  setBackupSetting(db, 'last_backup_at', createdAt);

  // Sólo se espeja esta copia y su configuración; antes se reenviaba todo.
  pushMirrorInBackground(db, [mirrorRowLocal(db, id), ...mirrorAutoLocal(db)]);

  const backup = getBackup(db, id);
  if (!backup) return { ok: false, error: 'La copia no se pudo leer después de guardarla.' };
  return { ok: true, backup };
}

/* ------------------------------------------------------------------ */
/* Consultar                                                          */
/* ------------------------------------------------------------------ */

export function getBackup(db: Db, id: number): BackupSummary | null {
  const row = db
    .prepare(`SELECT ${SUMMARY_COLUMNS} FROM backups WHERE id = ?`)
    .get(id) as BackupSummary | undefined;
  return row ?? null;
}

export function listBackups(db: Db = getDb(), limit = 200): BackupSummary[] {
  return db
    .prepare(`SELECT ${SUMMARY_COLUMNS} FROM backups ORDER BY created_at DESC, id DESC LIMIT ?`)
    .all(limit) as BackupSummary[];
}

export function countBackups(db: Db = getDb()): number {
  const row = db.prepare('SELECT COUNT(*) AS total FROM backups').get() as { total: number };
  return row.total;
}

/** Devuelve el JSON descargable de una copia (ya verificado). */
export function readBackupJson(
  id: number,
): { ok: true; json: string; fileName: string } | { ok: false; error: string } {
  const db = getDb();
  const row = db.prepare('SELECT * FROM backups WHERE id = ?').get(id) as
    | (BackupSummary & { payload: string })
    | undefined;
  if (!row) return { ok: false, error: 'La copia no existe.' };

  let json: string;
  try {
    json = decompress(row.payload);
  } catch {
    return { ok: false, error: 'El archivo de la copia está dañado.' };
  }
  if (checksumOf(json) !== row.checksum) {
    return { ok: false, error: 'La copia no pasó la verificación de integridad.' };
  }

  const stamp = row.created_at.replace(/[:.]/g, '-');
  return { ok: true, json, fileName: `novastore-copia-${stamp}.json` };
}

/* ------------------------------------------------------------------ */
/* Restaurar                                                          */
/* ------------------------------------------------------------------ */

export type RestoreResult =
  | { ok: true; rows: number; tables: number; safety: string }
  | { ok: false; error: string };

export async function restoreBackup(id: number, adminId: number | null): Promise<RestoreResult> {
  const db = getDb();
  await prepareBackups(db);
  const row = db.prepare('SELECT * FROM backups WHERE id = ?').get(id) as
    | (BackupSummary & { payload: string })
    | undefined;
  if (!row) return { ok: false, error: 'La copia seleccionada no existe.' };

  let json: string;
  try {
    json = decompress(row.payload);
  } catch {
    return { ok: false, error: 'El archivo de la copia está dañado y no se puede restaurar.' };
  }
  if (checksumOf(json) !== row.checksum) {
    return { ok: false, error: 'La copia no pasó la verificación de integridad; no se cambió nada.' };
  }

  let snapshot: BackupSnapshot;
  try {
    snapshot = JSON.parse(json) as BackupSnapshot;
  } catch {
    return { ok: false, error: 'El contenido de la copia no es un JSON válido.' };
  }
  if (snapshot.format !== BACKUP_FORMAT || !snapshot.tables) {
    return { ok: false, error: 'El contenido no tiene el formato de copia de NEXUS MARKET.' };
  }

  // 1. Copia de seguridad del estado actual, obligatoria antes de restaurar.
  const safety = await createBackup({
    kind: 'automatica',
    name: `Antes de restaurar «${row.name}»`.slice(0, 120),
    note: 'Copia automática del estado actual creada antes de restaurar.',
    origin: 'pre-restauracion',
    createdBy: adminId,
  });
  if (!safety.ok) {
    return {
      ok: false,
      error: `No se restauró nada: no se pudo crear la copia previa del estado actual (${safety.error}).`,
    };
  }

  // 2. Reemplazo completo: se vacía cada tabla y se insertan las filas originales.
  let restored = 0;
  try {
    const apply = db.transaction(() => {
      // Hijos primero, por claridad; con las claves foráneas apagadas el orden
      // ya no puede abortar la restauración a mitad.
      for (const name of [...BACKUP_TABLES].reverse()) {
        // Compatibilidad con copias anteriores a una tabla (p. ej. product_options):
        // si la copia no trae esa tabla, no se vacía para no perder datos existentes.
        if (!Object.prototype.hasOwnProperty.call(snapshot.tables, name)) continue;
        // En `settings` se conservan el historial de copias y su configuración.
        if (name === 'settings') {
          db.prepare(
            `DELETE FROM settings WHERE key NOT LIKE '${MIRROR_PREFIX}%' AND key NOT LIKE '${AUTO_PREFIX}%'`,
          ).run();
          continue;
        }
        db.prepare(`DELETE FROM ${name}`).run();
      }
      for (const name of BACKUP_TABLES) {
        if (!Object.prototype.hasOwnProperty.call(snapshot.tables, name)) continue;
        const rows = snapshot.tables[name] ?? [];
        if (rows.length === 0) continue;
        const columns = localColumns(db, name);
        const blobs = BLOB_COLUMNS[name] ?? [];
        const isSettings = name === 'settings';
        for (const raw of rows) {
          const values: Row = {};
          for (const [key, value] of Object.entries(raw)) {
            if (!columns.includes(key)) continue;
            values[key] = blobs.includes(key) ? decodeValue(value) : value;
          }
          // El historial de copias y su configuración viven en `settings` con
          // prefijo reservado: la copia nunca los pisa ni los duplica.
          if (isSettings && isReservedSettingKey(values.key)) continue;
          if (isSettings && values.updated_at === undefined) values.updated_at = nowIso();
          const keys = Object.keys(values);
          if (keys.length === 0) continue;
          const placeholders = keys.map(() => '?').join(', ');
          // UPSERT en lugar de INSERT: si la fila ya existe se actualiza con el
          // valor de la copia y si no existe se crea. Restaurar dos veces la
          // misma copia ya no puede fallar por claves repetidas
          // (settings.key, correos, slugs, números de pedido, códigos…).
          let statement: string;
          if (isSettings) {
            const updatable = keys.filter((column) => column !== 'key');
            if (updatable.length === 0) continue;
            statement =
              `INSERT INTO settings (${keys.join(', ')}) VALUES (${placeholders}) ` +
              `ON CONFLICT(key) DO UPDATE SET ${updatable
                .map((column) => `${column} = excluded.${column}`)
                .join(', ')}`;
          } else {
            statement = `INSERT OR REPLACE INTO ${name} (${keys.join(', ')}) VALUES (${placeholders})`;
          }
          db.prepare(statement).run(...keys.map((key) => values[key] as never));
          restored += 1;
        }
      }
      // Mantener coherente el indicador de producto con opciones: si el producto
      // tiene opciones alternativas restauradas queda marcado, y si no, como normal.
      db.prepare(
        `UPDATE products SET has_options = CASE
           WHEN EXISTS (SELECT 1 FROM product_options WHERE product_options.product_id = products.id) THEN 1
           ELSE 0
         END`,
      ).run();
    });

    // Las claves foráneas se desactivan ANTES de abrir la transacción: dentro de
    // una transacción el PRAGMA no tiene efecto. Así ninguna fila huérfana de la
    // copia rompe la restauración, y al vaciar `users` no se borran en cascada
    // las sesiones ni los dispositivos de notificación del administrador.
    db.pragma('foreign_keys = OFF');
    try {
      withSuppressedFlush(() => apply());
    } finally {
      db.pragma('foreign_keys = ON');
    }

    const violations = db.pragma('foreign_key_check') as unknown[];
    if (Array.isArray(violations) && violations.length > 0) {
      console.warn(
        `[novastore] la restauración dejó ${violations.length} referencia(s) sin destino.`,
      );
    }
  } catch (error) {
    return {
      ok: false,
      error: `La restauración falló y se revirtió (no se borró nada): ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }

  // 3. Nunca dejar la tienda sin administrador (la copia puede ser anterior a él).
  try {
    ensureAdmin(db);
  } catch (error) {
    console.warn(
      '[novastore] no se pudo verificar el administrador después de restaurar:',
      error instanceof Error ? error.message : String(error),
    );
  }

  // 4. Replicar el estado restaurado en Supabase sin bloquear la respuesta.
  try {
    mirrorAutoLocal(db);
  } catch {
    // Se reespejará en la próxima operación.
  }
  void syncTablesNow(db, [...BACKUP_TABLES, 'settings']).catch((error) => {
    console.warn(
      `[novastore] restauración local aplicada; se reintentará la réplica en Supabase: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  });

  const tables = Object.values(snapshot.counts ?? {}).filter((value) => value > 0).length;
  return { ok: true, rows: restored, tables, safety: safety.backup.name };
}

/* ------------------------------------------------------------------ */
/* Importar y eliminar                                                */
/* ------------------------------------------------------------------ */

export type ImportResult =
  | { ok: true; backup: BackupSummary }
  | { ok: false; error: string };

export async function importBackup(text: string, adminId: number | null): Promise<ImportResult> {
  const db = getDb();
  await prepareBackups(db);
  const trimmed = text.trim();
  if (trimmed.length === 0) return { ok: false, error: 'El archivo está vacío.' };

  let snapshot: BackupSnapshot;
  try {
    snapshot = JSON.parse(trimmed) as BackupSnapshot;
  } catch {
    return { ok: false, error: 'El archivo no es un JSON válido.' };
  }
  if (!snapshot || snapshot.format !== BACKUP_FORMAT || !snapshot.tables) {
    return { ok: false, error: 'El archivo no es una copia de seguridad de NEXUS MARKET.' };
  }

  const counts: Record<string, number> = {};
  for (const name of BACKUP_TABLES) {
    counts[name] = Array.isArray(snapshot.tables[name]) ? snapshot.tables[name].length : 0;
  }
  const normalized: BackupSnapshot = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    store: snapshot.store ?? 'NOVASTORE',
    created_at: snapshot.created_at ?? nowIso(),
    counts,
    tables: snapshot.tables,
  };

  const { checksum, compressed, size } = serialize(normalized);
  const rowsCount = Object.values(counts).reduce((total, value) => total + value, 0);
  const tablesCount = Object.values(counts).filter((value) => value > 0).length;
  const createdAt = nowIso();
  const originDate = String(normalized.created_at).slice(0, 16).replace('T', ' ');
  const name = `Copia importada ${originDate}`.slice(0, 120);

  const info = db
    .prepare(
      `INSERT INTO backups
        (name, kind, status, size_bytes, rows_count, tables_count, checksum, origin, note, payload, created_by, created_at)
       VALUES (?, 'importada', 'incompleta', ?, ?, ?, ?, 'archivo', ?, ?, ?, ?)`,
    )
    .run(
      name,
      size,
      rowsCount,
      tablesCount,
      checksum,
      `Importada desde un archivo JSON con ${rowsCount} registros.`,
      compressed,
      adminId,
      createdAt,
    );

  const id = Number(info.lastInsertRowid);
  const stored = db.prepare('SELECT payload, checksum FROM backups WHERE id = ?').get(id) as
    | { payload: string; checksum: string }
    | undefined;
  const verified = stored ? checksumOf(decompress(stored.payload)) === stored.checksum : false;
  db.prepare('UPDATE backups SET status = ? WHERE id = ?').run(verified ? 'completa' : 'error', id);
  if (!verified) return { ok: false, error: 'La copia importada no pasó la verificación.' };

  pushMirrorInBackground(db, [mirrorRowLocal(db, id), ...mirrorAutoLocal(db)]);

  const backup = getBackup(db, id);
  if (!backup) return { ok: false, error: 'La copia importada no se pudo leer.' };
  return { ok: true, backup };
}

export async function deleteBackup(id: number): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  await prepareBackups(db);
  const row = getBackup(db, id);
  if (!row) return { ok: false, error: 'La copia no existe.' };

  // Se borra la fila junto con su archivo comprimido y su espejo en Supabase.
  db.prepare('DELETE FROM backups WHERE id = ?').run(id);
  const key = `${MIRROR_PREFIX}${id}`;
  removeSettingQuiet(db, key);
  removeMirrorInBackground([key]);

  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Copias automáticas                                                 */
/* ------------------------------------------------------------------ */

const SETTINGS_KEYS = {
  enabled: 'auto_enabled',
  frequency: 'auto_frequency',
  lastRun: 'last_auto_run_at',
  lastBackup: 'last_backup_at',
} as const;

function readSettings(db: Db): Map<string, string> {
  const rows = db.prepare('SELECT key, value FROM backup_settings').all() as {
    key: string;
    value: string;
  }[];
  return new Map(rows.map((row) => [row.key, row.value]));
}

function setBackupSetting(db: Db, key: string, value: string): void {
  db.prepare(
    `INSERT INTO backup_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, value, nowIso());
}

export function getBackupSettings(db: Db = getDb()): BackupSettings {
  const values = readSettings(db);
  const frequency = values.get(SETTINGS_KEYS.frequency) === 'semanal' ? 'semanal' : 'diaria';
  return {
    enabled: values.get(SETTINGS_KEYS.enabled) === '1',
    frequency,
    lastRunAt: values.get(SETTINGS_KEYS.lastRun) ?? null,
    lastBackupAt: values.get(SETTINGS_KEYS.lastBackup) ?? null,
  };
}

export function saveBackupSettings(
  input: { enabled: boolean; frequency: 'diaria' | 'semanal' },
  db: Db = getDb(),
): void {
  setBackupSetting(db, SETTINGS_KEYS.enabled, input.enabled ? '1' : '0');
  setBackupSetting(db, SETTINGS_KEYS.frequency, input.frequency === 'semanal' ? 'semanal' : 'diaria');
}

let autoRunning = false;

/**
 * Crea una copia automática si ya venció el intervalo configurado.
 * Se llama al entrar al panel y desde un temporizador del servidor.
 */
export async function maybeRunAutomaticBackup(
  db: Db = getDb(),
): Promise<{ ran: boolean; reason?: string; backup?: BackupSummary }> {
  if (autoRunning) return { ran: false, reason: 'Ya hay una copia automática en curso.' };

  const settings = getBackupSettings(db);
  if (!settings.enabled) return { ran: false, reason: 'Las copias automáticas están desactivadas.' };

  const intervalMs =
    settings.frequency === 'semanal' ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const last = settings.lastRunAt ? Date.parse(settings.lastRunAt) : NaN;
  const now = Date.now();
  if (Number.isFinite(last) && now - last < intervalMs) {
    return { ran: false, reason: 'Todavía no corresponde la siguiente copia automática.' };
  }

  autoRunning = true;
  try {
    const result = await createBackup({
      kind: 'automatica',
      name: defaultName('automatica', new Date()),
      note: `Respaldo automático ${settings.frequency}.`,
      origin: 'automatica',
    });
    if (!result.ok) return { ran: false, reason: result.error };

    setBackupSetting(db, SETTINGS_KEYS.lastRun, nowIso());
    await flushBackups(db);
    return { ran: true, backup: result.backup };
  } finally {
    autoRunning = false;
  }
}
