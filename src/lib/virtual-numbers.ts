/**
 * Inventario privado de números virtuales de NEXUS MARKET.
 *
 * Los números reales NUNCA se publican: el catálogo solo muestra cuántos hay
 * disponibles por país y servicio, su duración y su precio. El administrador los
 * registra a mano en /admin/numeros y, al asignar uno a un pedido, el número se
 * guarda en los datos de entrega del pedido (que el cliente ve en «Mis compras»)
 * y el número pasa a «Vendido». La entrega es siempre manual, sin APIs externas.
 */
import { getDb, nowIso } from './db';
import { getOrderDelivery, markOrderDelivered, saveOrderDelivery } from './deliveries';

export type VirtualNumberStatus = 'disponible' | 'reservado' | 'vendido';

export const VIRTUAL_NUMBER_STATUSES: { value: VirtualNumberStatus; label: string }[] = [
  { value: 'disponible', label: 'Disponible' },
  { value: 'reservado', label: 'Reservado' },
  { value: 'vendido', label: 'Vendido' },
];

export const VIRTUAL_NUMBER_SERVICES = [
  'WhatsApp',
  'WhatsApp Business',
  'Telegram',
  'SMS',
  'Otro',
];

export function isVirtualNumberStatus(value: unknown): value is VirtualNumberStatus {
  return value === 'disponible' || value === 'reservado' || value === 'vendido';
}

export function virtualNumberStatusLabel(status: string): string {
  return VIRTUAL_NUMBER_STATUSES.find((item) => item.value === status)?.label ?? 'Disponible';
}

export type VirtualNumber = {
  id: number;
  product_id: number | null;
  product_name: string | null;
  country: string;
  service: string;
  phone: string;
  provider: string;
  price_cents: number;
  duration_label: string;
  status: VirtualNumberStatus;
  order_id: number | null;
  order_number: string | null;
  assigned_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
};

type VirtualNumberRow = Omit<VirtualNumber, 'status'> & { status: string };

const SELECT = `
  SELECT v.id, v.product_id, v.country, v.service, v.phone, v.provider,
         v.price_cents, v.duration_label, v.status, v.order_id, v.assigned_at,
         v.notes, v.created_at, v.updated_at,
         p.name AS product_name, o.order_number AS order_number
    FROM virtual_numbers v
    LEFT JOIN products p ON p.id = v.product_id
    LEFT JOIN orders o ON o.id = v.order_id`;

function mapRow(row: VirtualNumberRow): VirtualNumber {
  return {
    ...row,
    status: isVirtualNumberStatus(row.status) ? row.status : 'disponible',
  };
}

