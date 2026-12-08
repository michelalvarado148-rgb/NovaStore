'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { addToCartAction } from '@/app/actions/cart';
import { formatPEN } from '@/lib/format';

/** Datos ya calculados en el servidor (precio con ofertas y stock real). */
export type VirtualNumberItem = {
  id: number;
  name: string;
  imageUrl: string | null;
  priceCents: number;
  comparePriceCents: number | null;
  discountPercent: number;
  stock: number | null;
  /** País detectado en el nombre del producto (o el nombre completo). */
  country: string;
  /** Bandera emoji del país, vacía si no se reconoce. */
  flag: string;
  /** Servicio del número (WhatsApp, SMS, Telegram…). */
  service: string | null;
  /** Duración configurada en el inventario (1 mes, 15 días…). */
  duration: string | null;
};

const MAX_QTY = 20;

function GlobeIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" strokeLinecap="round" />
      <path d="M12 3c2.6 2.4 4 5.6 4 9s-1.4 6.6-4 9c-2.6-2.4-4-5.6-4-9s1.4-6.6 4-9z" strokeLinecap="round" />
    </svg>
  );
}

function CheckMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" aria-hidden="true">
      <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function availability(stock: number | null): { text: string; soldOut: boolean } {
  if (stock === null) return { text: 'Disponible', soldOut: false };
  if (stock <= 0) return { text: 'Agotado', soldOut: true };
  if (stock === 1) return { text: '1 disponible', soldOut: false };
  return { text: `${stock} disponibles`, soldOut: false };
}

/**
 * Catálogo de números virtuales por país.
 *
 * Tocar una tarjeta NO abre la ficha del producto: la deja seleccionada y abre
 * el panel de compra en esta misma pantalla, igual que en la sección de
 * diamantes. La compra usa la acción del carrito de siempre, que vuelve a
 * validar stock, estado y precio en el servidor.
 */
