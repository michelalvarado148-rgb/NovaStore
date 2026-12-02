/**
 * Utilidades de presentación para la sección de Números virtuales.
 *
 * No guarda nada ni consulta la base de datos: deduce la bandera y el servicio
 * a partir del nombre y la descripción que el administrador ya escribe en cada
 * producto, de modo que los países nuevos funcionen sin tocar el código.
 */

const norm = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s+.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

type Country = {
  /** Nombre que se muestra en la tarjeta. */
  name: string;
  /** Bandera emoji del país. */
  flag: string;
  /** Variantes que pueden aparecer en el nombre del producto. */
  aliases: string[];
};

const COUNTRIES: Country[] = [
  { name: 'Filipinas', flag: '🇵🇭', aliases: ['filipinas', 'philippines', 'ph'] },
  { name: 'Chile', flag: '🇨🇱', aliases: ['chile', 'cl'] },
  { name: 'Colombia', flag: '🇨🇴', aliases: ['colombia', 'co'] },
  { name: 'Perú', flag: '🇵🇪', aliases: ['peru', 'perú', 'pe'] },
  { name: 'México', flag: '🇲🇽', aliases: ['mexico', 'méxico', 'mx'] },
  { name: 'Argentina', flag: '🇦🇷', aliases: ['argentina', 'ar'] },
  { name: 'Brasil', flag: '🇧🇷', aliases: ['brasil', 'brazil', 'br'] },
  { name: 'Ecuador', flag: '🇪🇨', aliases: ['ecuador', 'ec'] },
  { name: 'Bolivia', flag: '🇧🇴', aliases: ['bolivia', 'bo'] },
  { name: 'Venezuela', flag: '🇻🇪', aliases: ['venezuela', 've'] },
  { name: 'Paraguay', flag: '🇵🇾', aliases: ['paraguay', 'py'] },
  { name: 'Uruguay', flag: '🇺🇾', aliases: ['uruguay', 'uy'] },
  { name: 'Guatemala', flag: '🇬🇹', aliases: ['guatemala', 'gt'] },
  { name: 'Honduras', flag: '🇭🇳', aliases: ['honduras', 'hn'] },
  { name: 'El Salvador', flag: '🇸🇻', aliases: ['salvador', 'sv'] },
  { name: 'Nicaragua', flag: '🇳🇮', aliases: ['nicaragua', 'ni'] },
  { name: 'Costa Rica', flag: '🇨🇷', aliases: ['costa rica', 'cr'] },
  { name: 'Panamá', flag: '🇵🇦', aliases: ['panama', 'panamá', 'pa'] },
  { name: 'República Dominicana', flag: '🇩🇴', aliases: ['dominicana', 'republica dominicana', 'do'] },
  { name: 'Puerto Rico', flag: '🇵🇷', aliases: ['puerto rico', 'pr'] },
  { name: 'España', flag: '🇪🇸', aliases: ['espana', 'españa', 'spain', 'es'] },
  { name: 'Estados Unidos', flag: '🇺🇸', aliases: ['estados unidos', 'usa', 'eeuu', 'ee.uu', 'united states', 'us'] },
  { name: 'Canadá', flag: '🇨🇦', aliases: ['canada', 'canadá', 'ca'] },
  { name: 'Reino Unido', flag: '🇬🇧', aliases: ['reino unido', 'inglaterra', 'uk', 'united kingdom', 'gb'] },
  { name: 'India', flag: '🇮🇳', aliases: ['india', 'in'] },
  { name: 'Indonesia', flag: '🇮🇩', aliases: ['indonesia', 'id'] },
  { name: 'Nigeria', flag: '🇳🇬', aliases: ['nigeria', 'ng'] },
  { name: 'Sudáfrica', flag: '🇿🇦', aliases: ['sudafrica', 'south africa', 'za'] },
  { name: 'Egipto', flag: '🇪🇬', aliases: ['egipto', 'egypt', 'eg'] },
  { name: 'Turquía', flag: '🇹🇷', aliases: ['turquia', 'turkey', 'tr'] },
  { name: 'Rusia', flag: '🇷🇺', aliases: ['rusia', 'russia', 'ru'] },
  { name: 'Ucrania', flag: '🇺🇦', aliases: ['ucrania', 'ukraine', 'ua'] },
  { name: 'Alemania', flag: '🇩🇪', aliases: ['alemania', 'germany', 'de'] },
  { name: 'Francia', flag: '🇫🇷', aliases: ['francia', 'france', 'fr'] },
  { name: 'Italia', flag: '🇮🇹', aliases: ['italia', 'italy', 'it'] },
  { name: 'Portugal', flag: '🇵🇹', aliases: ['portugal', 'pt'] },
  { name: 'Países Bajos', flag: '🇳🇱', aliases: ['paises bajos', 'holanda', 'netherlands', 'nl'] },
  { name: 'Polonia', flag: '🇵🇱', aliases: ['polonia', 'poland', 'pl'] },
  { name: 'Rumania', flag: '🇷🇴', aliases: ['rumania', 'romania', 'ro'] },
  { name: 'Vietnam', flag: '🇻🇳', aliases: ['vietnam', 'vn'] },
  { name: 'Tailandia', flag: '🇹🇭', aliases: ['tailandia', 'thailand', 'th'] },
  { name: 'Malasia', flag: '🇲🇾', aliases: ['malasia', 'malaysia', 'my'] },
  { name: 'Singapur', flag: '🇸🇬', aliases: ['singapur', 'singapore', 'sg'] },
  { name: 'Japón', flag: '🇯🇵', aliases: ['japon', 'japón', 'japan', 'jp'] },
  { name: 'China', flag: '🇨🇳', aliases: ['china', 'cn'] },
  { name: 'Australia', flag: '🇦🇺', aliases: ['australia', 'au'] },
  { name: 'Marruecos', flag: '🇲🇦', aliases: ['marruecos', 'morocco', 'ma'] },
  { name: 'Kenia', flag: '🇰🇪', aliases: ['kenia', 'kenya', 'ke'] },
];

