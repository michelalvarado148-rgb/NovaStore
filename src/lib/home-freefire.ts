import {
  getActiveOffers,
  getCategories,
  getCategoryDescendantIds,
  getProducts,
  getSettings,
  getSubcategories,
  type Offer,
  type Product,
} from './catalog';
import { findFreeFireRootCategoryId } from './freefire-sections';

/**
 * Datos de la portada de NOVASTORE.
 *
 * La página principal muestra únicamente el catálogo real de Free Fire: su
 * categoría principal, sus subcategorías existentes (las que tienen productos)
 * y los productos de cada una. No se inventan categorías: si una subcategoría
 * no existe en la base de datos, no aparece.
 */

export type FreeFireHomeGroup = {
  /** id de la subcategoría real; null cuando agrupa productos de la raíz. */
  id: number | null;
  name: string;
  slug: string | null;
  imageUrl: string | null;
  products: Product[];
};

export type FreeFireHomeData = {
  rootId: number;
  rootName: string;
  rootSlug: string;
  rootImage: string | null;
  rootDescription: string;
  groups: FreeFireHomeGroup[];
  productCount: number;
  /** Imagen del banner superior configurada en el panel (vacío = degradado). */
  bannerImage: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerEyebrow: string;
  offers: Offer[];
};

export function getFreeFireHomeData(): FreeFireHomeData | null {
  const rootId = findFreeFireRootCategoryId();
  if (!rootId) return null;

  const categories = getCategories();
  const root = categories.find((category) => category.id === rootId);
  if (!root) return null;

  const settings = getSettings();
  const offers = getActiveOffers();

  const descendants = getCategoryDescendantIds(rootId);
  const ids = new Set<number>([rootId, ...descendants]);
  const products = getProducts({ limit: 500 }).filter(
    (product) => product.category_id !== null && ids.has(product.category_id),
  );

  const subcategories = getSubcategories(rootId);
  const groups: FreeFireHomeGroup[] = [];

  for (const subcategory of subcategories) {
    const items = products.filter((product) => product.category_id === subcategory.id);
    if (items.length === 0) continue;
    groups.push({
      id: subcategory.id,
      name: subcategory.name,
      slug: subcategory.slug,
      imageUrl: subcategory.image_url,
      products: items,
    });
  }

  const direct = products.filter((product) => product.category_id === rootId);
  if (direct.length > 0) {
    groups.unshift({
      id: null,
      name: groups.length > 0 ? `${root.name} · todos` : root.name,
      slug: root.slug,
      imageUrl: root.image_url,
      products: direct,
    });
  }

  return {
    rootId,
    rootName: root.name,
    rootSlug: root.slug,
    rootImage: root.image_url,
    rootDescription: root.description,
    groups,
    productCount: products.length,
    bannerImage: (settings.hero_banner_image || '').trim(),
    bannerTitle: (settings.hero_title || '').trim() || 'Recargas Free Fire al instante',
    bannerSubtitle:
      (settings.hero_subtitle || '').trim() ||
      'Diamantes, pases y membresías con entrega verificada. Elige tu paquete y recibe tu compra al momento.',
    bannerEyebrow: (settings.store_tagline || '').trim() || 'NOVASTORE · RECARGAS FREE FIRE',
    offers,
  };
}
