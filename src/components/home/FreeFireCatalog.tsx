import Link from 'next/link';
import { formatPEN } from '@/lib/format';
import type { FreeFireHomeData } from '@/lib/home-freefire';

/**
 * Portada de NEXUS MARKET.
 *
 * Muestra la tarjeta de la categoría Free Fire (con la imagen que el
 * administrador sube en el panel) y sus subcategorías reales. No lista
 * productos: cada producto se ve únicamente dentro de su categoría, así que
 * nada aparece duplicado fuera del catálogo.
 */

function initials(name: string) {
  const clean = name.trim();
  if (!clean) return '★';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function FreeFireCatalog({ data }: { data: FreeFireHomeData }) {
  const categoryHref = `/categoria/${data.rootSlug}`;
  const subCount = data.subcategories.length;

  return (
    <section className="ns-shell mt-6 ns-ffcat" aria-labelledby="ns-ffcat-title">
      <article className="ns-ffcat-card">
        <div className="ns-ffcat-media" aria-hidden="true">
          {data.rootImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.rootImage} alt="" loading="eager" />
          ) : (
            <span className="ns-ffcat-fallback">{initials(data.rootName)}</span>
          )}
        </div>
        <span className="ns-ffcat-veil" aria-hidden="true" />
        <div className="ns-ffcat-body">
          <span className="ns-ffcat-badge">🔥 Catálogo</span>
          <h2 className="ns-ffcat-title" id="ns-ffcat-title">
            {data.rootName}
          </h2>
          <p className="ns-ffcat-desc">
            {data.rootDescription ||
              'Elige tu subcategoría y compra con entrega verificada por el administrador.'}
          </p>
          <div className="ns-ffcat-meta">
            <span className="ns-ffcat-chip">
              {data.productCount} {data.productCount === 1 ? 'producto' : 'productos'}
            </span>
            {subCount > 0 ? (
              <span className="ns-ffcat-chip">
                {subCount} {subCount === 1 ? 'subcategoría' : 'subcategorías'}
              </span>
            ) : null}
            {data.minPriceCents !== null ? (
              <span className="ns-ffcat-chip">Desde {formatPEN(data.minPriceCents)}</span>
            ) : null}
          </div>
          <Link href={categoryHref} className="ns-ffcat-cta">
            Ver categoría
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        </div>
      </article>

      {subCount > 0 ? (
        <div className="ns-ffcat-subs">
          <div className="ns-sec-head">
            <h3 className="ns-sec-title">Explora por categoría</h3>
            <Link href={categoryHref} className="ns-sec-link">
              Ver todo
            </Link>
          </div>
          <div className="ns-ffcat-grid">
            {data.subcategories.map((subcategory) => (
              <Link
                key={subcategory.id}
                href={`/categoria/${subcategory.slug}`}
                className="ns-ffcat-sub"
              >
                <span className="ns-ffcat-sub-media">
                  {subcategory.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={subcategory.imageUrl} alt="" loading="lazy" />
                  ) : (
                    <span className="ns-ffcat-sub-fallback">{initials(subcategory.name)}</span>
                  )}
                </span>
                <span className="ns-ffcat-sub-name">{subcategory.name}</span>
                <span className="ns-ffcat-sub-count">
                  {subcategory.productCount}{' '}
                  {subcategory.productCount === 1 ? 'producto' : 'productos'}
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {data.productCount === 0 ? (
        <div className="ns-ff-empty mt-4">
          <p>Esta categoría todavía no tiene productos publicados.</p>
          <p className="ns-ff-empty-sub">
            Cuando el administrador agregue productos aparecerán aquí automáticamente.
          </p>
        </div>
      ) : null}
    </section>
  );
}
