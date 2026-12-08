import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import { getDurationLabels } from '@/lib/product-duration';
import type { FreeFireHomeData } from '@/lib/home-freefire';

/**
 * Catálogo de Free Fire en la portada.
 *
 * Solo muestra la categoría principal de Free Fire, sus subcategorías reales
 * (las que existen en la base de datos y tienen productos) y los productos de
 * cada subcategoría. Las demás categorías de la tienda siguen disponibles en
 * /categorias, pero no aparecen dentro de este catálogo.
 */
export default function FreeFireCatalog({ data }: { data: FreeFireHomeData }) {
  const allIds = data.groups.flatMap((group) => group.products.map((product) => product.id));
  const durations = getDurationLabels(allIds);

  return (
    <div className="ns-ffhome">
      <section className="ns-shell mt-6" aria-labelledby="ns-ff-title">
        <div className="ns-ff-head">
          <div className="ns-ff-head-main">
            <span className="ns-ff-badge">
              <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor" aria-hidden="true">
                <path d="M13 2c.5 3-1.2 4.2-2.6 5.6C8.9 9 7.5 10.6 7.5 13a4.5 4.5 0 0 0 9 0c0-1.2-.4-2.3-1-3.2-.4 1-1 1.6-1.8 1.9.6-3.4-.2-7-1.7-9.7Z" />
              </svg>
              Catálogo
            </span>
            <h2 className="ns-ff-title" id="ns-ff-title">
              {data.rootName}
            </h2>
            <p className="ns-ff-sub">
              {data.rootDescription ||
                'Elige tu recarga, pase o membresía. Entrega verificada por el administrador.'}
            </p>
          </div>
          <Link href={`/categoria/${data.rootSlug}`} className="ns-ff-open">
            Ver categoría
            <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        </div>

        {data.groups.length === 0 ? (
          <div className="ns-ff-empty">
            <p>Todavía no hay productos disponibles en {data.rootName}.</p>
            <p className="ns-ff-empty-sub">
              Cuando el administrador agregue productos, aparecerán aquí automáticamente.
            </p>
          </div>
        ) : (
          <>
            {data.groups.some((group) => group.id !== null) ? (
              <nav className="ns-ff-subs" aria-label={`Subcategorías de ${data.rootName}`}>
                {data.groups
                  .filter((group) => group.id !== null)
                  .map((group) => (
                    <Link key={group.id} href={`/categoria/${group.slug}`} className="ns-ff-sub">
                      <span className="ns-ff-sub-media">
                        {group.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={group.imageUrl} alt={group.name} loading="lazy" />
                        ) : (
                          <span className="ns-ff-sub-fallback">
                            {group.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </span>
                      <span className="ns-ff-sub-name">{group.name}</span>
                      <span className="ns-ff-sub-count">{group.products.length}</span>
                    </Link>
                  ))}
              </nav>
            ) : null}

            {data.groups.map((group) => (
              <div key={group.id ?? 'raiz'} className="ns-ff-group">
                <div className="ns-sec-head">
                  <svg viewBox="0 0 24 24" className="ns-sec-ico h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 7h16M4 12h16M4 17h10" />
                  </svg>
                  <h3 className="ns-sec-title">{group.name}</h3>
                  {group.slug ? (
                    <Link href={`/categoria/${group.slug}`} className="ns-sec-link">
                      Ver todo
                    </Link>
                  ) : null}
                </div>
                <div className="ns-ff-grid">
                  {group.products.map((product, index) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      offers={data.offers}
                      variant="shop"
                      index={index}
                      duration={durations.get(product.id) ?? null}
                      backPath="/"
                    />
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
