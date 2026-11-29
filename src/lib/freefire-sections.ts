/**
 * Secciones de la pantalla de compra de Free Fire.
 *
 * Cada sección (DIAMANTES, EXTRAS, PASES y las que cree el administrador) es
 * independiente: los productos se muestran debajo de su propio título.
 *
 * Se guardan en la tabla `settings`, igual que las subcategorías
 * (`cat_parent:`) y los datos de pago (`paycfg:`), para no alterar el esquema
 * de Supabase:
 *   · `ffsec:<idCategoriaFreeFire>` → JSON con las secciones y su orden.
 *   · `ffsprod:<idProducto>`        → id de la sección asignada al producto.
 *
 * Si un producto no tiene sección asignada se deduce por su nombre, así que los
 * productos que ya existen aparecen en el lugar correcto sin tocar nada. Si una
 * sección se elimina, sus productos pasan automáticamente a otra sección: nunca
 * desaparecen del catálogo.
 */
import { getDb } from './db';
import { getCategoryParentMap, getSetting, setSetting } from './catalog';
import { isDiamondPackage } from './freefire';
import { slugify } from './format';

export type FreeFireSection = { id: string; title: string };

export type FreeFireSectionGroup<T> = {
  id: string;
  title: string;
  items: T[];
};

const SECTIONS_PREFIX = 'ffsec:';
const PRODUCT_SECTION_PREFIX = 'ffsprod:';

export const MAX_FREE_FIRE_SECTIONS = 12;
const MAX_TITLE_LENGTH = 32;
const MAX_LEVELS = 12;

/** Secciones que aparecen mientras el administrador no configure las suyas. */
export const DEFAULT_FREE_FIRE_SECTIONS: FreeFireSection[] = [
  { id: 'diamantes', title: 'DIAMANTES' },
  { id: 'extras', title: 'EXTRAS' },
  { id: 'pases', title: 'PASES' },
];

/** Nombres que identifican un pase, membresía o suscripción. */
const PASES_PATTERN = /(pase|pass|booyah|membres|membership|suscrip|ticket|vip)/;

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matchesFreeFire(name: string, slug: string): boolean {
  return /free ?fire/.test(normalize(`${name} ${slug.replace(/[-_]+/g, ' ')}`));
}

type CategoryRow = { id: number; name: string; slug: string };

/** La categoría y todos sus padres (subcategoría → categoría principal). */
function categoryChain(categoryId: number): CategoryRow[] {
  const db = getDb();
  const parents = getCategoryParentMap();
  const chain: CategoryRow[] = [];
  const seen = new Set<number>();
  let current: number | null = categoryId;
  while (current !== null && !seen.has(current) && chain.length < MAX_LEVELS) {
    seen.add(current);
    const row = db
      .prepare('SELECT id, name, slug FROM categories WHERE id = ?')
      .get(current) as CategoryRow | undefined;
    if (!row) break;
    chain.push(row);
    current = parents[row.id] ?? null;
  }
  return chain;
}

/**
 * Categoría raíz del árbol de Free Fire: es la que identifica a la tienda y la
 * que guarda las secciones, aunque el cliente entre por una subcategoría.
 */
export function freeFireRootCategoryId(categoryId: number | null | undefined): number | null {
  if (!categoryId || !Number.isInteger(categoryId) || categoryId <= 0) return null;
  const chain = categoryChain(categoryId);
  if (chain.length === 0) return null;
  const ff = chain.find((row) => matchesFreeFire(row.name, row.slug));
  return (ff ?? chain[chain.length - 1]).id;
}

/** Categoría raíz de Free Fire buscada en todo el catálogo (para el panel). */
export function findFreeFireRootCategoryId(): number | null {
  const rows = getDb()
    .prepare('SELECT id, name, slug FROM categories ORDER BY position ASC, id ASC')
    .all() as CategoryRow[];
  const match = rows.find((row) => matchesFreeFire(row.name, row.slug));
  return match ? freeFireRootCategoryId(match.id) : null;
}

export function freeFireRootName(rootCategoryId: number | null): string {
  if (!rootCategoryId) return 'Free Fire';
  const row = getDb()
    .prepare('SELECT name FROM categories WHERE id = ?')
    .get(rootCategoryId) as { name: string } | undefined;
  return row?.name ?? 'Free Fire';
}

/* ------------------------------ Lectura ------------------------------ */

export function readFreeFireSections(rootCategoryId: number | null): FreeFireSection[] {
  if (!rootCategoryId) return DEFAULT_FREE_FIRE_SECTIONS;
  const raw = getSetting(`${SECTIONS_PREFIX}${rootCategoryId}`, '');
  if (!raw) return DEFAULT_FREE_FIRE_SECTIONS;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_FREE_FIRE_SECTIONS;
    const seen = new Set<string>();
    const sections: FreeFireSection[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      const id = typeof record.id === 'string' ? record.id.trim() : '';
      const title = typeof record.title === 'string' ? record.title.trim() : '';
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);
      sections.push({ id, title: title.slice(0, MAX_TITLE_LENGTH) });
      if (sections.length >= MAX_FREE_FIRE_SECTIONS) break;
    }
    return sections.length > 0 ? sections : DEFAULT_FREE_FIRE_SECTIONS;
  } catch {
    return DEFAULT_FREE_FIRE_SECTIONS;
  }
}

