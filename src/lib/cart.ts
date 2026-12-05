import { cookies } from 'next/headers';
import { CART_COOKIE, getCurrentUser } from './auth';
import { getDb, newToken, nowIso } from './db';
import { computePricing, getActiveOffers, type Offer } from './catalog';
import { getDurationLabels } from './product-duration';
import {
  DEFAULT_QTY_CONFIG,
  readQtyConfig,
  readQtyConfigs,
  totalCentsFor,
  validateQuantity,
} from './custom-quantity';

export type CartLine = {
  item_id: number;
  product_id: number;
  variant_id: number | null;
  /** Opción interna elegida del producto (si el producto las tiene). */
  option_id: number | null;
  option_name: string | null;
  name: string;
  slug: string;
  image_url: string | null;
  variant_name: string | null;
  unit_price_cents: number;
  compare_price_cents: number | null;
  discount_percent: number;
  quantity: number;
  line_total_cents: number;
  stock: number | null;
  is_active: number;
  /** Duración del servicio (solo productos de Streaming que la tengan configurada). */
  duration: string | null;
  /** Cantidad personalizada configurada para el producto. */
  custom_qty: boolean;
  qty_basis: number;
  qty_min: number;
  qty_max: number | null;
  qty_step: number;
};

export type CartDetail = {
  cartId: number | null;
  lines: CartLine[];
  subtotal_cents: number;
  savings_cents: number;
  count: number;
};

type RawLine = {
  item_id: number;
  quantity: number;
  product_id: number;
  variant_id: number | null;
  name: string;
  slug: string;
  image_url: string | null;
  price_cents: number;
  compare_price_cents: number | null;
  category_id: number | null;
  is_active: number;
  product_stock: number | null;
  variant_name: string | null;
  variant_price: number | null;
  variant_stock: number | null;
};

const EMPTY_CART: CartDetail = {
  cartId: null,
  lines: [],
  subtotal_cents: 0,
  savings_cents: 0,
  count: 0,
};

export function emptyCart(): CartDetail {
  return { ...EMPTY_CART, lines: [] };
}

function cartByUser(userId: number): { id: number } | undefined {
  return getDb().prepare('SELECT id FROM carts WHERE user_id = ?').get(userId) as
    | { id: number }
    | undefined;
}

function cartByToken(token: string): { id: number } | undefined {
  return getDb().prepare('SELECT id FROM carts WHERE token = ?').get(token) as
    | { id: number }
    | undefined;
}

/** Lectura sin efectos secundarios: segura para renderizar páginas. */
export async function readCartId(): Promise<number | null> {
  const user = await getCurrentUser();
  if (user) {
    const cart = cartByUser(user.id);
    return cart?.id ?? null;
  }
  const store = await cookies();
  const token = store.get(CART_COOKIE)?.value;
  if (!token) return null;
  return cartByToken(token)?.id ?? null;
}

