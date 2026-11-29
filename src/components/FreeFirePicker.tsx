'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { addToCartAction } from '@/app/actions/cart';
import { formatPEN } from '@/lib/format';

export type FreeFireItem = {
  id: number;
  name: string;
  imageUrl: string | null;
  priceCents: number;
  comparePriceCents: number | null;
  discountPercent: number;
  stock: number | null;
};

/** Sección independiente (DIAMANTES, EXTRAS, PASES, …) con sus productos. */
export type FreeFireSectionGroup = {
  id: string;
  title: string;
  items: FreeFireItem[];
};

const AMOUNT_PATTERN = /(\d[\d.,]*)\s*(?:\+\s*(\d[\d.,]*))?\s*(?:diamantes?|diamonds?)/i;

/** Cantidad de diamantes que muestra la fila, tomada del nombre del producto. */
function parseAmount(name: string): { main: string; bonus: string | null } | null {
  const match = name.match(AMOUNT_PATTERN);
  if (match) return { main: match[1], bonus: match[2] ?? null };
  return null;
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
  if (/diamant|diamond/.test(text)) return <DiamondIcon />;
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

/** Personaje decorativo dorado del encabezado (vector propio, sin imágenes externas). */
function CharacterArt() {
  return (
    <svg className="ffx-hero-char" viewBox="0 0 100 132" aria-hidden="true">
      <defs>
        <linearGradient id="ffxCharGold" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0%" stopColor="#fff6d5" />
          <stop offset="42%" stopColor="#f6c94a" />
          <stop offset="100%" stopColor="#8a5b06" />
        </linearGradient>
      </defs>
      <path d="M4 132c3-22 18-34 46-34s43 12 46 34z" fill="url(#ffxCharGold)" opacity="0.92" />
      <path d="M41 86h18v14H41z" fill="url(#ffxCharGold)" opacity="0.85" />
      <path d="M50 8c15 0 25 11 25 27 0 15-10 27-25 31-15-4-25-16-25-31C25 19 35 8 50 8z" fill="url(#ffxCharGold)" />
      <path d="M31 39h38l-2 9c-6 3-11 4-17 4s-11-1-17-4z" fill="#0a0a0d" opacity="0.88" />
      <path d="M23 34c0-14 12-23 27-23s27 9 27 23" fill="none" stroke="url(#ffxCharGold)" strokeWidth="4.5" strokeLinecap="round" />
      <rect x="15" y="31" width="9" height="17" rx="4.5" fill="url(#ffxCharGold)" />
      <rect x="76" y="31" width="9" height="17" rx="4.5" fill="url(#ffxCharGold)" />
      <path d="M50 108l6 7-6 7-6-7z" fill="#0a0a0d" opacity="0.75" />
    </svg>
  );
}

/** Fila horizontal: imagen pequeña, nombre, precio y selector circular. */
function Row({
  item,
  selected,
  onSelect,
}: {
  item: FreeFireItem;
  selected: boolean;
  onSelect: (id: number) => void;
}) {
  const soldOut = item.stock !== null && item.stock <= 0;
  const amount = parseAmount(item.name);

  return (
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      aria-pressed={selected}
      disabled={soldOut}
      className={`ffx-row${selected ? ' is-selected' : ''}${soldOut ? ' is-sold' : ''}`}
    >
      <span className="ffx-row-media">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" loading="lazy" />
        ) : (
          <DiamondIcon />
        )}
      </span>

      <span className="ffx-row-body">
        <span className="ffx-row-name">{item.name}</span>
        <span className="ffx-row-meta">
          {amount ? (
            <>
              {amount.main} diamantes
              {amount.bonus ? <span className="ffx-row-bonus">+{amount.bonus} gratis</span> : null}
            </>
          ) : (
            <span>Producto digital</span>
          )}
          {item.discountPercent > 0 ? (
            <span className="ffx-row-off">-{item.discountPercent}%</span>
          ) : null}
        </span>
      </span>

      <span className="ffx-row-price">
        {item.comparePriceCents && item.comparePriceCents > item.priceCents ? (
          <span className="ffx-row-compare">{formatPEN(item.comparePriceCents)}</span>
        ) : null}
        <span className="ffx-row-amount">{formatPEN(item.priceCents)}</span>
        {soldOut ? <span className="ffx-row-sold">Agotado</span> : null}
      </span>

      <span className="ffx-radio" aria-hidden="true">
        {selected ? <CheckMark /> : null}
      </span>
    </button>
  );
}

function Section({
  title,
  icon,
  items,
  selectedId,
  onSelect,
}: {
  title: string;
  icon: React.ReactNode;
  items: FreeFireItem[];
  selectedId: number | null;
  onSelect: (id: number) => void;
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
      <div className="ffx-rows">
        {items.map((item) => (
          <Row
            key={item.id}
            item={item}
            selected={item.id === selectedId}
            onSelect={onSelect}
          />
        ))}
      </div>
    </section>
  );
}

/**
 * Pantalla de compra de Free Fire.
 *
 * La selección ocurre en esta misma pantalla (ninguna fila abre el detalle del
 * producto) y la compra sigue usando la acción del carrito de siempre, que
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

  const allItems = useMemo(() => sections.flatMap((section) => section.items), [sections]);
  const selected = useMemo(
    () => allItems.find((item) => item.id === selectedId) ?? null,
    [allItems, selectedId],
  );
  const digits = playerId.replace(/[^0-9]/g, '');
  const idReady = digits.length >= idMin;

  return (
    <div className="ffx-page">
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
            <span className="ffx-brand-sub">Recargas y extras</span>
          </span>
        </div>
        <CharacterArt />
      </header>

      {/* SECCIONES INDEPENDIENTES CONFIGURADAS EN EL PANEL */}
      {sections.map((section) => (
        <Section
          key={section.id}
          title={section.title}
          icon={sectionIcon(section)}
          items={section.items}
          selectedId={selectedId}
          onSelect={setSelectedId}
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

        {/* RESUMEN DE COMPRA */}
        <div className={`ffx-sum${selected ? '' : ' is-empty'}`} aria-live="polite">
          <span className="ffx-thumb">
            {selected?.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={selected.imageUrl} alt="" loading="lazy" />
            ) : (
              <DiamondIcon />
            )}
          </span>
          <div className="ffx-sum-body">
            <p className="ffx-sum-label">Tu selección</p>
            <p className="ffx-sum-name">{selected ? selected.name : 'Selecciona un paquete'}</p>
          </div>
          <div className="ffx-sum-total">
            <span className="ffx-sum-total-label">Total</span>
            <span className="ffx-sum-amount">
              {formatPEN(selected ? selected.priceCents : 0)}
            </span>
          </div>
        </div>

        <button type="submit" className="ffx-cta" disabled={!selected || !idReady}>
          CONTINUAR CON LA COMPRA »
        </button>
      </form>
    </div>
  );
}
