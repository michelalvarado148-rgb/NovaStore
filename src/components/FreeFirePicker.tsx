'use client';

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

const AMOUNT_PATTERN = /(\d[\d.,]*)\s*(?:\+\s*(\d[\d.,]*))?\s*(?:diamantes?|diamonds?)/i;

/** Cantidad de diamantes que muestra la tarjeta, tomada del nombre del producto. */
function parseAmount(name: string): { main: string; bonus: string | null } | null {
  const match = name.match(AMOUNT_PATTERN);
  if (match) return { main: match[1], bonus: match[2] ?? null };
  return null;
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

function PackageCard({
  item,
  selected,
  index,
  onSelect,
}: {
  item: FreeFireItem;
  selected: boolean;
  index: number;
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
      className={`ffx-card${selected ? ' is-selected' : ''}${soldOut ? ' is-sold' : ''}`}
      style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}
    >
      {selected ? (
        <span className="ffx-check" aria-hidden="true">
          <CheckMark />
        </span>
      ) : null}
      {item.discountPercent > 0 ? <span className="ffx-off">-{item.discountPercent}%</span> : null}

      <span className="ffx-media">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" loading="lazy" />
        ) : (
          <span className="ffx-media-fallback">
            <DiamondIcon />
          </span>
        )}
      </span>

      {amount ? (
        <span className="ffx-amount">
          {amount.main}
          <span className="ffx-unit">diamantes</span>
          {amount.bonus ? <span className="ffx-bonus">+{amount.bonus} gratis</span> : null}
        </span>
      ) : null}

      <span className="ffx-name">{item.name}</span>

      <span className="ffx-price-row">
        <span className="ffx-price">{formatPEN(item.priceCents)}</span>
        {item.comparePriceCents && item.comparePriceCents > item.priceCents ? (
          <span className="ffx-compare">{formatPEN(item.comparePriceCents)}</span>
        ) : null}
      </span>

      {soldOut ? <span className="ffx-sold">Agotado</span> : null}
    </button>
  );
}

function Group({
  title,
  subtitle,
  icon,
  items,
  selectedId,
  onSelect,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  items: FreeFireItem[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section>
      <div className="ffx-head">
        <div className="ffx-head-left">
          <span className="ffx-icon">{icon}</span>
          <div className="min-w-0">
            <h2 className="ffx-title">{title}</h2>
            <p className="ffx-sub">{subtitle}</p>
          </div>
        </div>
        <span className="ffx-count">
          {items.length} {items.length === 1 ? 'opción' : 'opciones'}
        </span>
      </div>
      <div className="ffx-grid">
        {items.map((item, index) => (
          <PackageCard
            key={item.id}
            item={item}
            index={index}
            selected={item.id === selectedId}
            onSelect={onSelect}
          />
        ))}
      </div>
    </section>
  );
}

/**
 * Sección de Free Fire: DIAMANTES y EXTRAS.
 *
 * La selección ocurre en la misma pantalla (ninguna tarjeta abre el detalle del
 * producto) y la compra sigue usando la acción del carrito de siempre, que
 * valida el ID del jugador y el stock en el servidor.
 */
export default function FreeFirePicker({
  diamonds,
  extras,
  backPath,
  savedFreeFireId,
  fieldLabel,
  fieldHint,
  fieldPlaceholder,
  idMin,
  idMax,
}: {
  diamonds: FreeFireItem[];
  extras: FreeFireItem[];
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

  const selected = useMemo(
    () => [...diamonds, ...extras].find((item) => item.id === selectedId) ?? null,
    [diamonds, extras, selectedId],
  );
  const selectedIsDiamond = selected ? diamonds.some((item) => item.id === selected.id) : false;
  const digits = playerId.replace(/[^0-9]/g, '');
  const idReady = digits.length >= idMin;

  const summary = selected ? (
    <div className="ffx-summary">
      <div className="ffx-summary-head">
        <span className="ffx-thumb">
          {selected.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={selected.imageUrl} alt="" loading="lazy" />
          ) : (
            <DiamondIcon />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="ffx-label">Tu selección</p>
          <p className="ffx-sel-name">{selected.name}</p>
          <p className="ffx-sel-price">{formatPEN(selected.priceCents)}</p>
          <p className="mt-0.5 text-[0.66rem] text-slate-400">
            Toca otra tarjeta para cambiar tu selección.
          </p>
        </div>
      </div>

      <form action={addToCartAction} className="ffx-form">
        <input type="hidden" name="product_id" value={selected.id} />
        <input type="hidden" name="quantity" value={1} />
        <input type="hidden" name="back" value={backPath} />
        <div>
          <label htmlFor="ffx_player_id" className="label">
            {fieldLabel} <span className="text-amber-300">*</span>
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
            className="input"
            aria-describedby="ffx_player_id_hint"
          />
          <p id="ffx_player_id_hint" className="ffx-hint">
            {idReady
              ? fieldHint
              : `Ingresa tu ${fieldLabel} (mínimo ${idMin} dígitos) para continuar.`}
          </p>
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={!idReady}>
          Continuar con la compra · {formatPEN(selected.priceCents)}
        </button>
      </form>
    </div>
  ) : null;

  return (
    <div className="ffx-sections">
      <Group
        title="Diamantes"
        subtitle="Recargas directas a tu cuenta de Free Fire"
        icon={<DiamondIcon />}
        items={diamonds}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />

      {selectedIsDiamond ? summary : null}

      <Group
        title="Extras"
        subtitle="Pases, fragmentos, cajas y membresías"
        icon={<GiftIcon />}
        items={extras}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />

      {selected && !selectedIsDiamond ? summary : null}

      {!selected ? (
        <p className="ffx-empty">
          Toca un producto para seleccionarlo aquí mismo y continuar con tu ID de Free Fire.
        </p>
      ) : null}
    </div>
  );
}
