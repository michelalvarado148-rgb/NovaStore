'use client';

import { useState } from 'react';
import { addToCartAction } from '@/app/actions/cart';
import { formatPEN } from '@/lib/format';
import QuantitySelector from '@/components/QuantitySelector';
import type { QtyConfig } from '@/lib/qty-rules';

export type BuyOption = {
  id: number;
  name: string;
  price_cents: number;
  compare_price_cents: number | null;
  image_url: string | null;
};

export type BuyVariant = {
  id: number;
  name: string;
  price_cents: number | null;
  stock: number | null;
};

/**
 * Compra desde el catálogo, sin abrir la antigua ficha de producto.
 *
 * - Varias opciones: botón SELECCIONAR que abre la ventana con todas las opciones.
 * - Una sola opción: continúa directo con la compra de esa opción.
 * - Sin opciones pero con presentaciones, cantidad personalizada o ID de
 *   jugador: la ventana pide esos datos antes de añadir al carrito.
 * - Producto simple: se añade al carrito directamente.
 *
 * Todas las variantes envían el formulario a `addToCartAction`, que vuelve a
 * validar precio, stock, opción y cantidad en el servidor.
 */
export default function ProductBuy({
  productId,
  productName,
  priceCents,
  comparePriceCents = null,
  backPath = '/productos',
  className = 'btn btn-primary btn-sm',
  label = 'COMPRAR',
  soldOut = false,
  freeFire = false,
  ffPlaceholder = 'ID del jugador',
  ffHint = '',
  ffMin = 6,
  ffMax = 15,
  options = [],
  variants = [],
  qty = null,
}: {
  productId: number;
  productName: string;
  priceCents: number;
  comparePriceCents?: number | null;
  backPath?: string;
  className?: string;
  label?: string;
  soldOut?: boolean;
  freeFire?: boolean;
  ffPlaceholder?: string;
  ffHint?: string;
  ffMin?: number;
  ffMax?: number;
  options?: BuyOption[];
  variants?: BuyVariant[];
  qty?: QtyConfig | null;
}) {
  const [open, setOpen] = useState(false);

  const manyOptions = options.length > 1;
  const singleOption = options.length === 1 ? options[0] : null;
  const needsDialog = manyOptions || variants.length > 1 || qty !== null || freeFire;

  const buttonText = soldOut ? 'AGOTADO' : manyOptions ? 'SELECCIONAR' : label;

  // Producto simple: un solo toque y continúa la compra.
  if (!needsDialog) {
    return (
      <form action={addToCartAction} className="po-inline">
        <input type="hidden" name="product_id" value={productId} />
        <input type="hidden" name="quantity" value={1} />
        <input type="hidden" name="back" value={backPath} />
        {singleOption ? <input type="hidden" name="option_id" value={singleOption.id} /> : null}
        <button type="submit" className={className} disabled={soldOut}>
          {buttonText}
        </button>
      </form>
    );
  }

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => setOpen(true)}
        disabled={soldOut}
        aria-haspopup="dialog"
      >
        {buttonText}
      </button>

      {open ? (
        <div className="po-overlay" role="presentation" onClick={() => setOpen(false)}>
          <div
            className="po-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`Comprar ${productName}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="po-head">
              <div className="min-w-0">
                <p className="po-title">{productName}</p>
                <p className="po-sub">
                  {manyOptions
                    ? 'Selecciona la opción que necesitas.'
                    : 'Confirma los datos de tu compra.'}
                </p>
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

            <form action={addToCartAction} className="po-form">
              <input type="hidden" name="product_id" value={productId} />
              <input type="hidden" name="back" value={backPath} />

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

              {manyOptions ? (
                <>
                  <input type="hidden" name="quantity" value={1} />
                  <div className="po-list">
                    {options.map((option) => {
                      const compare =
                        option.compare_price_cents &&
                        option.compare_price_cents > option.price_cents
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
                        >
                          {option.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={option.image_url}
                              alt={option.name}
                              className="po-opt-img"
                              loading="lazy"
                            />
                          ) : (
                            <span className="po-opt-fallback">
                              {option.name.slice(0, 2).toUpperCase()}
                            </span>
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
                            {compare ? (
                              <span className="po-opt-old">{formatPEN(compare)}</span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  {singleOption ? (
                    <input type="hidden" name="option_id" value={singleOption.id} />
                  ) : null}

                  {variants.length > 1 ? (
                    <label className="field po-field">
                      <span>Presentación</span>
                      <select
                        name="variant_id"
                        className="select"
                        defaultValue={String(variants[0].id)}
                      >
                        {variants.map((variant) => (
                          <option key={variant.id} value={variant.id}>
                            {variant.name}
                            {variant.price_cents ? ` · ${formatPEN(variant.price_cents)}` : ''}
                            {variant.stock !== null ? ` (${variant.stock} disp.)` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : variants.length === 1 ? (
                    <input type="hidden" name="variant_id" value={variants[0].id} />
                  ) : null}

                  {qty ? (
                    <QuantitySelector priceCents={priceCents} config={qty} />
                  ) : (
                    <input type="hidden" name="quantity" value={1} />
                  )}

                  <div className="po-summary">
                    <span>Total a pagar</span>
                    <span className="po-summary-price">
                      {formatPEN(priceCents)}
                      {comparePriceCents && comparePriceCents > priceCents ? (
                        <span className="po-opt-old">{formatPEN(comparePriceCents)}</span>
                      ) : null}
                    </span>
                  </div>

                  <button type="submit" className="po-submit" disabled={soldOut}>
                    Añadir al carrito
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
