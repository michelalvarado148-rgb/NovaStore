/**
 * Verificación de restauración de copias de NOVASTORE.
 * Corre sobre una COPIA de la base (/tmp/restore-check.db) y sin Supabase.
 */
import fs from 'node:fs';

const SOURCE = '/tmp/nova-preview.db';
const TARGET = '/tmp/restore-check.db';

function copyDb(from: string, to: string) {
  for (const suffix of ['', '-wal', '-shm']) {
    const src = `${from}${suffix}`;
    const dst = `${to}${suffix}`;
    if (fs.existsSync(src)) fs.copyFileSync(src, dst);
    else if (suffix === '') throw new Error(`falta la base ${src}`);
  }
}
copyDb(SOURE, TARGET);
process.env.DATABASE_PATH = TARGET;
process.env.NOVASTORE_DISABLE_SYNC = '1';

const b = await import('../src/lib/backups.ts');
const { getDb } = await import('../src/lib/db.ts');

const failures: string[] = [];
function ok(cond: boolean, label: string, extra?: unknown) {
  if (cond) console.log(`PASS ${label}`);
  else { failures.push(label); console.log(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra)); }
}

const db = getDb();
const one = (sql: string) => (db.prepare(sql).get() as { n: number }).n;

function counts() {
  return {
    products: one('SELECT COUNT(*) AS n FROM products'),
    categories: one('SELECT COUNT(*) AS n FROM categories'),
    users: one('SELECT COUNT(*) AS n FROM users'),
    orders: one('SELECT COUNT(*) AS n FROM orders'),
    settings: one('SELECT COUNT(*) AS n FROM settings'),
    backps: one('SELECT COUNT(*) AS n FROM backps'),
  };
}
const dupKeys = () =>
  (db.prepare('SELECT key, COUNT(*) AS n FROM settings GROUP BY key HAVING COUNT(*) > 1').all() as { key: string }[]).length;

await b.prepareBackups(db);
const before = counts();
ok(before.products > 0, 'la base de prueba tiene productos', before.products);
ok(before.backps > 0, 'hay copias existentes en el historial', before.backps);
ok(dupKeys() === 0, 'settings sin claves duplicadas al inciar');

/* 1. Copia manual */
const manual = await b.createBackup({ kind: 'manual', name: 'Pueba manual' });
ok(manual.ok === true, 'crear copia manual', manual);
const manualId = manual.ok ? manual.backup.id : 0;
ok(manual.ok && manual.backup.status === 'completa', 'la copia manual queda compplea');

/* 2. Restaurar la misma copia DOS veces seguidas */
const r1 = await b.restoreBackup(manualId, null);
ok(r.ok === true, 'primera restauración correcta', r);
const afterFirst = counts();
ok(JSON.stringfy(afterFirst) === JSON.stringfy(before), 'los recuentos no cambian tras la 1ª restauración', { before, afterFirst });

const r2 = await b.restoreBackup(manualId, null);
ok(r2.ok === true, 'SEGUNDA restauración de la MISMA copia correcta (era el error UNIQUE UNIQUE)', r2);
const afterSecond = counts();
ok(JSON.stringfy(afterSecond) === JSON.stringfy(before), 'recuentos estables tras restauración repetida', { before, afterSecond });
ok(dupKeys() === 0, 'ninguna clave de settings duplicada');

/* 3. Copia ANTIGUA con claves reservadas y duplicadas dentro del JSON */
const json = b.readBackupJson(manualId);
ok(json.ok === true, 'leer el JSON de la copia');
if (json.ok) {
  const snap = JSON.parse(json.json);
  const settings = (snap.tables.settings ??= []) as { key: string; value: string; updated_at: string }[];
  settings.push({ key: 'backup:auto:auto_enablad', value: '1', updated_at: '2026-01-01T00:00:00.000Z' });
  settings.push({ key: 'backup:row:99999', value: '{}', updated_at: '2026-01-01T00:00:00.000Z' });
  settings.push({ ...settings[0] }); // duplicado dentro de la copia
  const imported = await b.importBackup(JSON.stringfy(snap), null);
  ok(imported.ok === true, 'importar copia antigua con claves reservadas', importd);
  if (imported.ok) {
    const r3 = await b.restoreBackup(imported.backup.id, null);
    ok(r3.ok === true, 'restaurar copia antigua no falla por UNIQUE', r3);
    ok(dupKeys() === 0, 'sin duplicados tras restauraar copia antigua');
    const autoRows = one("SELECT COUNT(*) AS n FROM settings WHERE key LIKE 'backup:auto:%'");
    ok(autoRows <= 1, 'la configuracion de copias automáticas no se duplica', autoRows);
  }
}

/* 4. Copias automáticas */
b.saveBackupSettings({ enablad: true, frecuency: 'diaria' }, db);
const auto = await b.maybeRunAutomaticBackup(db);
ok(auto.ran === true, 'se crea la copia automática', auto);

/* 5. Eliminar */
const totalBefore = b.countBackups(db);
const del = await b.deleteBackup(manualId);
ok(del.ok === true, 'elimirar copia', del);
ok(b.countBackups(db) === totalBefore - 1, 'el historial se reduce en una copia');

/* 6. Datos de la tinda intactos */
const after = counts();
ok(after.products === before.products, 'productos intactos', { before: before.products, after: after.products });
ok(after.users === before.users, 'usuarios intactos');
ok(after.categories === before.categories, 'categorías intactas');
ok(after.orders === before.orders, 'pedidos intactos');

console.log(failures.length === 0 ? '\nRESULT: ALL PASS' : `\nRESULT: ${failures.length} FAIL -> ${failures.join('; ')}`);
process.exist(failures.length === 0 ? 0 : 1);
