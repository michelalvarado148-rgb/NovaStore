/**
 * Verificación de restauración de copias de NOVASTORE.
 * Corre sobre una COPIA de la base (/tmp/restore-check.db) y sin Supabase.
 */
import fs from 'node:fs';

const SOURCE = '/tmp/nova-preview.db';
const TARGET = '/tmp/restore-check.db';

for (const suffix of ['', '-wal', '-shm']) {
  const src = `${SOURCE}${suffix}`;
  const dst = `${TARGET}${suffix}`;
  if (fs.existsSync(src)) fs.copyFileSync(src, dst);
  else if (suffix === '') throw new Error(`falta la base ${src}`);
  else if (fs.existsSync(dst)) fs.rmSync(dst);
}

process.env.DATABASE_PATH = TARGET;
process.env.NOVASTORE_DISABLE_SYNC = '1';

const b = await import('../src/lib/backups.ts');
const { getDb } = await import('../src/lib/db.ts');

const failures: string[] = [];
function ok(cond: boolean, label: string, extra?: unknown) {
  if (cond) console.log(`PASS ${label}`);
  else {
    failures.push(label);
    console.log(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra));
  }
}

const db = getDb();
const one = (sql: string, ...args: unknown[]) =>
  (db.prepare(sql).get(...(args as never[])) as { n: number }).n;
const value = (key: string) =>
  (db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined)
    ?.value;

/** Sólo configuraciones de la tienda: el historial de copias se conserva aparte. */
const counts = () => ({
  products: one('SELECT COUNT(*) AS n FROM products'),
  categories: one('SELECT COUNT(*) AS n FROM categories'),
  users: one('SELECT COUNT(*) AS n FROM users'),
  orders: one('SELECT COUNT(*) AS n FROM orders'),
  settings: one("SELECT COUNT(*) AS n FROM settings WHERE key NOT LIKE 'backup:%'"),
});
const backups = () => one('SELECT COUNT(*) AS n FROM backups');
const dupKeys = () =>
  (
    db
      .prepare('SELECT key, COUNT(*) AS n FROM settings GROUP BY key HAVING COUNT(*) > 1')
      .all() as { key: string }[]
  ).length;

await b.prepareBackups(db);

// Configuración de prueba que debe volver a su valor original al restaurar.
db.prepare(
  `INSERT INTO settings (key, value, updated_at) VALUES ('prueba:restauracion', 'original', ?)
   ON CONFLICT(key) DO UPDATE SET value = 'original'`,
).run(new Date().toISOString());

const before = counts();
ok(before.products > 0, 'la base de prueba tiene productos', before.products);
ok(dupKeys() === 0, 'settings sin claves duplicadas al iniciar');

/* 1. Copia manual */
const manual = await b.createBackup({ kind: 'manual', name: 'Prueba manual' });
ok(manual.ok === true, 'crear copia manual', manual);
const manualId = manual.ok ? manual.backup.id : 0;
ok(manual.ok && manual.backup.status === 'completa', 'la copia manual queda completa');
const backupsAfterManual = backups();

// Se cambia la configuración DESPUÉS de la copia: restaurar debe devolverla.
db.prepare("UPDATE settings SET value = 'cambiado' WHERE key = 'prueba:restauracion'").run();

/* 2. Restaurar la MISMA copia dos veces seguidas */
const r1 = await b.restoreBackup(manualId, null);
ok(r1.ok === true, 'primera restauración correcta', r1);
ok(r1.ok && r1.safety.length > 0, 'se crea la copia previa de seguridad');
ok(value('prueba:restauracion') === 'original', 'la configuración vuelve al valor de la copia', value('prueba:restauracion'));
ok(JSON.stringify(counts()) === JSON.stringify(before), 'los datos de la tienda quedan igual', { before, after: counts() });
ok(backups() === backupsAfterManual + 1, 'el historial sólo suma la copia de seguridad', { after: backups(), expected: backupsAfterManual + 1 });

const r2 = await b.restoreBackup(manualId, null);
ok(r2.ok === true, 'SEGUNDA restauración de la MISMA copia correcta (era el error UNIQUE)', r2);
ok(value('prueba:restauracion') === 'original', 'el valor sigue correcto tras restaurar otra vez');
ok(JSON.stringify(counts()) === JSON.stringify(before), 'datos estables tras restauración repetida', { before, after: counts() });
ok(backups() === backupsAfterManual + 2, 'el historial sólo suma la copia de seguridad', { after: backups() });
ok(dupKeys() === 0, 'ninguna clave de settings duplicada');

/* 3. Copia antigua con claves reservadas y una fila duplicada dentro del JSON */
const json = b.readBackupJson(manualId);
ok(json.ok === true, 'leer el JSON de la copia');
if (json.ok) {
  const snap = JSON.parse(json.json);
  const rows = (snap.tables.settings ??= []) as { key: string; value: string; updated_at: string }[];
  rows.push({ key: 'backup:auto:auto_enabled', value: '1', updated_at: '2026-01-01T00:00:00.000Z' });
  rows.push({ key: 'backup:row:99999', value: '{}', updated_at: '2026-01-01T00:00:00.000Z' });
  if (rows.length > 0) rows.push({ ...rows[0] });

  const imported = await b.importBackup(JSON.stringify(snap), null);
  ok(imported.ok === true, 'importar copia antigua con claves reservadas', imported);
  if (imported.ok) {
    const r3 = await b.restoreBackup(imported.backup.id, null);
    ok(r3.ok === true, 'restaurar copia antigua no falla por UNIQUE', r3);
    ok(dupKeys() === 0, 'sin duplicados tras restaurar copia antigua');
    ok(one("SELECT COUNT(*) AS n FROM settings WHERE key LIKE 'backup:auto:%'") <= 4, 'la configuración de copias automáticas no se duplica');
    ok(one("SELECT COUNT(*) AS n FROM settings WHERE key LIKE 'backup:row:%'") === backups(), 'una clave de historial por copia', { keys: one("SELECT COUNT(*) AS n FROM settings WHERE key LIKE 'backup:row:%'"), backups: backups() });
  }
}

/* 4. Copias automáticas */
b.saveBackupSettings({ enabled: true, frequency: 'diaria' }, db);
const auto = await b.maybeRunAutomaticBackup(db);
ok(auto.ran === true, 'se crea la copia automática', auto);

/* 5. Eliminar */
const totalBefore = backups();
const del = await b.deleteBackup(manualId);
ok(del.ok === true, 'eliminar copia', del);
ok(backups() === totalBefore - 1, 'el historial se reduce en una copia');

/* 6. Datos de la tienda intactos */
const after = counts();
ok(after.products === before.products, 'productos intactos', { before: before.products, after: after.products });
ok(after.users === before.users, 'usuarios intactos');
ok(after.categories === before.categories, 'categorías intactas');
ok(after.orders === before.orders, 'pedidos intactos');
ok(dupKeys() === 0, 'sin duplicados al final');

console.log(
  failures.length === 0
    ? '\nRESULT: ALL PASS'
    : `\nRESULT: ${failures.length} FAIL -> ${failures.join('; ')}`,
);
process.exit(failures.length === 0 ? 0 : 1);
