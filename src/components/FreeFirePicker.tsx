'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { addToCartAction } from '@/app/actions/cart';
import { formatPEN } from '@/lib/format';

export type FreeFireOption = {
  id: number;
  name: string;
  price_cents: number;
  compare_price_cents: number | null;
  image_url: string | null;
};

export type FreeFireItem = {
  id: number;
  name: string;
  imageUrl: string | null;
  priceCents: number;
  comparePriceCents: number | null;
  discountPercent: number;
  stock: number | null;
  /** Opciones internas activas: si existen, la tarjeta muestra SELECCIONAR. */
  options?: FreeFireOption[];
};

/** Sección independiente (DIAMANTES, EXTRAS, PASES, …) con sus productos. */
export type FreeFireSectionGroup = {
  id: string;
  title: string;
  items: FreeFireItem[];
};

const AMOUNT_PATTERN = /(\d[\d.,]*)\s*(?:\+\s*(\d[\d.,]*))?\s*(?:diamantes?|diamonds?)/i;

/** Cantidad de diamantes que muestra la tarjeta, tomada del nombre del producto. */
function parseAmount(name: string): { main: string; bonus: string | null } | null {
  const match = name.match(AMOUNT_PATTERN);
  if (match) return { main: match[1], bonus: match[2] ?? null };
  return null;
}

/** Valor numérico de la cantidad (110, 1.166 → 1166) para poder ordenar. */
function amountValue(name: string): number | null {
  const match = name.match(AMOUNT_PATTERN);
  if (!match) return null;
  const digits = match[1].replace(/[^0-9]/g, '');
  if (!digits) return null;
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}

const DIAMOND_SECTION = /diamant|diamond/;

/**
 * Los paquetes de diamantes se muestran siempre de menor a mayor cantidad
 * (110, 341, 572, 1166, 2398, 6160), sin importar el orden guardado.
 * Las demás secciones conservan el orden que definió el administrador.
 */
function orderSections(sections: FreeFireSectionGroup[]): FreeFireSectionGroup[] {
  return sections.map((section) => {
    if (!DIAMOND_SECTION.test(`${section.id} ${section.title}`)) return section;
    const items = section.items
      .map((item, index) => ({ item, index, value: amountValue(item.name) }))
      .sort((a, b) => {
        if (a.value === null && b.value === null) return a.index - b.index;
        if (a.value === null) return 1;
        if (b.value === null) return -1;
        return a.value - b.value || a.index - b.index;
      })
      .map((entry) => entry.item);
    return { ...section, items };
  });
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

function DiamondIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.6l3 5.1 6.4 1.2-4.5 4.6 1.1 6.4-6-3.2-6 3.2 1.1-6.4L2.6 8.9 9 7.7l3-5.1z" />
    </svg>
  );
}

function GiftIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 9.5h16V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9.5z" strokeLinejoin="round" />
      <path d="M3 6.5h18v3H3z" strokeLinejoin="round" />
      <path d="M12 6.5V21" strokeLinecap="round" />
      <path d="M12 6.5S10.8 3 8.6 3a2 2 0 0 0 0 3.5H12zM12 6.5S13.2 3 15.4 3a2 2 0 0 1 0 3.5H12z" strokeLinejoin="round" />
    </svg>
  );
}

function TicketIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path
        d="M3 8.5a2.5 2.5 0 0 0 0 5v3A1.5 1.5 0 0 0 4.5 18h15a1.5 1.5 0 0 0 1.5-1.5v-3a2.5 2.5 0 0 1 0-5V6a1.5 1.5 0 0 0-1.5-1.5h-15A1.5 1.5 0 0 0 3 6z"
        strokeLinejoin="round"
      />
      <path d="M12 5.5v13" strokeDasharray="2 2.4" strokeLinecap="round" />
    </svg>
  );
}

function LayersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 3l8.5 4.5L12 12 3.5 7.5z" strokeLinejoin="round" />
      <path d="M3.5 12.5L12 17l8.5-4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3.5 17L12 21.5 20.5 17" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Icono de cada sección según su nombre (también para las que cree el admin). */
function sectionIcon(section: { id: string; title: string }) {
  const text = `${section.id} ${section.title}`.toLowerCase();
  if (/diamant|diamond|recarga/.test(text)) return <DiamondIcon />;
  if (/pase|pass|booyah|membre|suscrip|ticket|vip/.test(text)) return <TicketIcon />;
  if (/extra|combo|paquete|regalo/.test(text)) return <GiftIcon />;
  return <LayersIcon />;
}

function IdIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <circle cx="9" cy="11" r="2.1" />
      <path d="M5.9 16.1c.6-1.6 1.8-2.4 3.1-2.4s2.5.8 3.1 2.4" strokeLinecap="round" />
      <path d="M15.4 10.6h3.2M15.4 13.6h3.2" strokeLinecap="round" />
    </svg>
  );
}

/** Tarjeta compacta: imagen arriba, nombre, precios y selector. */
function Card({
  item,
  selected,
  onSelect,
  onChooseOptions,
}: {
  item: FreeFireItem;
  selected: boolean;
  onSelect: (id: number) => void;
  onChooseOptions: (item: FreeFireItem) => void;
}) {
  const soldOut = item.stock !== null && item.stock <= 0;
  const amount = parseAmount(item.name);
  const options = item.options ?? [];
  const hasOptions = options.length > 0;
  const compare =
    item.comparePriceCents && item.comparePriceCents > item.priceCents
      ? item.comparePriceCents
      : null;

  // Etiqueta de descuento: usa el porcentaje guardado y, si llega en 0,
  // lo deriva del precio anterior existente. Solo afecta a la presentación.
  const offPercent =
    item.discountPercent > 0
      ? item.discountPercent
      : compare && compare > item.priceCents
        ? Math.round((1 - item.priceCents / compare) * 100)
        : 0;

  // Precio mostrado: en un producto con opciones se indica desde la más barata.
  const fromCents = hasOptions
    ? Math.min(...options.map((option) => option.price_cents))
    : item.priceCents;

  const media = (
    <span className="ffx-card-media">
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt="" loading="lazy" />
      ) : (
        <DiamondIcon />
      )}
      {offPercent > 0 ? <span className="ffx-card-off">-{offPercent}%</span> : null}
      {soldOut ? <span className="ffx-card-sold">Agotado</span> : null}
      {hasOptions ? (
        <span className="ffx-card-options">{options.length} OPCS</span>
      ) : (
        <span className="ffx-card-radio" aria-hidden="true">
          {selected ? <CheckMark /> : null}
        </span>
      )}
    </span>
  );

  const body = (
    <span className="ffx-card-body">
      <span className="ffx-card-name">{item.name}</span>
      <span className="ffx-card-meta">
        {hasOptions ? (
          <span>Elige entre {options.length} opciones</span>
        ) : amount ? (
          <>
            {amount.main} diamantes
            {amount.bonus ? <span className="ffx-card-bonus"> +{amount.bonus} gratis</span> : null}
          </>
        ) : (
          <span>Producto digital</span>
        )}
      </span>
      <span className="ffx-card-prices">
        {hasOptions ? <span className="ffx-card-from">Desde</span> : null}
        {compare ? <span className="ffx-card-compare">{formatPEN(compare)}</span> : null}
        <span className="ffx-card-price">{formatPEN(fromCents)}</span>
      </span>
    </span>
  );

  // Producto con opciones: la tarjeta abre la ventana de opciones (SELECCIONAR).
  if (hasOptions) {
    return (
      <div className={`ffx-card is-options${soldOut ? ' is-sold' : ''}`}>
        <button
          type="button"
          className="ffx-card-main"
          onClick={() => onChooseOptions(item)}
          disabled={soldOut}
          aria-haspopup="dialog"
        >
          {media}
          {body}
        </button>
        <button
          type="button"
          className="ffx-card-select"
          onClick={() => onChooseOptions(item)}
          disabled={soldOut}
          aria-haspopup="dialog"
        >
          {soldOut ? 'AGOTADO' : 'SELECCIONAR'}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      aria-pressed={selected}
      disabled={soldOut}
      className={`ffx-card${selected ? ' is-selected' : ''}${soldOut ? ' is-sold' : ''}`}
    >
      {media}
      {body}
    </button>
  );
}

