import {
  computePricing,
  getActiveOffers,
  getCategories,
  getCategoryDescendantIds,
  getProducts,
  getSettings,
  getSubcategories,
} from './catalog';
import { findFreeFireRootCategoryId } from './freefire-sections';

/**
 * Datos de la portada de NEXUS MARKET.
 *
 * La portada NO lista productos: solo muestra la tarjeta de la categoría Free
 * Fire (con la imagen que el administrador sube en el panel) y sus
 * subcategorías reales. Los productos se ven únicamente dentro de su categoría,
 * así ninguno aparece duplicado «fuera» y «dentro» del catálogo.
 */

export type HomeSubcategory = {
  id: number;
  name: string;
  slug: string;
  /** Imagen subida por el administrador para esa subcategoría. */
  imageUrl: string | null;
  productCount: number;
};

export type FreeFireHomeData = {
  rootId: number;
  rootName: string;
  rootSlug: string;
  /** Imagen personalizada de la categoría subida desde el panel. */
  rootImage: string | null;
  rootDescription: string;
  /** Productos de la categoría y de sus subcategorías (solo para contar). */
  productCount: number;
  minPriceCents: number | null;
  subcategories: HomeSubcategory[];
  /** Imagen del banner superior configurada en el panel (vacío = degradado). */
  bannerImage: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerEyebrow: string;
};

export function getFreeFireHomeData(): FreeFireHomeData | null {
  const rootId = findFreeFireRootCategoryId();
  if (!rootId) return null;

  const categories = getCategories();
  const root = categories.find((category) => category.id === rootId);
  if (!root) return null;

  const settings = getSettings();
  const offers = getActiveOffers();

  const ids = new Set<number>([rootId, ...getCategoryDescendantIds(rootId)]);
  const products = getProducts({ limit: 500 }).filter(
    (product) => product.category_id !== null && ids.has(product.category_id),
  );

  const subcategories: HomeSubcategory[] = getSubcategories(rootId)
    .map((subcategory) => ({
      id: subcategory.id,
      name: subcategory.name,
      slug: subcategory.slug,
      imageUrl: subcategory.image_url,
      productCount: products.filter((product) => product.category_id === subcategory.id).length,
    }))
    .filter((subcategory) => subcategory.productCount > 0);

  const prices = products
    .map((product) => computePricing(product, offers).priceCents)
    .filter((cents) => cents > 0);

  return {
    rootId,
    rootName: root.name,
    rootSlug: root.slug,
    rootImage: root.image_url,
    rootDescription: root.description,
    productCount: products.length,
    minPriceCents: prices.length > 0 ? Math.min(...prices) : null,
    subcategories,
    bannerImage: (settings.hero_banner_image || '').trim(),
    bannerTitle: (settings.hero_title || '').trim() || 'Recargas Free Fire al instante',
    bannerSubtitle:
      (settings.hero_subtitle || '').trim() ||
      'Diamantes, pases y membresías con entrega verificada. Elige tu paquete y recibe tu compra al momento.',
    bannerEyebrow: (settings.store_tagline || '').trim() || 'NEXUS MARKET · RECARGAS FREE FIRE',
  };
}