/** Crea el carrito si es necesario. Solo debe usarse dentro de Server Actions. */
export async function ensureCartId(): Promise<number> {
  const db = getDb();
  const user = await getCurrentUser();

  if (user) {
    const existing = cartByUser(user.id);
    if (existing) return existing.id;
    const info = db
      .prepare('INSERT INTO carts (token, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run(`u_${user.id}_${newToken()}`, user.id, nowIso(), nowIso());
    return Number(info.lastInsertRowid);
  }

  const store = await cookies();
  const token = store.get(CART_COOKIE)?.value;
  if (token) {
    const existing = cartByToken(token);
    if (existing) return existing.id;
  }

  const newCartToken = newToken();
  const info = db
    .prepare('INSERT INTO carts (token, user_id, created_at, updated_at) VALUES (?, NULL, ?, ?)')
    .run(newCartToken, nowIso(), nowIso());
  store.set(CART_COOKIE, newCartToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return Number(info.lastInsertRowid);
}

function rawLines(cartId: number): RawLine[] {
  return getDb()
    .prepare(
      `SELECT ci.id AS item_id, ci.quantity, ci.product_id, ci.variant_id, ci.option_id,
              p.name, p.slug, p.image_url, p.price_cents, p.compare_price_cents,
              p.category_id, p.is_active, p.stock AS product_stock,
              v.name AS variant_name, v.price_cents AS variant_price, v.stock AS variant_stock,
              o.name AS option_name, o.price_cents AS option_price,
              o.compare_price_cents AS option_compare_price, o.image_url AS option_image
         FROM cart_items ci
         JOIN products p ON p.id = ci.product_id
         LEFT JOIN product_variants v ON v.id = ci.variant_id
         LEFT JOIN product_options o ON o.id = ci.option_id
        WHERE ci.cart_id = ?
        ORDER BY ci.id ASC`,
    )
    .all(cartId) as RawLine[];
}

export function buildCartDetail(cartId: number | null, offers?: Offer[]): CartDetail {
  if (!cartId) return emptyCart();
  const activeOffers = offers ?? getActiveOffers();
  const lines: CartLine[] = [];
  let subtotal = 0;
  let savings = 0;

  const raws = rawLines(cartId) as (RawLine & {
    option_id: number | null;
    option_name: string | null;
    option_price: number | null;
    option_compare_price: number | null;
    option_image: string | null;
  })[];
  const qtyConfigs = readQtyConfigs(raws.map((raw) => raw.product_id));
  const durationLabels = getDurationLabels(raws.map((raw) => raw.product_id));

  for (const raw of raws) {
    const qtyConfig = qtyConfigs.get(raw.product_id) ?? DEFAULT_QTY_CONFIG;
    // Con opción interna el precio es exactamente el de la opción elegida.
    const usingOption = raw.option_id !== null && raw.option_price !== null;
    const pricing = usingOption
      ? null
      : computePricing(
          {
            id: raw.product_id,
            category_id: raw.category_id,
            price_cents: raw.variant_price ?? raw.price_cents,
            compare_price_cents: raw.compare_price_cents,
          },
          activeOffers,
        );
    const unit = usingOption ? (raw.option_price as number) : pricing!.priceCents;
    const compare = usingOption
      ? (raw.option_compare_price ?? unit)
      : (pricing!.comparePriceCents ?? unit);
    const discountPercent = usingOption
      ? compare > unit
        ? Math.round(((compare - unit) / compare) * 100)
        : 0
      : pricing!.discountPercent;
    // La cantidad personalizada no aplica a opciones internas.
    const customQty = qtyConfig.enabled && !usingOption;
    // Con cantidad personalizada el precio corresponde a la base configurada
    // (por unidad, por 100 o por 1000), así que el total se recalcula aquí.
    const lineTotal = customQty
      ? totalCentsFor(unit, raw.quantity, qtyConfig)
      : unit * raw.quantity;
    subtotal += lineTotal;
    savings += customQty
      ? Math.max(0, totalCentsFor(compare, raw.quantity, qtyConfig) - lineTotal)
      : Math.max(0, compare - unit) * raw.quantity;

    lines.push({
      item_id: raw.item_id,
      product_id: raw.product_id,
      variant_id: raw.variant_id,
      option_id: raw.option_id,
      option_name: raw.option_name,
      name: raw.name,
      slug: raw.slug,
      image_url: raw.option_image ?? raw.image_url,
      variant_name: raw.variant_name,
      duration: durationLabels.get(raw.product_id) ?? null,
      unit_price_cents: unit,
      compare_price_cents: usingOption ? raw.option_compare_price : pricing!.comparePriceCents,
      discount_percent: discountPercent,
      quantity: raw.quantity,
      line_total_cents: lineTotal,
      stock: raw.variant_stock !== null ? raw.variant_stock : raw.product_stock,
      is_active: raw.is_active,
      custom_qty: customQty,
      qty_basis: qtyConfig.basis,
      qty_min: qtyConfig.min,
      qty_max: qtyConfig.max,
      qty_step: qtyConfig.step,
    });
  }

  return {
    cartId,
    lines,
    subtotal_cents: subtotal,
    savings_cents: savings,
    count: lines.reduce((total, line) => total + line.quantity, 0),
  };
}

export async function getCart(): Promise<CartDetail> {
  const cartId = await readCartId();
  return buildCartDetail(cartId);
}

export async function getCartCount(): Promise<number> {
  const cartId = await readCartId();
  if (!cartId) return 0;
  const row = getDb()
    .prepare('SELECT COALESCE(SUM(quantity), 0) AS total FROM cart_items WHERE cart_id = ?')
    .get(cartId) as { total: number };
  return row.total ?? 0;
}

export type CartActionResult = { ok: true } | { ok: false; error: string };

export async function addToCart(
  productId: number,
  variantId: number | null,
  quantity: number,
  optionId: number | null = null,
): Promise<CartActionResult> {
  const db = getDb();
  const qtyConfig = readQtyConfig(productId);
  const checked = validateQuantity(qtyConfig, quantity);
  if (!checked.ok) return { ok: false, error: checked.error };
  const qty = checked.quantity;

  const product = db
    .prepare('SELECT id, stock, is_active, has_options FROM products WHERE id = ?')
    .get(productId) as
    | { id: number; stock: number | null; is_active: number; has_options: number }
    | undefined;
  if (!product || !product.is_active) {
    return { ok: false, error: 'El producto no está disponible.' };
  }

  // Productos con opciones internas: la compra siempre lleva una opción válida.
  let option: { id: number } | null = null;
  if (product.has_options === 1) {
    if (!optionId) {
      return { ok: false, error: 'Selecciona una opción del producto para continuar.' };
    }
    const row = db
      .prepare('SELECT id FROM product_options WHERE id = ? AND product_id = ? AND is_active = 1')
      .get(optionId, productId) as { id: number } | undefined;
    if (!row) return { ok: false, error: 'La opción seleccionada no está disponible.' };
    option = row;
  }

  let available = product.stock;
  if (variantId && !option) {
    const variant = db
      .prepare('SELECT id, stock, is_active FROM product_variants WHERE id = ? AND product_id = ?')
      .get(variantId, productId) as
      | { id: number; stock: number | null; is_active: number }
      | undefined;
    if (!variant || !variant.is_active) {
      return { ok: false, error: 'La presentación seleccionada no está disponible.' };
    }
    available = variant.stock !== null ? variant.stock : product.stock;
  }

  const cartId = await ensureCartId();
  const existing = db
    .prepare(
      'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ? AND IFNULL(variant_id, 0) = ? AND IFNULL(option_id, 0) = ?',
    )
    .get(cartId, productId, variantId ?? 0, option?.id ?? 0) as
    | { id: number; quantity: number }
    | undefined;

  let targetQty = qty + (existing?.quantity ?? 0);
  if (qtyConfig.enabled) {
    // La cantidad acumulada también debe respetar mínimo, máximo e intervalo.
    const combined = validateQuantity(qtyConfig, targetQty);
    if (!combined.ok) return { ok: false, error: combined.error };
    targetQty = combined.quantity;
  } else {
    targetQty = Math.min(targetQty, 99);
  }
  if (available !== null && targetQty > available) {
    return {
      ok: false,
      error:
        available <= 0
          ? 'Producto agotado por el momento.'
          : `Solo quedan ${available} unidades disponibles.`,
    };
  }

  if (existing) {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(targetQty, existing.id);
  } else {
    db.prepare(
      'INSERT INTO cart_items (cart_id, product_id, variant_id, option_id, quantity, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(cartId, productId, variantId, option?.id ?? null, qty, nowIso());
  }
  db.prepare('UPDATE carts SET updated_at = ? WHERE id = ?').run(nowIso(), cartId);
  return { ok: true };
}

export async function updateCartItem(itemId: number, quantity: number): Promise<CartActionResult> {
  const db = getDb();
  const cartId = await readCartId();
  if (!cartId) return { ok: false, error: 'No hay un carrito activo.' };

  const item = db
    .prepare(
      `SELECT ci.id, ci.product_id, ci.variant_id, p.stock AS product_stock, v.stock AS variant_stock
         FROM cart_items ci
         JOIN products p ON p.id = ci.product_id
         LEFT JOIN product_variants v ON v.id = ci.variant_id
        WHERE ci.id = ? AND ci.cart_id = ?`,
    )
    .get(itemId, cartId) as
    | {
        id: number;
        product_id: number;
        variant_id: number | null;
        product_stock: number | null;
        variant_stock: number | null;
      }
    | undefined;

  if (!item) return { ok: false, error: 'El producto no pertenece a tu carrito.' };

  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty < 1) {
    db.prepare('DELETE FROM cart_items WHERE id = ? AND cart_id = ?').run(itemId, cartId);
    return { ok: true };
  }

  const qtyConfig = readQtyConfig(item.product_id);
  const checked = validateQuantity(qtyConfig, qty);
  if (!checked.ok) return { ok: false, error: checked.error };

  const available = item.variant_stock !== null ? item.variant_stock : item.product_stock;
  if (available !== null && checked.quantity > available) {
    return { ok: false, error: `Solo quedan ${available} unidades disponibles.` };
  }

  db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ? AND cart_id = ?').run(
    qtyConfig.enabled ? checked.quantity : Math.min(checked.quantity, 99),
    itemId,
    cartId,
  );
  return { ok: true };
}

export async function removeCartItem(itemId: number): Promise<CartActionResult> {
  const cartId = await readCartId();
  if (!cartId) return { ok: false, error: 'No hay un carrito activo.' };
  getDb().prepare('DELETE FROM cart_items WHERE id = ? AND cart_id = ?').run(itemId, cartId);
  return { ok: true };
}

export async function clearCart(cartId: number): Promise<void> {
  getDb().prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cartId);
}