function writeFreeFireSections(rootCategoryId: number, sections: FreeFireSection[]): void {
  setSetting(`${SECTIONS_PREFIX}${rootCategoryId}`, JSON.stringify(sections));
}

/** Sección asignada a cada producto, en una sola consulta. */
export function readProductSectionMap(): Map<number, string> {
  const rows = getDb()
    .prepare("SELECT key, value FROM settings WHERE key LIKE 'ffsprod:%'")
    .all() as { key: string; value: string }[];
  const map = new Map<number, string>();
  for (const row of rows) {
    const productId = Number(row.key.slice(PRODUCT_SECTION_PREFIX.length));
    if (!Number.isInteger(productId) || productId <= 0) continue;
    const value = String(row.value ?? '').trim();
    if (value) map.set(productId, value);
  }
  return map;
}

/* ------------------------------ Agrupación --------------------------- */

/** Sección automática según el nombre del producto. */
export function autoFreeFireSectionId(name: string): string {
  if (isDiamondPackage(name)) return 'diamantes';
  if (PASES_PATTERN.test(normalize(name))) return 'pases';
  return 'extras';
}

/**
 * Sección final de un producto: manda la asignación del administrador; si la
 * sección asignada ya no existe (fue eliminada) se usa la automática y, como
 * último recurso, la primera sección disponible. Nunca queda sin lugar.
 */
export function resolveFreeFireSectionId(
  name: string,
  assigned: string | null,
  sections: FreeFireSection[],
): string {
  if (assigned && sections.some((section) => section.id === assigned)) return assigned;
  const auto = autoFreeFireSectionId(name);
  if (sections.some((section) => section.id === auto)) return auto;
  const extras = sections.find((section) => section.id === 'extras');
  return extras ? extras.id : sections[0].id;
}

/** Reparte los productos en sus secciones, respetando el orden configurado. */
export function groupFreeFireItems<T extends { id: number; name: string }>(
  rootCategoryId: number | null,
  items: T[],
): FreeFireSectionGroup<T>[] {
  const sections = readFreeFireSections(rootCategoryId);
  const assigned = readProductSectionMap();
  const buckets = new Map<string, T[]>();
  for (const section of sections) buckets.set(section.id, []);

  for (const item of items) {
    const sectionId = resolveFreeFireSectionId(item.name, assigned.get(item.id) ?? null, sections);
    buckets.get(sectionId)?.push(item);
  }

  return sections.map((section) => ({
    id: section.id,
    title: section.title,
    items: buckets.get(section.id) ?? [],
  }));
}

/* --------------------------- Administración -------------------------- */

export type FreeFireAdminProduct = {
  id: number;
  name: string;
  priceCents: number;
  isActive: number;
  categoryName: string | null;
  sectionId: string;
};

