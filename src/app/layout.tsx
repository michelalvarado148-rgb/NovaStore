import type { Metadata, Viewport } from 'next';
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
import { BRAND, brandName } from '@/lib/brand';

export const metadata: Metadata = {
  applicationName: BRAND.name,
  title: {
    default: `${BRAND.name} · Productos digitales al instante`,
    template: `%s · ${BRAND.name}`,
  },
  description: `${BRAND.name} es tu tienda de productos digitales en Perú: gift cards, streaming, aplicaciones, redes sociales y números virtuales. Paga en soles con Yape, Plin o tarjeta.`,
  keywords: [
    BRAND.name,
    'NEXUS',
    'productos digitales',
    'gift cards',
    'streaming',
    'Perú',
    'Yape',
    'Plin',
  ],
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/icons/icon-192.png'],
  },
  appleWebApp: {
    capable: true,
    title: BRAND.name,
    statusBarStyle: 'black-translucent',
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: BRAND.colors.black,
  colorScheme: 'dark',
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
          <Header storeName={brandName(settings.store_name)} whatsappUrl={whatsappUrl} />
          <main className="flex-1">{children}</main>
          <Footer settings={settings} />
        </div>
        <BottomNav cartCount={cartCount} />
        <FloatingContact whatsappUrl={whatsappUrl} />
      </body>
    </html>
  );
}
