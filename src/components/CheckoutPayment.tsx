'use client';

import Link from 'next/link';
import { formatPEN } from '@/lib/format';

export type CheckoutMethod = {
  id: number;
  code: string;
  name: string;
  description?: string;
  account_info?: string;
  instructions?: string;
};

const SALDO_CODE = 'saldo';

/**
 * Método de pago del checkout.
 *
 * El único método disponible es el saldo NEXUS MARKET: se descuenta al confirmar y
 * no se solicita comprobante. Sin saldo suficiente la compra queda bloqueada y
 * se ofrece el acceso directo a recargar.
 */
export default function CheckoutPayment({
  method,
  balanceCents,
  totalCents,
}: {
  method: CheckoutMethod | null;
  balanceCents: number;
  totalCents: number;
}) {
  const canPayWithBalance = Boolean(method) && balanceCents >= totalCents;
  const remainingCents = Math.max(0, balanceCents - totalCents);

  return (
    <>
      <section className="panel p-5">
        <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-purple-200">
          2. Método de pago
        </h2>
        <div className="mt-4 space-y-2.5">
          {method ? (
            <>
              <label
                className={`flex items-start gap-3 rounded-xl border border-purple-500/20 bg-black/30 p-3 transition has-checked:border-fuchsia-400/80 has-checked:bg-fuchsia-500/10 ${
                  canPayWithBalance
                    ? 'cursor-pointer hover:border-purple-400/60'
                    : 'cursor-not-allowed opacity-80'
                }`}
              >
                <input
                  type="radio"
                  name="payment_method"
                  value={SALDO_CODE}
                  defaultChecked={canPayWithBalance}
                  disabled={!canPayWithBalance}
                  className="mt-1 h-4 w-4 accent-fuchsia-500"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="block text-sm font-bold text-white">{method.name}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[0.7rem] font-semibold ${
                        canPayWithBalance
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                      }`}
                    >
                      Saldo: {formatPEN(balanceCents)}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-400">{method.description}</span>
                  <span className="mt-1 block text-xs text-slate-400">
                    Se descuenta automáticamente al confirmar. No necesitas comprobante.
                  </span>
                </span>
              </label>

              {!canPayWithBalance ? (
                <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs font-semibold text-amber-200">
                  No tienes saldo suficiente para realizar esta compra. Recarga tu saldo para
                  continuar
                  <Link
                    href="/cuenta/saldo"
                    className="mt-1.5 block font-bold text-fuchsia-300 underline decoration-fuchsia-400/50 underline-offset-2"
                  >
                    Ir a Añadir saldo
                  </Link>
                </p>
              ) : null}
            </>
          ) : (
            <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
              El pago con saldo no está habilitado. Contacta al administrador de la tienda.
            </p>
          )}
        </div>
      </section>

      <section className="panel p-5">
        <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-purple-200">
          3. Pago con saldo NEXUS MARKET
        </h2>
        <p className="muted mt-1 text-xs">
          El importe se descuenta de tu saldo en el momento de confirmar. No se solicita
          comprobante ni pago adicional.
        </p>
        <dl className="mt-4 grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-purple-500/20 bg-black/30 p-3">
            <dt className="text-[0.7rem] uppercase tracking-[0.12em] text-slate-400">
              Saldo disponible
            </dt>
            <dd className="mt-1 text-sm font-bold text-white">{formatPEN(balanceCents)}</dd>
          </div>
          <div className="rounded-xl border border-purple-500/20 bg-black/30 p-3">
            <dt className="text-[0.7rem] uppercase tracking-[0.12em] text-slate-400">
              Total a descontar
            </dt>
            <dd className="mt-1 text-sm font-bold text-fuchsia-300">-{formatPEN(totalCents)}</dd>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
            <dt className="text-[0.7rem] uppercase tracking-[0.12em] text-slate-400">
              Saldo restante
            </dt>
            <dd className="mt-1 text-sm font-bold text-emerald-300">{formatPEN(remainingCents)}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
