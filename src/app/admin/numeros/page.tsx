import Link from 'next/link';
import { getDb } from '@/lib/db';
import { formatPEN } from '@/lib/format';
import {
  VIRTUAL_NUMBER_SERVICES,
  VIRTUAL_NUMBER_STATUSES,
  listVirtualNumbers,
  virtualNumberStatusLabel,
} from '@/lib/virtual-numbers';
import {
  deleteVirtualNumberAction,
  saveVirtualNumberAction,
  updateVirtualNumberStatusAction,
} from '@/app/actions/virtual-numbers';

export const dynamic = 'force-dynamic';

type ProductRow = { id: number; name: string; category_name: string | null };

const STATUS_STYLES: Record<string, string> = {
  disponible: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  reservado: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  vendido: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
};

export default async function AdminVirtualNumbersPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const params = await searchParams;
  const numbers = listVirtualNumbers();

  const counts = { disponible: 0, reservado: 0, vendido: 0 };
  for (const item of numbers) counts[item.status] += 1;

  const products = getDb()
    .prepare(
      `SELECT p.id, p.name, c.name AS category_name
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
        ORDER BY p.name COLLATE NOCASE`,
    )
    .all() as ProductRow[];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Números virtuales</h1>
          <p className="mt-1 text-sm text-slate-400">
            Registra tus números manualmente. El número real nunca se muestra en la tienda: solo se
            publican cuántos hay disponibles, su precio y su duración.
          </p>
        </div>
        <Link href="/admin/pedidos" className="btn btn-ghost">
          Ver pedidos
        </Link>
      </header>

      {params.ok ? (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {params.ok}
        </p>
      ) : null}
      {params.error ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {params.error}
        </p>
      ) : null}

      <div className="grid grid-cols-3 gap-3">
        {VIRTUAL_NUMBER_STATUSES.map((status) => (
          <div key={status.value} className="panel p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">{status.label}</p>
            <p className="mt-1 text-2xl font-semibold text-white">{counts[status.value]}</p>
          </div>
        ))}
      </div>

      <section className="panel p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
          Registrar número
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Asocia el producto del catálogo de «Números virtuales». Si todavía no existe, créalo en
          Productos y vuelve aquí.
        </p>

        <form action={saveVirtualNumberAction} className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-xs text-slate-400">
            Producto del catálogo
            <select name="product_id" className="input mt-1 w-full" defaultValue="">
              <option value="">Sin producto asociado</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                  {product.category_name ? ` · ${product.category_name}` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-400">
            País
            <input
              name="country"
              className="input mt-1 w-full"
              placeholder="Perú"
              maxLength={60}
              required
            />
          </label>

          <label className="text-xs text-slate-400">
            Tipo de número
            <select name="service" className="input mt-1 w-full" defaultValue="WhatsApp">
              {VIRTUAL_NUMBER_SERVICES.map((service) => (
                <option key={service} value={service}>
                  {service}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-400">
            Número (privado)
            <input
              name="phone"
              className="input mt-1 w-full"
              placeholder="+51 900 000 000"
              maxLength={32}
              required
            />
          </label>

          <label className="text-xs text-slate-400">
            Proveedor
            <input name="provider" className="input mt-1 w-full" placeholder="Proveedor interno" maxLength={60} />
          </label>

          <label className="text-xs text-slate-400">
            Precio en soles
            <input
              name="price"
              type="number"
              min="0"
              step="0.01"
              className="input mt-1 w-full"
              placeholder="12.00"
            />
          </label>

          <label className="text-xs text-slate-400">
            Duración
            <input
              name="duration"
              className="input mt-1 w-full"
              placeholder="1 mes / 15 días"
              maxLength={40}
            />
          </label>

          <label className="text-xs text-slate-400">
            Estado
            <select name="status" className="input mt-1 w-full" defaultValue="disponible">
              {VIRTUAL_NUMBER_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-400 md:col-span-2">
            Notas internas
            <input name="notes" className="input mt-1 w-full" placeholder="Opcional" maxLength={500} />
          </label>

          <div className="md:col-span-2">
            <button type="submit" className="btn btn-primary">
              Guardar número
            </button>
          </div>
        </form>
      </section>

      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/5 px-5 py-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
            Inventario ({numbers.length})
          </h2>
        </div>

        {numbers.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-400">
            Todavía no registraste números. Usa el formulario de arriba para agregar el primero.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/5 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-2">Número</th>
                  <th className="px-4 py-2">País / tipo</th>
                  <th className="px-4 py-2">Proveedor</th>
                  <th className="px-4 py-2">Precio</th>
                  <th className="px-4 py-2">Duración</th>
                  <th className="px-4 py-2">Estado</th>
                  <th className="px-4 py-2">Pedido</th>
                  <th className="px-4 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {numbers.map((item) => (
                  <tr key={item.id} className="border-t border-white/5 align-top">
                    <td className="px-4 py-3">
                      <p className="font-mono text-white">{item.phone}</p>
                      {item.product_name ? (
                        <p className="text-xs text-slate-500">{item.product_name}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      <p>{item.country}</p>
                      <p className="text-xs text-slate-500">{item.service}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-400">{item.provider || '—'}</td>
                    <td className="px-4 py-3 text-slate-300">{formatPEN(item.price_cents)}</td>
                    <td className="px-4 py-3 text-slate-400">{item.duration_label || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs ${
                          STATUS_STYLES[item.status] ?? ''
                        }`}
                      >
                        {virtualNumberStatusLabel(item.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {item.order_id ? (
                        <Link href={`/admin/pedidos/${item.order_id}`} className="text-sky-300 hover:underline">
                          {item.order_number ?? `#${item.order_id}`}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <form action={updateVirtualNumberStatusAction} className="flex items-center gap-2">
                          <input type="hidden" name="number_id" value={item.id} />
                          <select name="status" className="input w-32 py-1 text-xs" defaultValue={item.status}>
                            {VIRTUAL_NUMBER_STATUSES.map((status) => (
                              <option key={status.value} value={status.value}>
                                {status.label}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className="btn btn-ghost px-2 py-1 text-xs">
                            Cambiar
                          </button>
                        </form>

                        <form action={deleteVirtualNumberAction}>
                          <input type="hidden" name="number_id" value={item.id} />
                          <button
                            type="submit"
                            className="text-xs text-red-300 hover:underline"
                            disabled={Boolean(item.order_id)}
                            title={
                              item.order_id
                                ? 'Está asignado a un pedido: cámbialo a Disponible para poder eliminarlo'
                                : 'Eliminar del inventario'
                            }
                          >
                            Eliminar
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
