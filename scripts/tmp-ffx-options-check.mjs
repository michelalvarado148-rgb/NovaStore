// Script temporal de verificación: prepara una base de datos de prueba con un
// producto de Free Fire que tiene opciones internas activas.
process.env.DATABASE_PATH = '/tmp/ffx-opt.db';
process.env.NOVASTORE_DISABLE_SYNC = '1';

const { getDb } = await import('../src/lib/db.ts');
const { saveProductOptions } = await import('../src/lib/product-options.ts');

const db = getDb();
const products = db
  .prepare(
    `SELECT p.id, p.name, p.slug, c.slug AS category_slug
       FROM products p JOIN categories c ON c.id = p.category_id
      ORDER BY p.id ASC`,
  )
  .all();

console.log('productos:', products.map((p) => `${p.id}:${p.name} [${p.category_slug}]`).join(' | '));

const target =
  products.find((p) => /free-fire/i.test(p.category_slug ?? '') && /diamant/i.test(p.name ?? '')) ??
  products.find((p) => /free-fire/i.test(p.category_slug ?? '')) ??
  products[0];

if (!target) {
  console.log('sin productos');
  process.exit(1);
}

const result = saveProductOptions(
  target.id,
  [
    { name: '30 Fragmentos', priceCents: 350, comparePriceCents: 500, imageUrl: null },
    { name: '100 Fragmentos', priceCents: 900, comparePriceCents: 1200, imageUrl: null },
    { name: '500 Fragmentos', priceCents: 3900, comparePriceCents: null, imageUrl: null },
  ],
  true,
);

console.log('producto con opciones:', target.id, target.name, JSON.stringify(result));
const check = db
  .prepare('SELECT id, product_id, name, price_cents, is_active FROM product_options WHERE product_id = ?')
  .all(target.id);
console.log('opciones guardadas:', JSON.stringify(check));
const flag = db.prepare('SELECT has_options FROM products WHERE id = ?').get(target.id);
console.log('has_options:', JSON.stringify(flag));