export default function VirtualNumbersPicker({
  items,
  backPath,
  description,
}: {
  items: VirtualNumberItem[];
  backPath: string;
  description: string;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [serviceFilter, setServiceFilter] = useState<string | null>(null);

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? null,
    [items, selectedId],
  );

  const minPrice = useMemo(
    () => (items.length > 0 ? Math.min(...items.map((item) => item.priceCents)) : null),
    [items],
  );

  const soldOutCount = useMemo(
    () => items.filter((item) => item.stock !== null && item.stock <= 0).length,
    [items],
  );

  // Tipos de número disponibles (WhatsApp, WhatsApp Business, SMS…).
  const services = useMemo(
    () =>
      Array.from(
        new Set(items.map((item) => item.service).filter((value): value is string => Boolean(value))),
      ),
    [items],
  );

  const visibleItems = useMemo(
    () => (serviceFilter ? items.filter((item) => item.service === serviceFilter) : items),
    [items, serviceFilter],
  );

  const maxQty = selected
    ? selected.stock === null
      ? MAX_QTY
      : Math.max(1, Math.min(selected.stock, MAX_QTY))
    : MAX_QTY;

  function select(id: number) {
    setSelectedId(id);
    setQuantity(1);
  }

  function filterByType(service: string | null) {
    setServiceFilter(service);
    if (service && selected && selected.service !== service) setSelectedId(null);
  }

  return (
    <div className={`vn-page${selected ? ' has-selection' : ''}`}>
      {/* ENCABEZADO COMPACTO */}
      <header className="vn-hero">
        <Link href={backPath} className="vn-back" aria-label="Volver a la categoría anterior">
          <BackIcon />
        </Link>
        <div className="vn-hero-body">
          <span className="vn-hero-chip">
            <GlobeIcon className="h-3.5 w-3.5" />
            Cobertura internacional
          </span>
          <h1 className="vn-hero-title">Números virtuales internacionales</h1>
          <p className="vn-hero-sub">{description}</p>
          <div className="vn-hero-meta">
            <span className="vn-meta-chip">
              {items.length} {items.length === 1 ? 'país' : 'países'}
            </span>
            {minPrice !== null ? (
              <span className="vn-meta-chip">Desde {formatPEN(minPrice)}</span>
            ) : null}
            {soldOutCount > 0 ? (
              <span className="vn-meta-chip is-out">{soldOutCount} agotado(s)</span>
            ) : (
              <span className="vn-meta-chip is-ok">Stock disponible</span>
            )}
          </div>
        </div>
      </header>

      {/* TIPO DE NÚMERO */}
      {services.length > 1 ? (
        <div className="vn-filters" role="group" aria-label="Tipo de número">
          <button
            type="button"
            onClick={() => filterByType(null)}
            aria-pressed={serviceFilter === null}
            className={`vn-filter${serviceFilter === null ? ' is-active' : ''}`}
          >
            Todos
          </button>
          {services.map((service) => (
            <button
              key={service}
              type="button"
              onClick={() => filterByType(service)}
              aria-pressed={serviceFilter === service}
              className={`vn-filter${serviceFilter === service ? ' is-active' : ''}`}
            >
              {service}
            </button>
          ))}
        </div>
      ) : null}

      {/* CUADRÍCULA DE PAÍSES */}
      <div className="vn-grid">
        {visibleItems.map((item) => {
          const soldOut = item.stock !== null && item.stock <= 0;
          const isSelected = item.id === selectedId;
          const stock = availability(item.stock);
          const compare =
            item.comparePriceCents && item.comparePriceCents > item.priceCents
              ? item.comparePriceCents
              : null;
          const offPercent =
            item.discountPercent > 0
              ? item.discountPercent
              : compare
                ? Math.round((1 - item.priceCents / compare) * 100)
                : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => select(item.id)}
              disabled={soldOut}
              aria-pressed={isSelected}
              aria-label={`${item.country}${item.service ? ` · ${item.service}` : ''} · ${formatPEN(item.priceCents)}`}
              className={`vn-card${isSelected ? ' is-selected' : ''}${soldOut ? ' is-sold' : ''}`}
            >
              <span className="vn-flag">
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.imageUrl} alt="" loading="lazy" />
                ) : item.flag ? (
                  <span className="vn-flag-emoji" aria-hidden="true">
                    {item.flag}
                  </span>
                ) : (
                  <GlobeIcon className="h-5 w-5" />
                )}
              </span>

              <span className="vn-body">
                <span className="vn-country">{item.country}</span>
                {item.service ? <span className="vn-service">{item.service}</span> : null}
                {item.duration ? <span className="vn-duration">⏱ {item.duration}</span> : null}

                <span className="vn-price-row">
                  {compare ? <span className="vn-compare">{formatPEN(compare)}</span> : null}
                  <span className="vn-price">{formatPEN(item.priceCents)}</span>
                </span>

                <span className={`vn-stock${stock.soldOut ? ' is-out' : ''}`}>
                  {stock.soldOut ? 'AGOTADO' : stock.text}
                </span>
              </span>

              {offPercent > 0 && !soldOut ? (
                <span className="vn-off">-{offPercent}%</span>
              ) : null}

              <span className="vn-radio" aria-hidden="true">
                {isSelected ? <CheckMark /> : null}
              </span>
            </button>
          );
        })}
      </div>

      {/* PANEL DE COMPRA (misma pantalla, sin ficha intermedia) */}
      <form action={addToCartAction} className="vn-buy">
        <input type="hidden" name="product_id" value={selected ? selected.id : ''} />
        <input type="hidden" name="quantity" value={quantity} />
        <input type="hidden" name="back" value={backPath} />

        {selected ? (
          <div className="vn-bar" role="region" aria-label="Resumen de compra">
            <div className="vn-bar-head">
              <span className="vn-bar-flag">
                {selected.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={selected.imageUrl} alt="" loading="lazy" />
                ) : selected.flag ? (
                  <span aria-hidden="true">{selected.flag}</span>
                ) : (
                  <GlobeIcon className="h-4 w-4" />
                )}
              </span>
              <span className="vn-bar-info">
                <span className="vn-bar-label">Tu selección</span>
                <span className="vn-bar-country">{selected.country}</span>
                {selected.service ? (
                  <span className="vn-bar-service">{selected.service}</span>
                ) : null}
                {selected.duration ? (
                  <span className="vn-bar-service">⏱ {selected.duration}</span>
                ) : null}
              </span>
              <span className="vn-bar-total">{formatPEN(selected.priceCents * quantity)}</span>
            </div>

            <div className="vn-bar-row">
              <div className="vn-qty" role="group" aria-label="Cantidad de números">
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  disabled={quantity <= 1}
                  aria-label="Quitar una unidad"
                >
                  −
                </button>
                <span aria-live="polite">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.min(maxQty, value + 1))}
                  disabled={quantity >= maxQty}
                  aria-label="Agregar una unidad"
                >
                  +
                </button>
              </div>
              <span className="vn-bar-unit">
                {formatPEN(selected.priceCents)} c/u
                {selected.stock !== null ? ` · ${availability(selected.stock).text}` : ''}
              </span>
            </div>

            <p className="vn-manual">
              Entrega manual: el administrador verifica tu pago y te entrega el número desde el
              panel. Lo verás en «Mis compras» con el icono de ojo.
            </p>

            <button type="submit" className="vn-cta">
              CONTINUAR CON LA COMPRA »
            </button>
          </div>
        ) : (
          <p className="vn-hint">
            <GlobeIcon className="h-4 w-4" />
            Toca el país que necesitas para ver el resumen y continuar con tu compra.
          </p>
        )}
      </form>
    </div>
  );
}