/** Une el carrito de invitado con el carrito del usuario al iniciar sesión. */
export async function mergeGuestCart(userId: number): Promise<void> {
  const store = await cookies();
  const token = store.get(CART_COOKIE)?.value;
  if (!token) return;

  const db = getDb();
  const guest = cartByToken(token);
  if (!guest) {
    store.delete(CART_COOKIE);
    return;
  }

  let userCart = cartByUser(userId);
  if (!userCart) {
    db.prepare('UPDATE carts SET user_id = ?, updated_at = ? WHERE id = ?').run(
      userId,
      nowIso(),
      guest.id,
    );
    store.delete(CART_COOKIE);
    return;
  }

  const guestItems = db
    .prepare('SELECT product_id, variant_id, option_id, quantity FROM cart_items WHERE cart_id = ?')
    .all(guest.id) as {
    product_id: number;
    variant_id: number | null;
    option_id: number | null;
    quantity: number;
  }[];

  const findItem = db.prepare(
    'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ? AND IFNULL(variant_id, 0) = ? AND IFNULL(option_id, 0) = ?',
  );
  const insertItem = db.prepare(
    'INSERT INTO cart_items (cart_id, product_id, variant_id, option_id, quantity, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const updateItem = db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?');

  const mergeTx = db.transaction(() => {
    for (const item of guestItems) {
      const existing = findItem.get(
        userCart!.id,
        item.product_id,
        item.variant_id ?? 0,
        item.option_id ?? 0,
      ) as { id: number; quantity: number } | undefined;
      if (existing) {
        updateItem.run(Math.min(existing.quantity + item.quantity, 99), existing.id);
      } else {
        insertItem.run(
          userCart!.id,
          item.product_id,
          item.variant_id,
          item.option_id,
          item.quantity,
          nowIso(),
        );
      }
    }
    db.prepare('DELETE FROM carts WHERE id = ?').run(guest.id);
  });
  mergeTx();
  store.delete(CART_COOKIE);
}