export function listVirtualNumbers(
  filters: { status?: VirtualNumberStatus | 'todos'; productId?: number; search?: string } = {},
): VirtualNumber[] {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.status && filters.status !== 'todos') {
    where.push('v.status = ?');
    params.push(filters.status);
  }
  if (filters.productId) {
    where.push('v.product_id = ?');
    params.push(filters.productId);
  }
  const search = (filters.search ?? '').trim();
  if (search !== '') {
    where.push('(v.phone LIKE ? OR v.country LIKE ? OR v.provider LIKE ? OR v.service LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const sql = `${SELECT}${where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''}
    ORDER BY CASE v.status WHEN 'disponible' THEN 0 WHEN 'reservado' THEN 1 ELSE 2 END, v.id DESC`;

  return (getDb()
    .prepare(sql)
    .all(...(params as never[])) as VirtualNumberRow[]).map(mapRow);
}

export function getVirtualNumber(id: number): VirtualNumber | null {
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = getDb().prepare(`${SELECT} WHERE v.id = ?`).get(id) as VirtualNumberRow | undefined;
  return row ? mapRow(row) : null;
}

/**
 * Disponibilidad pública: cuántos números disponibles hay por producto, más la
 * duración y el servicio más repetidos. No devuelve números ni proveedores.
 */
export function productInventoryMeta(
  productIds: number[],
): Map<number, { available: number; duration: string | null; service: string | null }> {
  const map = new Map<number, { available: number; duration: string | null; service: string | null }>();
  const ids = productIds.filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length === 0) return map;

  const placeholders = ids.map(() => '?').join(', ');
  const rows = getDb()
    .prepare(
      `SELECT product_id, status, duration_label, service
         FROM virtual_numbers
        WHERE product_id IN (${placeholders})`,
    )
    .all(...(ids as never[])) as {
    product_id: number;
    status: string;
    duration_label: string;
    service: string;
  }[];

  const bucket = new Map<
    number,
    { available: number; durations: Map<string, number>; services: Map<string, number> }
  >();

  for (const row of rows) {
    const current =
      bucket.get(row.product_id) ??
      { available: 0, durations: new Map<string, number>(), services: new Map<string, number>() };
    if (row.status === 'disponible') current.available += 1;
    const duration = (row.duration_label ?? '').trim();
    if (duration !== '') current.durations.set(duration, (current.durations.get(duration) ?? 0) + 1);
    const service = (row.service ?? '').trim();
    if (service !== '') current.services.set(service, (current.services.get(service) ?? 0) + 1);
    bucket.set(row.product_id, current);
  }

  const top = (counts: Map<string, number>): string | null => {
    let best: string | null = null;
    let bestCount = 0;
    for (const [value, count] of counts) {
      if (count > bestCount) {
        best = value;
        bestCount = count;
      }
    }
    return best;
  };

  for (const [productId, value] of bucket) {
    map.set(productId, {
      available: value.available,
      duration: top(value.durations),
      service: top(value.services),
    });
  }
  return map;
}

export type VirtualNumberInput = {
  productId: number | null;
  country: string;
  service: string;
  phone: string;
  provider: string;
  priceCents: number;
  durationLabel: string;
  status: VirtualNumberStatus;
  notes: string;
};

function cleanPhone(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function saveVirtualNumber(
  input: VirtualNumberInput,
  id?: number,
): { ok: true; id: number } | { ok: false; error: string } {
  const country = input.country.trim().slice(0, 60);
  const service = input.service.trim().slice(0, 40) || 'WhatsApp';
  const phone = cleanPhone(input.phone).slice(0, 32);
  const provider = input.provider.trim().slice(0, 60);
  const durationLabel = input.durationLabel.trim().slice(0, 40);
  const notes = input.notes.trim().slice(0, 500);
  const priceCents = Number.isFinite(input.priceCents) ? Math.max(0, Math.round(input.priceCents)) : 0;
  const productId =
    input.productId && Number.isInteger(input.productId) && input.productId > 0 ? input.productId : null;
  const status: VirtualNumberStatus = isVirtualNumberStatus(input.status) ? input.status : 'disponible';

  if (country === '') return { ok: false, error: 'Escribe el país del número.' };
  if (phone.length < 4) return { ok: false, error: 'Escribe un número válido (con código de país).' };
  if (!/^[+0-9()\-.\s]+$/.test(phone)) {
    return { ok: false, error: 'El número solo puede tener dígitos, espacios, +, guiones y paréntesis.' };
  }

  const stamp = nowIso();
  const db = getDb();

  try {
    if (id && id > 0) {
      db.prepare(
        `UPDATE virtual_numbers
            SET product_id = ?, country = ?, service = ?, phone = ?, provider = ?,
                price_cents = ?, duration_label = ?, status = ?, notes = ?, updated_at = ?
          WHERE id = ?`,
      ).run(productId, country, service, phone, provider, priceCents, durationLabel, status, notes, stamp, id);
      return { ok: true, id };
    }

    const result = db
      .prepare(
        `INSERT INTO virtual_numbers
           (product_id, country, service, phone, provider, price_cents, duration_label,
            status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(productId, country, service, phone, provider, priceCents, durationLabel, status, notes, stamp, stamp);

    return { ok: true, id: Number(result.lastInsertRowid) };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.toLowerCase().includes('unique')) {
      return { ok: false, error: 'Ese número ya está registrado en el inventario.' };
    }
    console.error('[novastore] error al guardar número virtual', error);
    return { ok: false, error: 'No se pudo guardar el número. Inténtalo de nuevo.' };
  }
}

