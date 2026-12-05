'use client';

import { useState } from 'react';
import { addToCartAction } from '@/app/actions/cart';
import { formatPEN } from '@/lib/format';

export type OptionChoice = {
  id: number;
  name: string;
  price_cents: number;
  compare_price_cents: number | null;
  image_url: string | null;
};

/**
 * Ventana emergente «SELECCIONAR» de los productos con opciones internas.
 *
 * `display="button"` muestra el botón que abre el modal (catálogo) y
 * `display="inline"` pinta la lista directamente (ficha del producto).
 * Cada opción es un botón de envío con `name="option_id"`, así el carrito
 * recibe el id exacto y el servidor vuelve a validar nombre y precio.
 */
export default function ProductOptionsModal({
  productId,
  productName,
  slug,
  options,
  freeFire = false,
  soldOut = false,
  display = 'button',
  ffPlaceholder = 'ID del jugador',
  ffHint = '',
  ffMin = 6,
  ffMax = 15,
}: {
  productId: number;
  productName: string;
  slug: string;
  options: OptionChoice[];
  freeFire?: boolean;
  soldOut?: boolean;
  display?: 'button' | 'inline';
  ffPlaceholder?: string;
  ffHint?: string;
  ffMin?: number;
  ffMax?: number;
}) {
  const [open, setOpen] = useState(false);

  const picker = (
    <form action={addToCartAction} className="po-form">
      <input type="hidden" name="product_id" value={productId} />
      <input type="hidden" name="quantity" value={1} />
      <input type="hidden" name="back" value={`/producto/${slug}`} />

      {freeFire ? (
        <div className="po-ff">
          <label className="field">
            <span>
              {ffPlaceholder} <span className="text-fuchsia-300">*</span>
            </span>
            <input
              name="ff_player_id"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              required
              minLength={ffMin}
              maxLength={ffMax}
              placeholder="Ej.: 123456789"
              autoComplete="off"
            />
          </label>
          {ffHint ? <p className="po-ff-hint">{ffHint}</p> : null}
        </div>
      ) : null}

      <div className="po-list">
        {options.map((option) => {
          const compare =
            option.compare_price_cents && option.compare_price_cents > option.price_cents
              ? option.compare_price_cents
              : null;
          const discount = compare
            ? Math.round(((compare - option.price_cents) / compare) * 100)
            : 0;
          return (
            <button
              key={option.id}
              type="submit"
              name="option_id"
              value={option.id}
              className="po-opt"
              disabled={soldOut}
            >
              {option.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={option.image_url} alt={option.name} className="po-opt-img" loading="lazy" />
              ) : (
                <span className="po-opt-fallback">{option.name.slice(0, 2).toUpperCase()}</span>
              )}
              <span className="po-opt-main">
                <span className="po-opt-name">{option.name}</span>
                {discount > 0 ? (
                  <span className="po-opt-off">-{discount}% de descuento</span>
                ) : (
                  <span className="po-opt-meta">Entrega digital</span>
                )}
              </span>
              <span className="po-opt-price">
                <span className="po-opt-now">{formatPEN(option.price_cents)}</span>
                {compare ? <span className="po-opt-old">{formatPEN(compare)}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    </form>
  );

  if (display === 'inline') return picker;

  return (
    <>
      <button
        type="button"
        className="po-trigger"
        onClick={() => setOpen(true)}
        disabled={soldOut}
        aria-haspopup="dialog"
      >
        {soldOut ? 'AGOTADO' : 'SELECCIONAR'}
      </button>

      {open ? (
        <div className="po-overlay" role="presentation" onClick={() => setOpen(false)}>
          <div
            className="po-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`Opciones de ${productName}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="po-head">
              <div className="min-w-0">
                <p className="po-title">{productName}</p>
                <p className="po-sub">Selecciona la opción que necesitas.</p>
              </div>
              <button
                type="button"
                className="po-close"
                onClick={() => setOpen(false)}
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            {picker}
          </div>
        </div>
      ) : null}
    </>
  );
}
