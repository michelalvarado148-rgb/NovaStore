/**
 * Identidad de marca de NEXUS MARKET.
 *
 * Un único lugar para el nombre, el eslogan, las imágenes y los colores de la
 * marca. Cualquier componente que muestre la marca importa de aquí, así un
 * cambio de identidad no obliga a tocar cada pantalla.
 *
 * Paleta oficial (tomada del logo): negro profundo, morado neón y plateado.
 */
export const BRAND = {
  name: 'NEXUS MARKET',
  /** Nombre corto para espacios reducidos (iconos, notificaciones, PWA). */
  shortName: 'NEXUS',
  tagline: 'Tu tienda digital de confianza',
  taglineAlt: 'Productos digitales al instante',
  /** Emblema de la marca (corona) en distintos tamaños. */
  mark: '/brand/nexus-mark-192.png',
  markLarge: '/brand/nexus-mark-256.png',
  /** Logo completo original enviado por el propietario. */
  logo: '/brand/nexus-market-logo.png',
  colors: {
    black: '#05030a',
    surface: '#0b0714',
    neon: '#a855f7',
    neonSoft: '#c084fc',
    silver: '#d9dbe6',
  },
} as const;

/** Nombres anteriores de la tienda que pueden seguir guardados en la base. */
const LEGACY_NAME = /nova\s*-?\s*(store|estore)/i;

/**
 * Devuelve el nombre de marca visible.
 *
 * La configuración guardada en Supabase puede contener el nombre anterior
 * («NOVASTORE», «Nova Estore»). Se normaliza al leerla para que toda la
 * interfaz muestre NEXUS MARKET sin modificar ni reescribir esos registros.
 */
export function brandName(value?: string | null): string {
  const raw = (value ?? '').trim();
  if (!raw) return BRAND.name;
  return LEGACY_NAME.test(raw) ? BRAND.name : raw;
}

/** Indica si un texto corresponde al nombre de marca actual. */
export function isBrandName(value?: string | null): boolean {
  const raw = (value ?? '').trim().replace(/\s+/g, ' ');
  return raw.toUpperCase() === BRAND.name;
}

/**
 * Sustituye menciones antiguas de la marca («NovaStore», «NOVA ESTORE»…) por el
 * nombre actual. Se aplica solo a textos de configuración al leerlos, de modo
 * que la base de datos y las URL guardadas quedan intactas.
 */
export function brandText(value: string): string {
  return value.replace(/nova\s*-?\s*(?:store|estore)/gi, BRAND.name);
}
