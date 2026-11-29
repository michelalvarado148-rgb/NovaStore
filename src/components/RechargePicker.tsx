'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { addToCartAction } from '@/app/actions/cart';
import { formatPEN } from '@/lib/format';

export type RechargePackage = {
  id: number;
  slug: string;
  name: string;
  imageUrl: string | null;
  priceCents: number;
  comparePriceCents: number | null;
  discountPercent: number;
  stock: number | null;
  isFeatured: boolean;
};

const AMOUNT_PATTERN = /(\d[\d.,]*)\s*(?:\+\s*(\d[\d.,]*))?\s*(?:diamantes?|diamonds?)/i;

/** Cantidad de diamantes que muestra la tarjeta, tomada del nombre del producto. */
function parseAmount(name: string): { main: string; bonus: string | null } | null {
  const match = name.match(AMOUNT_PATTERN);
  if (match) return { main: match[1], bonus: match[2] ?? null };
  const fallback = name.match(/\d[\d.,]*/);
  return fallback ? { main: fallback[0], bonus: null } : null;
}

function CheckMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" aria-hidden="true">
      <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DiamondIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.6l3 5.1 6.4 1.2-4.5 4.6 1.1 6.4-6-3.2-6 3.2 1.1-6.4L2.6 8.9 9 7.7l3-5.1z" />
    </svg>
  );
}

/**
 * Selector de paquetes para las recargas de Free Fire.
 *
 * Sólo cambia la presentación: los paquetes siguen viniendo de los productos del
 * panel, el precio se calcula en el servidor y la compra usa la misma acción del
 * carrito (que valida el ID de Free Fire y el stock en el servidor).
 */
export default function RechargePicker({
  packages,
  backPath,
  savedFreeFireId,
  fieldLabel,
  fieldHint,
  fieldPlaceholder,
  idMin,
  idMax,
}: {
  packages: RechargePackage[];
  backPath: string;
  savedFreeFireId: string;
  fieldLabel: string;
  fieldHint: string;
  fieldPlaceholder: string;
  idMin: number;
  idMax: number;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = useMemo(
    () => packages.find((pkg) => pkg.id === selectedId) ?? null,
    [packages, selectedId],
  );

  return (
    <div>
      <div className="ffp-grid">
        {packages.map((pkg, index) => {
          const soldOut = pkg.stock !== null && pkg.stock <= 0;
          const isSelected = pkg.id === selectedId;
          const amount = parseAmount(pkg.name);

          return (
            <button
              key={pkg.id}
              type="button"
              onClick={() => setSelectedId(isSelected ? null : pkg.id)}
              aria-pressed={isSelected}
              disabled={soldOut}
              className={`ffp-card${isSelected ? ' is-selected' : ''}${soldOut ? ' is-sold' : ''}`}
              style={{ animationDelay: `${Math.min(index, 12) * 35}ms` }}
            >
              {isSelected ? (
                <span className="ffp-check" aria-hidden="true">
                  <CheckMark />
                </span>
              ) : null}
              {pkg.discountPercent > 0 ? (
                <span className="ffp-off badge badge-danger">-{pkg.discountPercent}%</span>
              ) : null}

              <span className="ffp-media">
                {pkg.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pkg.imageUrl} alt="" loading="lazy" />
                ) : (
                  <span className="ffp-media-fallback">
                    <DiamondIcon />
                  </span>
                )}
              </span>

              {amount ? (
                <span className="ffp-amount">
                  {amount.main}
                  <span className="ffp-unit">diamantes</span>
                  {amount.bonus ? <span className="ffp-bonus">+{amount.bonus} gratis</span> : null}
                </span>
              ) : null}

              <span className="ffp-name">{pkg.name}</span>

              <span className="ffp-price-row">
                <span className="ffp-price">{formatPEN(pkg.priceCents)}</span>
                {pkg.comparePriceCents && pkg.comparePriceCents > pkg.priceCents ? (
                  <span className="ffp-compare">{formatPEN(pkg.comparePriceCents)}</span>
                ) : null}
              </span>

              {soldOut ? <span className="ffp-sold">Agotado</span> : null}
            </button>
          );
        })}
      </div>

      <div aria-live="polite">
        {selected ? (
          <div className="ffp-summary">
            <div className="ffp-summary-head">
              <span className="ffp-summary-thumb">
                {selected.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={selected.imageUrl} alt="" loading="lazy" />
                ) : (
                  <DiamondIcon />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="ffp-summary-label">Tu selección</p>
                <p className="ffp-summary-name">{selected.name}</p>
                <p className="ffp-summary-price">{formatPEN(selected.priceCents)}</p>
              </div>
              <Link href={`/producto/${selected.slug}`} className="btn btn-ghost btn-sm shrink-0">
                Detalle
              </Link>
            </div>

            <form action={addToCartAction} className="ffp-form">
              <input type="hidden" name="product_id" value={selected.id} />
              <input type="hidden" name="quantity" value={1} />
              <input type="hidden" name="back" value={backPath} />
              <div>
                <label htmlFor="ffp_player_id" className="label">
                  {fieldLabel} <span className="text-fuchsia-300">*</span>
                </label>
                <input
                  id="ffp_player_id"
                  name="ff_player_id"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  minLength={idMin}
                  maxLength={idMax}
                  pattern="[0-9]*"
                  defaultValue={savedFreeFireId}
                  placeholder={fieldPlaceholder}
                  className="input"
                  aria-describedby="ffp_player_id_hint"
                />
                <p id="ffp_player_id_hint" className="ffp-hint">
                  {fieldHint}
                </p>
              </div>
              <button type="submit" className="btn btn-primary w-full">
                Agregar al carrito · {formatPEN(selected.priceCents)}
              </button>
            </form>
          </div>
        ) : (
          <p className="ffp-empty">
            Toca un paquete para verlo en el resumen de compra y continuar con tu ID de Free Fire.
          </p>
        )}
      </div>
    </div>
  );
}
