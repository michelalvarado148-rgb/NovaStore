/**
 * Datos de pago propios de cada método de recarga (Yape, Plin y tarjeta).
 *
 * El titular, el número de celular y el QR de cada método se guardan en la
 * tabla `settings`, que se sincroniza con Supabase igual que el resto de la
 * configuración de la tienda. Así los datos sobreviven a reinicios y son los
 * mismos para todos los visitantes, sin tocar las tablas de la tienda.
 *
 * Si un método todavía no tiene QR propio se usa el QR general de la tienda
 * (clave `payment_qr_url`) para no romper la vista actual de «Añadir saldo».
 */
import { getSetting, setSetting } from './catalog';
import { getPaymentQrUrl, isAllowedPaymentQrUrl } from './payment-qr';
import { getRechargeMethods } from './recharge';

export type MethodPaymentCard = {
  code: string;
  name: string;
  holder: string;
  phone: string;
  qrUrl: string;
  hasOwnQr: boolean;
  instructions: string;
};

export const METHOD_PAYMENT_PREFIX = 'paycfg:';

const holderKey = (code: string) => `${METHOD_PAYMENT_PREFIX}${code}:holder`;
const phoneKey = (code: string) => `${METHOD_PAYMENT_PREFIX}${code}:phone`;
const qrKey = (code: string) => `${METHOD_PAYMENT_PREFIX}${code}:qr`;

function ownQrUrl(code: string): string {
  const raw = getSetting(qrKey(code)).trim();
  return raw && isAllowedPaymentQrUrl(raw) ? raw : '';
}

/** Tarjetas de pago que ve el cliente: un titular, un número y un QR por método. */
export function getMethodPaymentCards(): MethodPaymentCard[] {
  const generalQr = getPaymentQrUrl();

  return getRechargeMethods().map((method) => {
    const own = ownQrUrl(method.code);
    return {
      code: method.code,
      name: method.name,
      holder: getSetting(holderKey(method.code)).trim(),
      phone: getSetting(phoneKey(method.code)).trim() || method.account_info.trim(),
      qrUrl: own || generalQr,
      hasOwnQr: own !== '',
      instructions: method.instructions,
    };
  });
}

export function getMethodPaymentCard(code: string): MethodPaymentCard | undefined {
  return getMethodPaymentCards().find((card) => card.code === code);
}

export type MethodPaymentResult =
  | { ok: true; card: MethodPaymentCard }
  | { ok: false; error: string };

/**
 * Guarda titular, número y QR de un método. Solo debe llamarse desde una
 * acción de administrador. Un QR vacío conserva el que ya estaba guardado.
 */
export function saveMethodPayment(input: {
  code: string;
  holder: string;
  phone: string;
  qrUrl: string;
}): MethodPaymentResult {
  const code = input.code.trim();
  const current = getMethodPaymentCard(code);
  if (!current) {
    return { ok: false, error: 'Método de pago no válido.' };
  }

  const holder = input.holder.trim().replace(/\s+/g, ' ').slice(0, 80);
  const phone = input.phone.trim().slice(0, 40);
  const qrUrl = input.qrUrl.trim();

  if (holder.length > 0 && holder.length < 3) {
    return { ok: false, error: 'Escribe el nombre del titular (mínimo 3 caracteres).' };
  }
  if (phone.length > 0 && phone.length < 6) {
    return { ok: false, error: 'Escribe un número de celular válido.' };
  }
  if (qrUrl && !isAllowedPaymentQrUrl(qrUrl)) {
    return {
      ok: false,
      error: 'La imagen del QR debe ser un archivo JPG, PNG o WEBP subido desde este panel.',
    };
  }

  setSetting(holderKey(code), holder);
  setSetting(phoneKey(code), phone);
  if (qrUrl) setSetting(qrKey(code), qrUrl);

  const saved = getMethodPaymentCard(code);
  if (!saved) {
    return { ok: false, error: 'No se pudo guardar la configuración del método.' };
  }
  return { ok: true, card: saved };
}

/** Quita el QR propio del método: vuelve a mostrarse el QR general. */
export function clearMethodQr(code: string): void {
  setSetting(qrKey(code.trim()), '');
}
