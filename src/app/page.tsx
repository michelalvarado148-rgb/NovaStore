import Link from 'next/link';
import FreeFireCatalog from '@/components/home/FreeFireCatalog';
import WhatsAppBanner from '@/components/home/WhatsAppBanner';
import MaintenanceScreen from '@/components/MaintenanceScreen';
import { isStoreClosed } from '@/lib/maintenance';
import { getFreeFireHomeData } from '@/lib/home-freefire';
import { getRecentPurchases, getSettings } from '@/lib/catalog';
import { maskName, timeAgo } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Inicio' };

export default async function HomePage() {
  if (await isStoreClosed()) return <MaintenanceScreen />;

  const settings = getSettings();
  const data = getFreeFireHomeData();
  const recent = getRecentPurchases(4);
  const whatsappChannel = settings.whatsapp_url || '';

  const heroTitle = data?.bannerTitle ?? 'NOVASTORE · TIENDA DIGITAL';
  const heroSubtitle =
    data?.bannerSubtitle ??
    'Tu tienda de productos digitales con entrega verificada por el administrador.';
  const heroEyebrow = data?.bannerEyebrow ?? 'NOVASTORE';
  const heroImage = data?.bannerImage ?? '';
  const heroHref = data ? `/categoria/${data.rootSlug}` : '/categorias';
  const heroCta = data ? `Ver ${data.rootName}` : 'Ver categorías';

  return (
    <div className="ns-home">
      <div className="ns-shell pt-3">
        <section className="ns-hero2" aria-label="Banner principal">
          {heroImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="ns-hero2-img" src={heroImage} alt="" loading="eager" />
          ) : null}
          <span className="ns-hero2-glow" aria-hidden="true" />
          <div className="ns-hero2-body">
            <span className="ns-hero2-eyebrow">{heroEyebrow}</span>
            <h1 className="ns-hero2-title">{heroTitle}</h1>
            <p className="ns-hero2-sub">{heroSubtitle}</p>
            <div className="ns-hero2-actions">
              <Link href={heroHref} className="ns-banner-cta">
                {heroCta}
                <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
              <Link href="/cuenta/saldo" className="ns-hero2-ghost">
                Añadir saldo
              </Link>
            </div>
          </div>
        </section>
      </div>

      <WhatsAppBanner href={whatsappChannel} />

      {data ? (
        <FreeFireCatalog data={data} />
      ) : (
        <section className="ns-shell mt-6">
          <div className="ns-ff-empty">
            <p>Todavía no hay una categoría de Free Fire con productos publicados.</p>
            <p className="ns-ff-empty-sub">
              Cuando el administrador la cree y agregue productos, aparecerá aquí automáticamente.
            </p>
            <Link href="/categorias" className="ns-btn ns-btn-primary mt-3 inline-flex">
              Ver todas las categorías
            </Link>
          </div>
        </section>
      )}

      <section className="ns-shell mt-6">
        <div className="ns-benefits">
          <div className="ns-benefit">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7.5V12l3 2" />
            </svg>
            <span>Entrega manual</span>
          </div>
          <div className="ns-benefit">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3 5 6v6c0 4.2 2.9 7.4 7 9 4.1-1.6 7-4.8 7-9V6l-7-3Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <span>Compra segura</span>
          </div>
          <div className="ns-benefit">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 13v-1a8 8 0 0 1 16 0v1" />
              <rect x="2.5" y="13" width="4" height="6" rx="1.6" />
              <rect x="17.5" y="13" width="4" height="6" rx="1.6" />
              <path d="M19.5 19v.5a2.5 2.5 0 0 1-2.5 2.5h-2" />
            </svg>
            <span>Soporte 24/7</span>
          </div>
        </div>
      </section>

      {recent.length > 0 ? (
        <section className="ns-shell mt-6">
          <div className="ns-panel">
            <div className="flex items-center justify-between gap-2">
              <h2 className="ns-panel-title">Compras recientes</h2>
              <span className="ns-panel-sub">En tiempo real</span>
            </div>
            <div className="ns-list">
              {recent.map((purchase) => (
                <div className="ns-list-item" key={`${purchase.order_number}-${purchase.product_name}`}>
                  <span className="ns-avatar">{maskName(purchase.buyer).slice(0, 2).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.76rem] font-semibold text-white">{purchase.product_name}</p>
                    <p className="text-[0.66rem] text-[#8a9bb0]">
                      {maskName(purchase.buyer)} · Pedido #{purchase.order_number}
                    </p>
                  </div>
                  <span className="text-[0.62rem] text-[#5f7d99]">{timeAgo(purchase.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="ns-shell mt-6">
        <div className="ns-cta">
          <h2>¿Necesitas ayuda con tu compra?</h2>
          <p>Escríbenos y te respondemos lo antes posible. También puedes revisar tus pedidos en cualquier momento.</p>
          <div className="ns-cta-actions">
            <Link href="/contacto" className="ns-btn ns-btn-primary">
              Contactar ahora
            </Link>
            <Link href="/cuenta/soporte" className="ns-btn ns-btn-ghost">
              Chat de soporte
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
