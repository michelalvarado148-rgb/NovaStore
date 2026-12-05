import { notFound, redirect } from 'next/navigation';
import { getProductBySlug } from '@/lib/catalog';

/**
 * La ficha antigua de producto ya no se usa: toda la información y la compra
 * viven en el catálogo actualizado. Esta ruta solo redirige a la categoría del
 * producto para que ningún enlace guardado abra el diseño anterior.
 */
export const dynamic = 'force-dynamic';

export default async function LegacyProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const target = product.category_slug ? `/categoria/${product.category_slug}` : '/productos';
  redirect(target);
}
