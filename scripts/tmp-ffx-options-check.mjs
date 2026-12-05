// Script temporal de verificación: prepara una base de datos de prueba con el
// catálogo de Free Fire: un producto CON opciones (SELECCIONAR) y otro SIN
// opciones (botón de compra habitual).
process.env.DATABASE_PATH = '/tmp/ffx-opt.db';
process.env.NOVASTORE_DISABLE_SYNC = '1';

const { getDb } = await import('../src/lib/db.ts');
const { saveProductOptions } = await import('../src/lib/product-options.ts');

const db = getDb();
const now = new Date().toISOString();

const existing = db.prepare('SELECT id FROM categories WHERE slug = ?').get('free-fire');
let categoryId = existing?.id;
if (!categoryId) {
  const info = db
    .prepare(
      `INSERT INTO categories (name, slug, description, image_url, position, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
    )
    .run('Free Fire', 'free-fire', 'Recargas y extras de Free Fire', null, 99, now);
  categoryId = Number(info.lastInsertRowid);
}

const insertProduct = db.prepare(
  `INSERT INTO products
     (category_id, name, slug, description, image_url, price_cents, compare_price_cents,
      stock, is_active, is_featured, sold_count, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, ?, ?)`,
);

const withOptions =
  db.prepare('SELECT id FROM products WHERE slug = ?').get('diamantes-free-fire')?.id ??
  Number(
    insertProduct.run(
      categoryId,
      '110 Diamantes Free Fire',
      'diamantes-free-fire',
      'Recarga de diamantes para Free Fire',
      null,
      350,
      500,
      null,
      now,
      now,
    ).lastInsertRowid,
  );

const plain =
  db.prepare('SELECT id FROM products WHERE slug = ?').get('pase-booyah')?.id ??
  Number(
    insertProduct.run(
      categoryId,
      'Pase Booyah',
      'pase-booyah',
      'Pase de batalla de Free Fire',
      null,
      900,
      null,
      null,
      now,
      now,
    ).lastInsertRowid,
  );

const result = saveProductOptions(
  Number(withOptions),
  [
    { name: '30 Fragmentos', priceCents: 350, comparePriceCents: 500, imageUrl: null },
    { name: '100 Fragmentos', priceCents: 900, comparePriceCents: 1200, imageUrl: null },
    { name: '500 Fragmentos', priceCents: 3900, comparePriceCents: null, imageUrl: null },
  ],
  true,
);

console.log('categoria free-fire:', categoryId);
console.log('producto con opciones:', withOptions, JSON.stringify(result));
console.log('producto sin opciones:', plain);
console.log(
  'opciones:',
  JSON.stringify(
    db.prepare('SELECT name, price_cents FROM product_options WHERE product_id = ?').all(withOptions),
  ),
);
console.log(
  'flags:',
  JSON.stringify(
    db.prepare('SELECT id, name, has_options FROM products WHERE id IN (?, ?)').all(withOptions, plain),
  ),
);
