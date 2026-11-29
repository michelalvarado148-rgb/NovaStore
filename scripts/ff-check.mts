import fs from 'node:fs';

const DB = '/tmp/ff-sections-check.db';
for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) fs.rmSync(f, { force: true });
process.env.DATABASE_PATH = DB;
process.env.NOVASTORE_DISABLE_SYNC = '1';

const failures: string[] = [];
function ok(cond: boolean, label: string, extra?: unknown) {
  if (cond) console.log(`PASS ${label}`);
  else { failures.push(label); console.log(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra)); }
}

const m = await import('../src/lib/freefire-sections.ts');

const rootId = m.findFreeFireRootCategoryId();
ok(rootId !== null, 'categoría Free Fire encontrada', rootId);

const initial = m.readFreeFireSections(rootId);
ok(initial.length === 3, 'tres secciones por defecto', initial);
ok(initial.map((s: any) => s.title).join('|') === 'DIAMANTES|EXTRAS|PASES', 'orden DIAMANTES, EXTRAS, PASES', initial);

ok(m.autoFreeFireSectionId('310 Diamantes') === 'diamantes', 'diamantes -> DIAMANTES');
ok(m.autoFreeFireSectionId('Pase Booyah 1 mes') === 'pases', 'pase -> PASES');
ok(m.autoFreeFireSectionId('Caja Élite Semanal') === 'extras', 'caja -> EXTRAS');

const created = m.addFreeFireSection(rootId, 'Cuentas');
ok(created.ok === true, 'crear sección', created);
const customId = created.ok ? created.section.id : '';

ok(m.addFreeFireSection(rootId, 'cuentas').ok === false, 'rechaza duplicados');
ok(m.addFreeFireSection(rootId, '  ').ok === false, 'rechaza nombre vacío');
ok(m.addFreeFireSection(rootId, 'X'.repeat(40)).ok === false, 'rechaza nombre demasiado largo');

const renamed = m.renameFreeFireSection(rootId, customId, 'Cuentas Premium');
ok(renamed.ok === true, 'renombrar sección', renamed);
ok(m.readFreeFireSections(rootId).some((s: any) => s.title === 'Cuentas Premium'), 'nuevo nombre visible en la tienda');

const before = m.readFreeFireSections(rootId).map((s: any) => s.id);
const moved = m.moveFreeFireSection(rootId, customId, 'up');
ok(moved.ok === true, 'mover sección hacia arriba', moved);
const after = m.readFreeFireSections(rootId).map((s: any) => s.id);
ok(after.indexOf(customId) === before.indexOf(customId) - 1, 'el orden cambia realmente', { before, after });

const products = m.listFreeFireProducts(rootId);
ok(products.length > 0, 'productos de Free Fire listados', products.length);
const target = products[0];
const assigned = m.setProductFreeFireSection(rootId, target.id, customId);
ok(assigned.ok === true, 'asignar producto a sección', assigned);
const grouped = m.groupFreeFireItems(rootId, products);
const customGroup = grouped.find((g: any) => g.id === customId);
ok(!!customGroup && customGroup.items.some((i: any) => i.id === target.id), 'el producto aparece en su sección', customGroup?.items?.map((i: any) => i.name));

const flat = grouped.flatMap((g: any) => g.items.map((i: any) => i.id));
ok(flat.length === products.length, 'ningún producto se pierde', { flat: flat.length, total: products.length });
ok(new Set(flat).size === flat.length, 'ningún producto se duplica');

const deleted = m.deleteFreeFireSection(rootId, customId);
ok(deleted.ok === true, 'eliminar sección', deleted);
const groupedAfter = m.groupFreeFireItems(rootId, products);
const flatAfter = groupedAfter.flatMap((g: any) => g.items.map((i: any) => i.id));
ok(flatAfter.length === products.length, 'tras eliminar, los productos siguen visibles', flatAfter.length);
ok(groupedAfter.some((g: any) => g.items.some((i: any) => i.id === target.id)), 'el producto eliminado vuelve a una sección existente');
ok(m.readFreeFireSections(rootId).every((s: any) => s.id !== customId), 'la sección eliminada desaparece');

const { default: Database } = await import('better-sqlite3');
const db = new Database(DB, { readonly: true });
const keys = db.prepare("select key from settings where key like 'ffsec:%' or key like 'ffsprod:%'").all() as { key: string }[];
ok(keys.length > 0, 'las secciones se guardan en settings (persistente)', keys.map((k) => k.key).slice(0, 6));
const visible = db.prepare("select key from settings where key like 'ffsec:%'").all() as { key: string }[];
ok(visible.length === 3, 'quedan guardadas las tres secciones base', visible.length);
db.close();

console.log(failures.length === 0 ? '\nRESULT: ALL PASS' : `\nRESULT: ${failures.length} FAIL -> ${failures.join('; ')}`);
process.exit(failures.length === 0 ? 0 : 1);
