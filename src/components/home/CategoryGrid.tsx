import Link from 'next/link';
import type { Category } from '@/lib/catalog';

/**
 * Cuadrícula compacta de categorías de la portada.
 *
 * Los accesos son visuales: cada tarjeta enlaza a la categoría real que ya
 * existe en la base de datos (nunca crea ni duplica categorías). Si una
 * categoría no está publicada todavía, la tarjeta lleva al listado general.
 */
type Tile = {
  key: string;
  name: string;
  sub: string;
  href: string;
  image?: string | null;
  icon: React.ReactNode;
  alt?: boolean;
};

const icoProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const ICONS = {
  numbers: (
    <svg viewBox="0 0 24 24" className="h-[1.15rem] w-[1.15rem]" {...icoProps}>
      <rect x="3" y="6" width="18" height="12" rx="2.4" />
      <path d="M7 10v4M10.5 10v4M14 10v4M17.5 10v4" />
    </svg>
  ),
  boost: (
    <svg viewBox="0 0 24 24" className="h-[1.15rem] w-[1.15rem]" {...icoProps}>
      <path d="M4 17.5 9 12l3.5 3.5L20 7" />
      <path d="M15 7h5v5" />
    </svg>
  ),
  streaming: (
    <svg viewBox="0 0 24 24" className="h-[1.15rem] w-[1.15rem]" {...icoProps}>
      <rect x="3" y="5" width="18" height="12" rx="2.4" />
      <path d="m10 9 4 2.4-4 2.4V9Z" />
      <path d="M8 20h8" />
    </svg>
  ),
  services: (
    <svg viewBox="0 0 24 24" className="h-[1.15rem] w-[1.15rem]" {...icoProps}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
      <path d="M17 13.5v7M13.5 17h7" />
    </svg>
  ),
  more: (
    <svg viewBox="0 0 24 24" className="h-[1.15rem] w-[1.15rem]" {...icoProps}>
      <path d="M4 7h16M4 12h16M4 17h10" />
    </svg>
  ),
};

export default function CategoryGrid({ categories }: { categories: Category[] }) {
  const used = new Set<number | string>();
  const pick = (patterns: RegExp[]) => {
    const found = categories.find(
      (category) => !used.has(category.id) && patterns.some((re) => re.test(category.slug) || re.test(category.name)),
    );
    if (found) used.add(found.id);
    return found ?? null;
  };

  const numbers = pick([/numer/i, /virtual/i]);
  const boost = pick([/social/i, /boost/i, /redes/i]);
  const streaming = pick([/stream/i, /software/i]);
  const services = pick([/servicio/i, /digital/i, /aplic/i]);

  const tiles: Tile[] = [
    {
      key: 'numeros',
      name: 'Números virtuales',
      sub: 'SMS y WhatsApp',
      href: numbers ? `/categoria/${numbers.slug}` : '/categorias',
      image: numbers?.image_url ?? null,
      icon: ICONS.numbers,
    },
    {
      key: 'social',
      name: 'Social boost',
      sub: 'Seguidores y likes',
      href: boost ? `/categoria/${boost.slug}` : '/categorias',
      image: boost?.image_url ?? null,
      icon: ICONS.boost,
    },
    {
      key: 'streaming',
      name: 'Streaming y software',
      sub: 'Cuentas y licencias',
      href: streaming ? `/categoria/${streaming.slug}` : '/categorias',
      image: streaming?.image_url ?? null,
      icon: ICONS.streaming,
    },
    {
      key: 'servicios',
      name: 'Servicios digitales',
      sub: 'Recargas y más',
      href: services ? `/categoria/${services.slug}` : '/categorias',
      image: services?.image_url ?? null,
      icon: ICONS.services,
    },
    {
      key: 'mas',
      name: 'Más categorías',
      sub: 'Ver todas',
      href: '/categorias',
      icon: ICONS.more,
      alt: true,
    },
  ];

  return (
    <div className="ns-cat2">
      {tiles.map((tile) => (
        <Link key={tile.key} href={tile.href} className={`ns-cat2-tile ${tile.alt ? 'is-alt' : ''}`}>
          <span className="ns-cat2-thumb">
            {tile.image ? <img src={tile.image} alt="" loading="lazy" /> : tile.icon}
          </span>
          <span className="ns-cat2-body">
            <span className="ns-cat2-name">{tile.name}</span>
            <span className="ns-cat2-sub">{tile.sub}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