/** Productos de Free Fire con la sección que se muestra en la tienda. */
export function listFreeFireProducts(rootCategoryId: number | null): FreeFireAdminProduct[] {
  const db = getDb();
  const sections = readFreeFireSections(rootCategoryId);
  const assigned = readProductSectionMap();
  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.price_cents, p.is_active, c.name AS category_name, c.id AS category_id
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
        ORDER BY p.name COLLATE NOCASE ASC`,
    )
    .all() as {
    id: number;
    name: string;
    price_cents: number;
    is_active: number;
    category_name: string | null;
    category_id: number | null;
  }[];

  const result: FreeFireAdminProduct[] = [];
  for (const row of rows) {
    if (row.category_id === null) continue;
    const chain = categoryChain(row.category_id);
    if (!chain.some((category) => matchesFreeFire(category.name, category.slug))) continue;
    result.push({
      id: row.id,
      name: row.name,
      priceCents: row.price_cents,
      isActive: row.is_active,
      categoryName: row.category_name,
      sectionId: resolveFreeFireSectionId(row.name, assigned.get(row.id) ?? null, sections),
    });
  }
  return result;
}

function requireRoot(rootCategoryId: number | null): { ok: true; rootId: number } | { ok: false; error: string } {
  if (!rootCategoryId) {
    return {
      ok: false,
      error: 'No se encontró la categoría Free Fire. Créala en Categorías para configurar sus secciones.',
    };
  }
  return { ok: true, rootId: rootCategoryId };
}

export function addFreeFireSection(
  rootCategoryId: number | null,
  title: string,
): { ok: true; section: FreeFireSection } | { ok: false; error: string } {
  const root = requireRoot(rootCategoryId);
  if (!root.ok) return root;

  const raw = title.trim();
  if (raw.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `El nombre de la sección no puede tener más de ${MAX_TITLE_LENGTH} caracteres.` };
  }
  const clean = raw;
  if (clean.length < 2) return { ok: false, error: 'El nombre de la sección es muy corto.' };

  const sections = readFreeFireSections(root.rootId);
  if (sections.length >= MAX_FREE_FIRE_SECTIONS) {
    return { ok: false, error: `Puedes tener hasta ${MAX_FREE_FIRE_SECTIONS} secciones.` };
  }
  if (sections.some((section) => normalize(section.title) === normalize(clean))) {
    return { ok: false, error: 'Ya existe una sección con ese nombre.' };
  }

  const base = slugify(clean) || 'seccion';
  let id = base;
  let counter = 2;
  while (sections.some((section) => section.id === id)) {
    id = `${base}-${counter}`;
    counter += 1;
  }

  const section: FreeFireSection = { id, title: clean };
  writeFreeFireSections(root.rootId, [...sections, section]);
  return { ok: true, section };
}

export function renameFreeFireSection(
  rootCategoryId: number | null,
  sectionId: string,
  title: string,
): { ok: true } | { ok: false; error: string } {
  const root = requireRoot(rootCategoryId);
  if (!root.ok) return root;

  const raw = title.trim();
  if (raw.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `El nombre de la sección no puede tener más de ${MAX_TITLE_LENGTH} caracteres.` };
  }
  const clean = raw;
  if (clean.length < 2) return { ok: false, error: 'El nombre de la sección es muy corto.' };

  const sections = readFreeFireSections(root.rootId);
  const target = sections.find((section) => section.id === sectionId);
  if (!target) return { ok: false, error: 'Esa sección ya no existe.' };
  if (
    sections.some(
      (section) => section.id !== sectionId && normalize(section.title) === normalize(clean),
    )
  ) {
    return { ok: false, error: 'Ya existe otra sección con ese nombre.' };
  }

  writeFreeFireSections(
    root.rootId,
    sections.map((section) => (section.id === sectionId ? { ...section, title: clean } : section)),
  );
  return { ok: true };
}

export function moveFreeFireSection(
  rootCategoryId: number | null,
  sectionId: string,
  direction: 'up' | 'down',
): { ok: true } | { ok: false; error: string } {
  const root = requireRoot(rootCategoryId);
  if (!root.ok) return root;

  const sections = readFreeFireSections(root.rootId);
  const index = sections.findIndex((section) => section.id === sectionId);
  if (index === -1) return { ok: false, error: 'Esa sección ya no existe.' };

  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= sections.length) {
    return { ok: false, error: 'La sección ya está en el extremo.' };
  }

  const next = [...sections];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  writeFreeFireSections(root.rootId, next);
  return { ok: true };
}

export function deleteFreeFireSection(
  rootCategoryId: number | null,
  sectionId: string,
): { ok: true; movedProducts: number } | { ok: false; error: string } {
  const root = requireRoot(rootCategoryId);
  if (!root.ok) return root;

  const sections = readFreeFireSections(root.rootId);
  if (sections.length <= 1) {
    return { ok: false, error: 'Debe quedar al menos una sección en Free Fire.' };
  }
  if (!sections.some((section) => section.id === sectionId)) {
    return { ok: false, error: 'Esa sección ya no existe.' };
  }

  const remaining = sections.filter((section) => section.id !== sectionId);
  // Los productos que estaban en la sección eliminada se reasignan a la
  // sección automática para que sigan visibles en la tienda.
  const db = getDb();
  const rows = db
    .prepare("SELECT key FROM settings WHERE key LIKE 'ffsprod:%' AND value = ?")
    .all(sectionId) as { key: string }[];
  const tx = db.transaction(() => {
    for (const row of rows) {
      const productId = Number(row.key.slice(PRODUCT_SECTION_PREFIX.length));
      const product = db.prepare('SELECT name FROM products WHERE id = ?').get(productId) as
        | { name: string }
        | undefined;
      if (!product) {
        db.prepare('DELETE FROM settings WHERE key = ?').run(row.key);
        continue;
      }
      const fallback = resolveFreeFireSectionId(product.name, null, remaining);
      db.prepare('UPDATE settings SET value = ?, updated_at = ? WHERE key = ?').run(
        fallback,
        new Date().toISOString(),
        row.key,
      );
    }
    writeFreeFireSections(root.rootId, remaining);
  });
  tx();

  return { ok: true, movedProducts: rows.length };
}

/** Asigna (o libera) la sección de un producto concreto. */
export function setProductFreeFireSection(
  rootCategoryId: number | null,
  productId: number,
  sectionId: string | null,
): { ok: true } | { ok: false; error: string } {
  if (!Number.isInteger(productId) || productId <= 0) {
    return { ok: false, error: 'Producto inválido.' };
  }
  const root = requireRoot(rootCategoryId);
  if (!root.ok) return root;

  const sections = readFreeFireSections(root.rootId);
  const key = `${PRODUCT_SECTION_PREFIX}${productId}`;
  if (!sectionId) {
    getDb().prepare('DELETE FROM settings WHERE key = ?').run(key);
    return { ok: true };
  }
  if (!sections.some((section) => section.id === sectionId)) {
    return { ok: false, error: 'La sección elegida no existe.' };
  }
  setSetting(key, sectionId);
  return { ok: true };
}