const SERVICES: Array<{ name: string; words: string[] }> = [
  { name: 'WhatsApp', words: ['whatsapp', 'wsp', 'wasap'] },
  { name: 'Telegram', words: ['telegram', 'tg'] },
  { name: 'Instagram', words: ['instagram', 'ig'] },
  { name: 'TikTok', words: ['tiktok', 'tik tok'] },
  { name: 'Facebook', words: ['facebook', 'fb'] },
  { name: 'Google', words: ['google', 'gmail'] },
  { name: 'Twitter / X', words: ['twitter', ' x ', 'tweet'] },
  { name: 'Discord', words: ['discord'] },
  { name: 'Uber', words: ['uber'] },
  { name: 'Amazon', words: ['amazon'] },
  { name: 'SMS', words: ['sms', 'codigo', 'otp', 'verificacion'] },
];

export type CountryInfo = {
  /** Nombre del país o, si no se reconoce, el nombre del producto. */
  name: string;
  /** Bandera emoji o cadena vacía si no se reconoce el país. */
  flag: string;
  /** true cuando el país se reconoció por su nombre. */
  detected: boolean;
};

/**
 * Busca el país dentro del nombre del producto. Si el nombre empieza por el
 * país ("Filipinas · WhatsApp") se usa el país; si no, se devuelve el nombre
 * completo del producto como título de la tarjeta.
 */
export function detectCountry(productName: string): CountryInfo {
  const haystack = ` ${norm(productName)} `;
  for (const country of COUNTRIES) {
    for (const alias of country.aliases) {
      const needle = ` ${norm(alias)} `;
      if (haystack.includes(needle)) {
        return { name: country.name, flag: country.flag, detected: true };
      }
    }
  }
  return { name: productName, flag: '', detected: false };
}

/** Servicio del número virtual (WhatsApp, Telegram, SMS…) a partir del texto. */
export function detectService(name: string, description = ''): string | null {
  const haystack = ` ${norm(`${name} ${description}`)} `;
  for (const service of SERVICES) {
    if (service.words.some((word) => haystack.includes(norm(word)))) return service.name;
  }
  return null;
}

/** Texto corto de disponibilidad usado en la tarjeta y en el resumen. */
export function stockLabel(stock: number | null): string {
  if (stock === null) return 'Disponible';
  if (stock <= 0) return 'Agotado';
  if (stock === 1) return '1 disponible';
  return `${stock} disponibles`;
}
