import type { Metadata } from 'next';
import './globals.css';
import './novastore.css';
import './brand.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import BottomNav from '@/components/BottomNav';
import FloatingContact from '@/components/FloatingContact';
import BrandSplash from '@/components/BrandSplash';
import { getSettings } from '@/lib/catalog';
import { getCartCount } from '@/lib/cart';

export const metadata: Metadata = {
  title: {
    default: 'NEXUS MARKET · Productos digitales al instante',
    template: '%s · NEXUS MARKET',
  },
  description:
    'NEXUS MARKET es tu tienda de productos digitales en Perú: gift cards, streaming, aplicaciones, redes sociales y números virtuales. Paga en soles con Yape, Plin o tarjeta.',
  keywords: [
    'NEXUS MARKET',
    'productos digitales',
    'gift cards',
    'streaming',
    'Perú',
    'Yape',
    'Plin',
  ],
  robots: { index: true, follow: true },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = getSettings();
  const cartCount = await getCartCount();
  const whatsappNumber = (settings.whatsapp_number || settings.contact_phone || '').replace(/[^\d]/g, '');
  const whatsappUrl = settings.whatsapp_url || (whatsappNumber ? `https://wa.me/${whatsappNumber}` : '');
  return (
    <html lang="es">
      <body>
        <BrandSplash />
        <div className="flex min-h-screen flex-col pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:pb-24">
          <Header storeName={settings.store_name || 'NEXUS MARKET'} whatsappUrl={whatsappUrl} />
          <main className="flex-1">{children}</main>
          <Footer settings={settings} />
        </div>
        <BottomNav cartCount={cartCount} />
        <FloatingContact whatsappUrl={whatsappUrl} />
      </body>
    </html>
  );
}
