import { getDb, nowIso } from './db';

/**
 * Opciones internas de un producto.
 *
 * Un producto puede venderse como «producto normal» (un solo precio) o como
 * «producto con opciones internas» (por ejemplo: 30 Fragmentos, 100 Fragmentos…).
 * Cada opción tiene nombre, precio propio, precio anterior opcional e imagen
 * opcional, y se guarda en la tabla `product_options`.
 */
export type ProductOption = {
  id: number;
  product_id: number;
  name: string;
  price_cents: number;
  compare_price_cents: number | null;
  image_url: string | null;
  position: number;
  is_active: number;
};

export type ProductOptionInput = {
  id?: number;
  name: string;
  priceCents: number;
  comparePriceCents: number | null;
  imageUrl: string | null;
  isActive?: boolean;
};

export function getProductOptions(productId: number, includeInactive = false): ProductOption[] {
  const sql = includeInactive
    ? 'SELECT * FROM product_options WHERE product_id = ? ORDER BY position ASC, id ASC'
    : 'SELECT * FROM product_options WHERE product_id = ? AND is_active = 1 ORDER BY position ASC, id ASC';
  return getDb().prepare(sql).all(productId) as ProductOption[];
}

export function getProductOption(optionId: number): ProductOption | null {
  const row = getDb().prepare('SELECT * FROM product_options WHERE id = ?').get(optionId) as
    | ProductOption
    | undefined;
  return row ?? null;
}

/** Opciones activas de varios productos a la vez (para listados del catálogo). */
export function getOptionsForProducts(productIds: number[]): Map<number, ProductOption[]> {
  const map = new Map<number, ProductOption[]>();
  const ids = [...new Set(productIds.filter((id) => Number.isFinite(id) && id > 0))];
  if (ids.length === 0) return map;
  const placeholders = ids.map(() => '?').join(', ');
  const rows = getDb()
    .prepare(
      `SELECT * FROM product_options
        WHERE product_id IN (${placeholders}) AND is_active = 1
        ORDER BY product_id ASC, position ASC, id ASC`,
    )
    .all(...ids) as ProductOption[];
  for (const row of rows) {
    const list = map.get(row.product_id) ?? [];
    list.push(row);
    map.set(row.product_id, list);
  }
  return map;
}

/**
 * Guarda las opciones de un producto y su tipo (normal / con opciones).
 * Devuelve un error legible cuando la configuración no es válida.
 */
export function saveProductOptions(
  productId: number,
  options: ProductOptionInput[],
  enabled: boolean,
): { ok: true } | { ok: false; error: string } {
  const db = getDb();

  const clean = options
    .map((option) => ({
      ...option,
      name: option.name.trim(),
    }))
    .filter((option) => option.name !== '' || option.id);

  if (enabled) {
    const valid = clean.filter((option) => option.name !== '');
    if (valid.length === 0) {
      return { ok: false, error: 'Agrega al menos una opción con su nombre y precio.' };
    }
    for (const option of valid) {
      if (!Number.isFinite(option.priceCents) || option.priceCents < 0) {
        return { ok: false, error: `El precio de la opción «${option.name}» no es válido.` };
      }
      if (
        option.comparePriceCents !== null &&
        option.comparePriceCents > 0 &&
        option.comparePriceCents < option.priceCents
      ) {
        return {
          ok: false,
          error: `El precio anterior de «${option.name}» debe ser mayor o igual al precio de venta.`,
        };
      }
    }
  }

  const write = db.transaction(() => {
    const keepIds: number[] = [];
    let position = 0;

    for (const option of clean) {
      if (option.name === '') continue;
      const compare =
        option.comparePriceCents && option.comparePriceCents > 0 ? option.comparePriceCents : null;
      if (option.id && Number.isFinite(option.id) && option.id > 0) {
        const exists = db
          .prepare('SELECT id FROM product_options WHERE id = ? AND product_id = ?')
          .get(option.id, productId) as { id: number } | undefined;
        if (exists) {
          db.prepare(
            `UPDATE product_options
                SET name = ?, price_cents = ?, compare_price_cents = ?, image_url = ?,
                    position = ?, is_active = ?
              WHERE id = ? AND product_id = ?`,
          ).run(
            option.name,
            option.priceCents,
            compare,
            option.imageUrl,
            position,
            option.isActive === false ? 0 : 1,
            option.id,
            productId,
          );
          keepIds.push(option.id);
          position += 1;
          continue;
        }
      }
      const info = db
        .prepare(
          `INSERT INTO product_options
             (product_id, name, price_cents, compare_price_cents, image_url, position, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          productId,
          option.name,
          option.priceCents,
          compare,
          option.imageUrl,
          position,
          option.isActive === false ? 0 : 1,
        );
      keepIds.push(Number(info.lastInsertRowid));
      position += 1;
    }

    // Elimina las opciones que el administrador quitó del formulario.
    const current = db
      .prepare('SELECT id FROM product_options WHERE product_id = ?')
      .all(productId) as { id: number }[];
    for (const row of current) {
      if (!keepIds.includes(row.id)) {
        db.prepare('DELETE FROM product_options WHERE id = ? AND product_id = ?').run(row.id, productId);
      }
    }

    const hasOptions = enabled && keepIds.length > 0 ? 1 : 0;
    db.prepare('UPDATE products SET has_options = ?, updated_at = ? WHERE id = ?').run(
      hasOptions,
      nowIso(),
      productId,
    );
  });

  write();
  return { ok: true };
}
