'use client';

import { useState } from 'react';
import { formatPEN } from '@/lib/format';

/**
 * Tarjeta de pago PLIN del checkout.
 *
 * Muestra el número de pago y el titular configurados por el administrador
 * (settings `paycfg:plin:phone` / `paycfg:plin:holder`, con el número de la
 * cuenta como respaldo), un botón para copiar el número, la alerta naranja de
 * seguridad y las instrucciones breves. No procesa pagos: el pedido queda
 * pendiente hasta que el administrador verifica el comprobante.
 */
const ALERT_TEXT =
  '¡IMPORTANTE! REALIZA TU PAGO ÚNICAMENTE POR PLIN. Verifica el número y el nombre del titular antes de transferir. NO ENVÍES DINERO POR YAPE. NEXUS MARKET no garantiza la recuperación ni realizará reembolsos automáticos por transferencias enviadas al medio de pago incorrecto.';

const STEPS = [
  'Copia el número.',
  'Envía el importe exacto por PLIN.',
  'Adjunta tu comprobante.',
  'Espera la verificación.',
];

export default function PlinPayCard({
  holder,
  phone,
  amountCents,
}: {
  holder: string;
  phone: string;
  amountCents: number;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  async function copyNumber() {
    if (!phone) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(phone);
      } else {
        const area = document.createElement('textarea');
        area.value = phone;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopied(true);
      setCopyError('');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopyError('No se pudo copiar automáticamente. Mantén pulsado el número para copiarlo.');
    }
  }

  return (
    <section
      aria-labelledby="plin-card-title"
      className="mt-3 overflow-hidden rounded-2xl border border-purple-500/40 bg-[#0a0612] bg-[radial-gradient(circle_at_top_right,rgba(168,85,247,0.22),transparent_62%)] shadow-[0_0_30px_-14px_rgba(168,85,247,0.9)]"
    >
      <header className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-purple-500/15 text-sm font-black text-fuchsia-300">
            P
          </span>
          <div className="min-w-0">
            <p id="plin-card-title" className="truncate text-sm font-black text-white">
              Paga con PLIN
            </p>
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-purple-300">
              Número de pago
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-fuchsia-400/40 bg-fuchsia-500/10 px-2.5 py-1 text-[0.6rem] font-black uppercase tracking-wide text-fuchsia-200">
          Solo PLIN
        </span>
      </header>

      <div className="space-y-3 px-4 py-4">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-purple-500/30 bg-black/45 px-3 py-2.5">
          <span className="min-w-0 break-all font-mono text-base font-black tracking-wide text-white sm:text-lg">
            {phone || 'Sin configurar'}
          </span>
          <button
            type="button"
            onClick={copyNumber}
            disabled={!phone}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-[0.7rem] font-black uppercase tracking-wide transition ${
              copied
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-fuchsia-500/20 text-fuchsia-200 hover:bg-fuchsia-500/30 disabled:cursor-not-allowed disabled:opacity-50'
            }`}
          >
            {copied ? '✓ Copiado' : 'Copiar'}
          </button>
        </div>

        <dl className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2">
            <dt className="text-[0.6rem] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Titular
            </dt>
            <dd className="mt-0.5 truncate text-sm font-bold text-white">{holder || 'Por confirmar'}</dd>
          </div>
          <div className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2">
            <dt className="text-[0.6rem] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Importe exacto
            </dt>
            <dd className="mt-0.5 text-sm font-black text-fuchsia-300">{formatPEN(amountCents)}</dd>
          </div>
        </dl>

        <div
          role="alert"
          className="rounded-xl border border-orange-500/60 bg-orange-500/10 px-3 py-2.5 shadow-[0_0_22px_-16px_rgba(249,115,22,0.9)]"
        >
          <p className="text-[0.62rem] font-black uppercase tracking-[0.14em] text-orange-300">
            Aviso importante
          </p>
          <p className="mt-1 text-[0.72rem] font-semibold leading-relaxed text-orange-100">
            {ALERT_TEXT}
          </p>
        </div>

        <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {STEPS.map((step, index) => (
            <li
              key={step}
              className="flex items-center gap-1.5 rounded-lg border border-purple-500/20 bg-black/30 px-2 py-1.5"
            >
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-purple-500/25 text-[0.6rem] font-black text-purple-100">
                {index + 1}
              </span>
              <span className="text-[0.68rem] font-semibold leading-snug text-slate-300">{step}</span>
            </li>
          ))}
        </ol>

        {copyError ? <p className="text-[0.7rem] text-amber-300">{copyError}</p> : null}
        {!phone ? (
          <p className="text-[0.7rem] leading-relaxed text-amber-300">
            El administrador todavía no configuró el número de PLIN. Escríbenos por soporte antes de
            transferir.
          </p>
        ) : null}
      </div>
    </section>
  );
}
