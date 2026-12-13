import Link from 'next/link';
import { randomUUID } from 'node:crypto';
import { requireUser } from '@/lib/auth';
import { getCart } from '@/lib/cart';
import { getPaymentMethods, getSettings } from '@/lib/catalog';
import { formatPEN } from '@/lib/format';
import CheckoutPayment from '@/components/CheckoutPayment';
import CheckoutForm from '@/components/CheckoutForm';
import ProductDurationBadge from '@/components/ProductDurationBadge';
import ConfirmOrderButton from '@/components/ConfirmOrderButton';
import { getActiveNotices, toPublicNotice } from '@/lib/product-notice';
import { freeFireDefaults, getSavedFreeFireId, withFreeFireNotices } from '@/lib/freefire';
import MaintenanceScreen from '@/components/MaintenanceScreen';
import { isStoreClosed } from '@/lib/maintenance';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Confirmar pedido' };

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await isStoreClosed()) return <MaintenanceScreen />;

  const user = await requireUser('/checkout');
  const { error } = await searchParams;
  const cart = await getCart();
  // El checkout cobra únicamente con el saldo NEXUS MARKET: no hay métodos externos
  // ni comprobante. Las recargas (Yape, Plin, tarjeta) siguen en «Añadir saldo».
  const saldoMethod =
    getPaymentMethods(true).find((method) => method.code === 'saldo') ?? null;
  const canPayWithBalance = Boolean(saldoMethod) && user.balance_cents >= cart.subtotal_cents;
  const settings = getSettings();
  const idempotencyKey = randomUUID();

  // Avisos y requisitos configurados para los productos del carrito. Los
  // productos de Free Fire siempre piden el ID de jugador (campo obligatorio).
  const notices = Array.from(
    withFreeFireNotices(getActiveNotices(cart.lines.map((line) => line.product_id)), cart.lines).entries(),
  ).map(([productId, config]) => {
    const line = cart.lines.find((item) => item.product_id === productId);
    return toPublicNotice(productId, line?.name ?? 'Producto', config);
  });
  const noticeDefaults = freeFireDefaults(notices, getSavedFreeFireId(user.id));

  if (cart.lines.length === 0) {
    return (
      <div className="shell py-16 text-center">
        <h1 className="text-2xl font-black">Tu carrito está vacío</h1>
        <p className="muted mt-2 text-sm">Agrega productos antes de confirmar un pedido.</p>
        <Link href="/productos" className="btn btn-primary mt-5">Ir al catálogo</Link>
      </div>
    );
  }

  return (
    <div className="shell py-8">
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Confirmar pedido</h1>
      <p className="muted mt-1 text-sm">
        Completa tus datos y confirma el pedido con tu saldo NEXUS MARKET: se descuenta al instante, sin
        comprobante ni pago adicional.
      </p>

      {error ? (
        <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {decodeURIComponent(error)}
        </div>
      ) : null}

      <CheckoutForm
        notices={notices}
        defaultValues={noticeDefaults}
        className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]"
      >
        <input type="hidden" name="idempotency_key" value={idempotencyKey} />

        <div className="space-y-4">
          <section className="panel p-5">
            <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-purple-200">
              1. Datos de contacto
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="contact_email" className="label">Correo electrónico</label>
                <input
                  id="contact_email"
                  name="contact_email"
                  type="email"
                  required
                  defaultValue={user.email}
                  className="input"
                  placeholder="tucorreo@ejemplo.com"
                />
              </div>
              <div>
                <label htmlFor="contact_phone" className="label">Teléfono / WhatsApp</label>
                <input
                  id="contact_phone"
                  name="contact_phone"
                  type="tel"
                  required
                  defaultValue={user.phone ?? ''}
                  className="input"
                  placeholder="9XX XXX XXX"
                />
              </div>
            </div>
            <div className="mt-3">
              <label htmlFor="customer_note" className="label">Nota para el vendedor (opcional)</label>
              <textarea
                id="customer_note"
                name="customer_note"
                rows={2}
                maxLength={500}
                className="textarea"
                placeholder="Ej.: mi usuario de la plataforma es..."
              />
            </div>
          </section>

          <CheckoutPayment
            method={saldoMethod}
            balanceCents={user.balance_cents}
            totalCents={cart.subtotal_cents}
          />
        </div>

        <aside className="panel h-fit p-5">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-purple-200">
            Tu pedido
          </h2>
          <ul className="mt-3 space-y-2">
            {cart.lines.map((line) => (
              <li key={line.item_id} className="flex items-start justify-between gap-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate text-slate-200">{line.name}</span>
                  <span className="text-xs text-slate-500">
                    {line.variant_name ? `${line.variant_name} · ` : ''}x{line.quantity}
                  </span>
                  {line.duration ? (
                    <span className="block pt-1">
                      <ProductDurationBadge label={line.duration} />
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 font-semibold text-white">
                  {formatPEN(line.line_total_cents)}
                </span>
              </li>
            ))}
          </ul>
          <div className="divider my-3" />
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-400">
              <span>Subtotal</span>
              <span>{formatPEN(cart.subtotal_cents)}</span>
            </div>
            {cart.savings_cents > 0 ? (
              <div className="flex justify-between text-emerald-300">
                <span>Ahorro</span>
                <span>-{formatPEN(cart.savings_cents)}</span>
              </div>
            ) : null}
            <div className="flex items-baseline justify-between pt-1">
              <span className="font-bold text-white">Total a pagar</span>
              <span className="text-xl font-black text-white">{formatPEN(cart.subtotal_cents)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-400">
              <span>Tu saldo disponible</span>
              <span className="font-semibold text-slate-200">{formatPEN(user.balance_cents)}</span>
            </div>
          </div>

          {notices.length > 0 ? (
            <p className="mt-4 rounded-lg border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-[0.7rem] font-semibold text-purple-100">
              📋 Este pedido tiene {notices.length === 1 ? 'un aviso' : `${notices.length} avisos`} que
              debes leer antes de confirmar.
            </p>
          ) : null}

          <ConfirmOrderButton disabled={!canPayWithBalance} />
          <Link href="/carrito" className="btn btn-ghost mt-2 w-full">Volver al carrito</Link>
          <Link href="/cuenta/saldo" className="btn btn-ghost mt-2 w-full">Añadir saldo</Link>

          <p className="mt-3 text-[0.7rem] leading-relaxed text-slate-500">
            El pedido se cobra y registra al instante con tu saldo NEXUS MARKET. Si no tienes saldo
            suficiente, recárgalo en{' '}
            <strong className="text-slate-300">Añadir saldo</strong> y vuelve para confirmar.
            Soporte: {settings.contact_email || 'contacto de la tienda'}.
          </p>
        </aside>
      </CheckoutForm>
    </div>
  );
}