function Section({
  title,
  icon,
  items,
  selectedId,
  onSelect,
  onChooseOptions,
}: {
  title: string;
  icon: React.ReactNode;
  items: FreeFireItem[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onChooseOptions: (item: FreeFireItem) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section className="ffx-sec">
      <div className="ffx-sec-head">
        <span className="ffx-sec-icon">{icon}</span>
        <h2 className="ffx-sec-title">{title}</h2>
        <span className="ffx-sec-count">
          {items.length} {items.length === 1 ? 'opción' : 'opciones'}
        </span>
      </div>
      <div className="ffx-grid">
        {items.map((item) => (
          <Card
            key={item.id}
            item={item}
            selected={item.id === selectedId}
            onSelect={onSelect}
            onChooseOptions={onChooseOptions}
          />
        ))}
      </div>
    </section>
  );
}

/**
 * Pantalla de compra de Free Fire.
 *
 * La selección ocurre en esta misma pantalla (ninguna tarjeta abre el detalle
 * del producto) y la compra sigue usando la acción del carrito de siempre, que
 * valida el ID del jugador y el stock en el servidor.
 */
export default function FreeFirePicker({
  sections,
  backPath,
  savedFreeFireId,
  fieldLabel,
  fieldHint,
  fieldPlaceholder,
  idMin,
  idMax,
}: {
  sections: FreeFireSectionGroup[];
  backPath: string;
  savedFreeFireId: string;
  fieldLabel: string;
  fieldHint: string;
  fieldPlaceholder: string;
  idMin: number;
  idMax: number;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [playerId, setPlayerId] = useState(savedFreeFireId ?? '');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  /** Producto cuyas opciones internas se están mostrando en la ventana. */
  const [optionsFor, setOptionsFor] = useState<FreeFireItem | null>(null);

  const orderedSections = useMemo(() => orderSections(sections), [sections]);
  const allItems = useMemo(
    () => orderedSections.flatMap((section) => section.items),
    [orderedSections],
  );
  const selected = useMemo(
    () => allItems.find((item) => item.id === selectedId) ?? null,
    [allItems, selectedId],
  );

  /* El filtro sólo cambia lo que se muestra: la selección y la compra no cambian. */
  const visibleSections = useMemo(
    () =>
      activeFilter === 'all'
        ? orderedSections
        : orderedSections.filter((section) => section.id === activeFilter),
    [orderedSections, activeFilter],
  );

  const digits = playerId.replace(/[^0-9]/g, '');
  const idReady = digits.length >= idMin;

  return (
    <div className={`ffx-page${selected ? ' has-selection' : ''}`}>
      {/* ENCABEZADO */}
      <header className="ffx-hero">
        <Link href={backPath} className="ffx-back" aria-label="Volver a la categoría anterior">
          <BackIcon />
        </Link>
        <div className="ffx-brand">
          <span className="ffx-mark">
            <DiamondIcon />
          </span>
          <span className="ffx-brand-text">
            <span className="ffx-brand-title">FREE FIRE</span>
            <span className="ffx-brand-sub">RECARGAS Y EXTRAS</span>
          </span>
        </div>
      </header>

      {/* FILTROS: botones horizontales redondeados */}
      {sections.length > 1 ? (
        <div className="ffx-filters" role="tablist" aria-label="Filtros del catálogo">
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'all'}
            onClick={() => setActiveFilter('all')}
            className={`ffx-chip${activeFilter === 'all' ? ' is-active' : ''}`}
          >
            Todos
          </button>
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              role="tab"
              aria-selected={activeFilter === section.id}
              onClick={() => setActiveFilter(section.id)}
              className={`ffx-chip${activeFilter === section.id ? ' is-active' : ''}`}
            >
              {section.title}
            </button>
          ))}
        </div>
      ) : null}

      {/* SECCIONES INDEPENDIENTES CONFIGURADAS EN EL PANEL */}
      {visibleSections.map((section) => (
        <Section
          key={section.id}
          title={section.title}
          icon={sectionIcon(section)}
          items={section.items}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onChooseOptions={setOptionsFor}
        />
      ))}

      <form action={addToCartAction} className="ffx-buy">
        <input type="hidden" name="product_id" value={selected ? selected.id : ''} />
        <input type="hidden" name="quantity" value={1} />
        <input type="hidden" name="back" value={backPath} />

        {/* ID DEL JUGADOR */}
        <div className="ffx-idbox">
          <label htmlFor="ffx_player_id" className="ffx-idbox-title">
            <IdIcon />
            Ingresa tu ID de Free Fire
          </label>
          <input
            id="ffx_player_id"
            name="ff_player_id"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            required
            minLength={idMin}
            maxLength={idMax}
            pattern="[0-9]*"
            value={playerId}
            onChange={(event) => setPlayerId(event.target.value.replace(/[^0-9]/g, ''))}
            placeholder={fieldPlaceholder}
            aria-label={fieldLabel}
            aria-describedby="ffx_player_id_hint"
            className="ffx-input"
          />
          <p id="ffx_player_id_hint" className="ffx-hint">
            {idReady ? fieldHint : `Escribe tu ${fieldLabel} (mínimo ${idMin} dígitos) para continuar.`}
          </p>
        </div>

        {/* BARRA INFERIOR FIJA CON LA SELECCIÓN Y EL BOTÓN DE SIEMPRE */}
        {selected ? (
          <div className="ffx-bar" role="region" aria-label="Producto seleccionado">
            <div className="ffx-bar-info" aria-live="polite">
              <span className="ffx-bar-thumb">
                {selected.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={selected.imageUrl} alt="" loading="lazy" />
                ) : (
                  <DiamondIcon />
                )}
              </span>
              <span className="ffx-bar-body">
                <span className="ffx-bar-label">Tu selección</span>
                <span className="ffx-bar-name">{selected.name}</span>
              </span>
              <span className="ffx-bar-price">{formatPEN(selected.priceCents)}</span>
            </div>
            <button type="submit" className="ffx-cta" disabled={!idReady}>
              CONTINUAR CON LA COMPRA »
            </button>
          </div>
        ) : (
          <p className="ffx-empty-hint">Toca un paquete para verlo aquí y continuar con tu compra.</p>
        )}
      </form>

      {/* VENTANA DE OPCIONES: el cliente elige la presentación sin salir del catálogo */}
      {optionsFor ? (
        <div
          className="ffx-opt-overlay"
          role="presentation"
          onClick={() => setOptionsFor(null)}
        >
          <div
            className="ffx-opt-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`Opciones de ${optionsFor.name}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="ffx-opt-head">
              <div className="ffx-opt-titles">
                <p className="ffx-opt-title">{optionsFor.name}</p>
                <p className="ffx-opt-sub">Elige la opción que necesitas y continúa con tu compra.</p>
              </div>
              <button
                type="button"
                className="ffx-opt-close"
                onClick={() => setOptionsFor(null)}
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>

            <form action={addToCartAction} className="ffx-opt-form">
              <input type="hidden" name="product_id" value={optionsFor.id} />
              <input type="hidden" name="quantity" value={1} />
              <input type="hidden" name="back" value={backPath} />

              <div className="ffx-idbox">
                <label htmlFor="ffx_opt_player_id" className="ffx-idbox-title">
                  <IdIcon />
                  Ingresa tu ID de Free Fire
                </label>
                <input
                  id="ffx_opt_player_id"
                  name="ff_player_id"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  minLength={idMin}
                  maxLength={idMax}
                  pattern="[0-9]*"
                  value={playerId}
                  onChange={(event) => setPlayerId(event.target.value.replace(/[^0-9]/g, ''))}
                  placeholder={fieldPlaceholder}
                  aria-label={fieldLabel}
                  className="ffx-input"
                />
                <p className="ffx-hint">
                  {idReady
                    ? fieldHint
                    : `Escribe tu ${fieldLabel} (mínimo ${idMin} dígitos) para continuar.`}
                </p>
              </div>

              <div className="ffx-opt-list">
                {(optionsFor.options ?? []).map((option) => {
                  const optionCompare =
                    option.compare_price_cents && option.compare_price_cents > option.price_cents
                      ? option.compare_price_cents
                      : null;
                  const optionOff = optionCompare
                    ? Math.round((1 - option.price_cents / optionCompare) * 100)
                    : 0;
                  return (
                    <button
                      key={option.id}
                      type="submit"
                      name="option_id"
                      value={option.id}
                      className="ffx-opt-row"
                    >
                      {option.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={option.image_url}
                          alt={option.name}
                          className="ffx-opt-img"
                          loading="lazy"
                        />
                      ) : (
                        <span className="ffx-opt-img ffx-opt-img-fallback">
                          {option.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <span className="ffx-opt-main">
                        <span className="ffx-opt-name">{option.name}</span>
                        <span className="ffx-opt-meta">
                          {optionOff > 0
                            ? `-${optionOff}% de descuento`
                            : 'Entrega digital'}
                        </span>
                      </span>
                      <span className="ffx-opt-price">
                        <span className="ffx-opt-now">{formatPEN(option.price_cents)}</span>
                        {optionCompare ? (
                          <span className="ffx-opt-old">{formatPEN(optionCompare)}</span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
