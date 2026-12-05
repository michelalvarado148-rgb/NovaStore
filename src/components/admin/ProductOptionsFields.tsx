'use client';

import { useState } from 'react';
import ImagePicker from '@/components/admin/ImagePicker';
import { centsToInput } from '@/lib/format';

export type OptionDraft = {
  id: number;
  name: string;
  price_cents: number;
  compare_price_cents: number | null;
  image_url: string | null;
};

type Row = OptionDraft & { key: string };

let counter = 0;
function nextKey(): string {
  counter += 1;
  return `opt-${counter}-${Date.now()}`;
}

/**
 * Selector «Producto normal / Producto con opciones internas» y editor de las
 * opciones (nombre, precio, precio anterior opcional e imagen opcional).
 *
 * Envía al servidor `product_type=options|normal` y, por cada opción, los campos
 * `option_id`, `option_name`, `option_price`, `option_compare` y `option_image`.
 */
export default function ProductOptionsFields({
  initial = [],
  initialEnabled = false,
}: {
  initial?: OptionDraft[];
  initialEnabled?: boolean;
}) {
  const [mode, setMode] = useState<'normal' | 'options'>(initialEnabled ? 'options' : 'normal');
  const [rows, setRows] = useState<Row[]>(() => {
    const base = initial.map((option) => ({ ...option, key: nextKey() }));
    if (base.length === 0) {
      return [{ id: 0, name: '', price_cents: 0, compare_price_cents: null, image_url: null, key: nextKey() }];
    }
    return base;
  });

  function addRow() {
    setRows((current) => [
      ...current,
      { id: 0, name: '', price_cents: 0, compare_price_cents: null, image_url: null, key: nextKey() },
    ]);
  }

  function removeRow(key: string) {
    setRows((current) => (current.length === 1 ? current : current.filter((row) => row.key !== key)));
  }

  return (
    <div className="rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/[0.06] p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-fuchsia-300">
        Productos con opciones internas
      </p>

      <input type="hidden" name="product_type" value={mode} />

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setMode('normal')}
          aria-pressed={mode === 'normal'}
          className={`po-type ${mode === 'normal' ? 'is-on' : ''}`}
        >
          <span className="po-type-title">Producto normal</span>
          <span className="po-type-desc">Un solo precio, compra directa.</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('options')}
          aria-pressed={mode === 'options'}
          className={`po-type ${mode === 'options' ? 'is-on' : ''}`}
        >
          <span className="po-type-title">Producto con opciones internas</span>
          <span className="po-type-desc">El cliente elige entre varias opciones con precio propio.</span>
        </button>
      </div>

      {mode === 'options' ? (
        <div className="mt-4 space-y-3">
          {rows.map((row, index) => (
            <div key={row.key} className="po-row">
              <input type="hidden" name="option_id" value={row.id} />
              <div className="grid gap-2 sm:grid-cols-[1.6fr_0.8fr_0.8fr]">
                <label className="field">
                  <span>Nombre de la opción</span>
                  <input
                    name="option_name"
                    defaultValue={row.name}
                    maxLength={80}
                    placeholder={`Opción ${index + 1} (ej. 30 Fragmentos)`}
                  />
                </label>
                <label className="field">
                  <span>Precio de venta (S/)</span>
                  <input
                    name="option_price"
                    inputMode="decimal"
                    defaultValue={row.price_cents ? centsToInput(row.price_cents) : ''}
                    placeholder="9.90"
                  />
                </label>
                <label className="field">
                  <span>Precio anterior (opcional)</span>
                  <input
                    name="option_compare"
                    inputMode="decimal"
                    defaultValue={
                      row.compare_price_cents ? centsToInput(row.compare_price_cents) : ''
                    }
                    placeholder="14.90"
                  />
                </label>
              </div>
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <div className="min-w-[12rem] flex-1">
                  <ImagePicker
                    label="Imagen de la opción (opcional)"
                    folder="opciones"
                    name="option_image"
                    defaultValue={row.image_url ?? ''}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  className="btn btn-ghost btn-sm text-rose-300"
                  disabled={rows.length === 1}
                >
                  Quitar
                </button>
              </div>
            </div>
          ))}

          <button type="button" onClick={addRow} className="btn btn-ghost btn-sm">
            + Agregar otra opción
          </button>

          <p className="text-[0.7rem] leading-relaxed text-slate-500">
            En el catálogo este producto mostrará el botón <strong className="text-slate-300">SELECCIONAR</strong>,
            que abre la lista de opciones. Al elegir una, se agrega al carrito con su nombre y precio exactos.
          </p>
        </div>
      ) : (
        <p className="mt-3 text-[0.7rem] leading-relaxed text-slate-500">
          El producto se vende con su precio único, como hasta ahora. Al cambiar a «con opciones internas» se
          usan las opciones que configures.
        </p>
      )}
    </div>
  );
}