export function setVirtualNumberStatus(
  id: number,
  status: VirtualNumberStatus,
): { ok: true } | { ok: false; error: string } {
  const current = getVirtualNumber(id);
  if (!current) return { ok: false, error: 'El número ya no existe.' };
  if (!isVirtualNumberStatus(status)) return { ok: false, error: 'Estado no válido.' };

  const stamp = nowIso();
  if (status === 'disponible') {
    getDb()
      .prepare(
        `UPDATE virtual_numbers
            SET status = 'disponible', order_id = NULL, assigned_at = NULL, updated_at = ?
          WHERE id = ?`,
      )
      .run(stamp, id);
  } else {
    getDb()
      .prepare('UPDATE virtual_numbers SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, stamp, id);
  }
  return { ok: true };
}

export function deleteVirtualNumber(id: number): { ok: true } | { ok: false; error: string } {
  const current = getVirtualNumber(id);
  if (!current) return { ok: false, error: 'El número ya no existe.' };
  if (current.order_id) {
    return {
      ok: false,
      error: 'Ese número ya está asignado a un pedido. Cámbialo a «Disponible» antes de eliminarlo.',
    };
  }
  getDb().prepare('DELETE FROM virtual_numbers WHERE id = ?').run(id);
  return { ok: true };
}

/** Números ya asignados a un pedido (reservados o vendidos). */
export function getVirtualNumbersForOrder(orderId: number): VirtualNumber[] {
  if (!Number.isInteger(orderId) || orderId <= 0) return [];
  return (getDb()
    .prepare(`${SELECT} WHERE v.order_id = ? ORDER BY v.id`)
    .all(orderId) as VirtualNumberRow[]).map(mapRow);
}

/**
 * Números que el administrador puede asignar a un pedido: primero los que
 * corresponden a los productos comprados y, si no hay, el resto de disponibles.
 */
export function listAssignableNumbers(productIds: number[]): VirtualNumber[] {
  const disponibles = (getDb()
    .prepare(`${SELECT} WHERE v.status = 'disponible' ORDER BY v.country, v.service, v.id`)
    .all() as VirtualNumberRow[]).map(mapRow);

  const wanted = new Set(productIds.filter((id) => Number.isInteger(id) && id > 0));
  if (wanted.size === 0) return disponibles;

  const matching = disponibles.filter((item) => item.product_id !== null && wanted.has(item.product_id));
  const others = disponibles.filter((item) => item.product_id === null || !wanted.has(item.product_id));
  return [...matching, ...others];
}

/** Reserva un número para un pedido sin entregarlo todavía. */
export function reserveVirtualNumberForOrder(
  orderId: number,
  numberId: number,
): { ok: true } | { ok: false; error: string } {
  const number = getVirtualNumber(numberId);
  if (!number) return { ok: false, error: 'Ese número ya no existe.' };
  if (number.status === 'vendido' && number.order_id !== orderId) {
    return { ok: false, error: 'Ese número ya fue vendido a otro pedido.' };
  }
  if (number.status === 'reservado' && number.order_id && number.order_id !== orderId) {
    return { ok: false, error: 'Ese número está reservado para otro pedido.' };
  }

  const stamp = nowIso();
  getDb()
    .prepare(
      `UPDATE virtual_numbers
          SET status = 'reservado', order_id = ?, updated_at = ?
        WHERE id = ?`,
    )
    .run(orderId, stamp, numberId);
  return { ok: true };
}

/**
 * Asigna un número disponible al pedido, lo marca como vendido, guarda los datos
 * de entrega (visibles solo para ese cliente en «Mis compras») y deja el pedido
 * entregado. La entrega es manual: no se envía nada por API.
 */
export function assignVirtualNumberToOrder(
  orderId: number,
  numberId: number,
  adminId: number,
): { ok: true; number: VirtualNumber } | { ok: false; error: string } {
  const number = getVirtualNumber(numberId);
  if (!number) return { ok: false, error: 'Ese número ya no existe.' };
  if (number.status === 'vendido' && number.order_id !== orderId) {
    return { ok: false, error: 'Ese número ya fue vendido a otro pedido.' };
  }
  if (number.status === 'reservado' && number.order_id && number.order_id !== orderId) {
    return { ok: false, error: 'Ese número está reservado para otro pedido.' };
  }

  const existing = getOrderDelivery(orderId);
  const reservedLabels = ['Número', 'País del número', 'Tipo de número', 'Duración del número'];
  const base = (existing?.fields ?? []).filter((field) => !reservedLabels.includes(field.label));

  const fields = [
    ...base,
    { label: 'Número', value: number.phone, kind: 'texto' as const },
    { label: 'País del número', value: number.country, kind: 'texto' as const },
    { label: 'Tipo de número', value: number.service, kind: 'texto' as const },
    ...(number.duration_label
      ? [{ label: 'Duración del número', value: number.duration_label, kind: 'texto' as const }]
      : []),
  ];

  const instructions =
    existing?.instructions?.trim() ||
    'Tu número virtual fue verificado y asignado por el administrador. Entrega manual completada.';

  const saved = saveOrderDelivery(orderId, { fields, instructions });
  if (!saved.ok) return { ok: false, error: saved.error };

  const stamp = nowIso();
  getDb()
    .prepare(
      `UPDATE virtual_numbers
          SET status = 'vendido', order_id = ?, assigned_at = ?, updated_at = ?
        WHERE id = ?`,
    )
    .run(orderId, stamp, stamp, numberId);

  markOrderDelivered(orderId, adminId);

  return { ok: true, number: { ...number, status: 'vendido', order_id: orderId, assigned_at: stamp } };
}
