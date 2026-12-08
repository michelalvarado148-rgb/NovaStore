import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getOrderById } from '@/lib/orders';
import { readDuration } from '@/lib/product-duration';
import { restoreStockAction, updateOrderAction, deleteOrderDeliveryAction } from '@/app/actions/admin';
import { assignVirtualNumberAction } from '@/app/actions/virtual-numbers';
import { getOrderDelivery } from '@/lib/deliveries';
import { getVirtualNumbersForOrder, listAssignableNumbers, listVirtualNumbers } from '@/lib/virtual-numbers';
import OrderDeliveryForm from '@/components/admin/OrderDeliveryForm';
import OrderNoticeAnswers from '@/components/OrderNoticeAnswers';
import ProductDurationBadge from '@/components/ProductDurationBadge';
import FreeFirePlayerId from '@/components/FreeFirePlayerId';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  formatDateTime,
  formatPEN,
  statusTone,
} from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Revisar pedido' };

export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const order = getOrderById(Number(id));
  if (!order) notFound();
  const delivery = getOrderDelivery(order.id);

  // Números virtuales: solo aparecen en pedidos de esa categoría.
  const orderProductIds = order.items
    .map((item) => item.product_id)
    .filter((value): value is number => typeof value === 'number' && value > 0);
  const orderNumbers = getVirtualNumbersForOrder(order.id);
  const allNumbers = listVirtualNumbers();
  const isNumberOrder =
    orderNumbers.length > 0 ||
    allNumbers.some((item) => item.product_id !== null && orderProductIds.includes(item.product_id));
  const assignable = isNumberOrder ? listAssignableNumbers(orderProductIds) : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-mono text-lg font-black text-white">{order.order_number}</h1>
          <p className="text-xs text-slate-400">Creado el {formatDateTime(order.created_at)}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`badge ${statusTone(order.status)}`}>{ORDER_STATUS_LABELS[order.status]}</span>
          <span className={`badge ${statusTone(order.payment_status)}`}>
            {PAYMENT_STATUS_LABELS[order.payment_status]}
          </span>
          <Link href="/admin/pedidos" className="btn btn-ghost btn-sm">Volver</Link>
        </div>
      </div>

      {query.ok ? <p className="alert alert-ok">{query.ok}</p> : null}
      {query.error ? <p className="alert alert-error">{query.error}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <section className="panel p-5">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.14em] text-purple-300">Productos</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Cant.</th>
                <th>Precio</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <p className="text-sm text-white">{item.product_name}</p>
                    {item.variant_name ? (
                      <p className="text-[0.7rem] text-slate-500">{item.variant_name}</p>
                    ) : null}
                    {item.option_name ? (
                      <p className="text-[0.7rem] font-semibold text-fuchsia-300">{item.option_name}</p>
                    ) : null}
                    {readDuration(item.product_id ?? 0)?.label ? (
                      <p className="pt-1">
                        <ProductDurationBadge label={readDuration(item.product_id ?? 0)!.label} />
                      </p>
                    ) : null}
                  </td>
                  <td className="text-slate-300">{item.quantity}</td>
                  <td className="whitespace-nowrap text-slate-300">{formatPEN(item.unit_price_cents)}</td>
                  <td className="whitespace-nowrap font-semibold text-white">
                    {formatPEN(item.unit_price_cents * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex justify-between text-slate-400">
              <dt>Subtotal</dt>
              <dd>{formatPEN(order.subtotal_cents)}</dd>
            </div>
            <div className="flex justify-between text-slate-400">
              <dt>Descuento</dt>
              <dd>-{formatPEN(order.discount_cents)}</dd>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-1 text-base font-black text-white">
              <dt>Total</dt>
              <dd>{formatPEN(order.total_cents)}</dd>
            </div>
          </dl>

          <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-sm">
            <p className="text-slate-300"><strong className="text-white">Cliente:</strong> {order.customer_name}</p>
            <p className="text-slate-300"><strong className="text-white">Correo:</strong> {order.contact_email}</p>
            {order.contact_phone ? (
              <p className="text-slate-300"><strong className="text-white">Teléfono:</strong> {order.contact_phone}</p>
            ) : null}
            <p className="text-slate-300"><strong className="text-white">Método de pago:</strong> {order.payment_method}</p>
            {order.customer_note ? (
              <p className="mt-1 text-slate-400">Nota del cliente: {order.customer_note}</p>
            ) : null}
          </div>

          <div className="mt-4">
            <FreeFirePlayerId orderNumber={order.order_number} />
          </div>

          <div className="mt-4">
            <OrderNoticeAnswers orderNumber={order.order_number} />
          </div>

          <div className="mt-4">
            <p className="mb-2 text-sm font-bold text-white">Comprobante de pago</p>
            {order.proof ? (
              <div className="space-y-2">
                <a
                  href={`/api/comprobante/${order.proof.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-outline btn-sm"
                >
                  Ver imagen adjunta
                </a>
                <p className="text-[0.7rem] text-slate-500">
                  {order.proof.file_name ?? 'comprobante'} · {(order.proof.size_bytes / 1024).toFixed(0)} KB
                </p>
              </div>
            ) : (
              <p className="text-sm text-amber-300">El cliente aún no adjuntó comprobante.</p>
            )}
          </div>
        </section>

        <section className="space-y-4">
          <form action={updateOrderAction} className="panel space-y-3 p-5">
            <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-purple-300">
              Verificación del pedido
            </h2>
            <input type="hidden" name="order_id" value={order.id} />
            <input type="hidden" name="user_id" value={order.user_id} />
            <input type="hidden" name="total_cents" value={order.total_cents} />

            <label className="field">
              <span>Estado del pedido</span>
              <select name="status" defaultValue={order.status}>
                {Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Estado del pago</span>
              <select name="payment_status" defaultValue={order.payment_status}>
                {Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Nota interna / mensaje al cliente</span>
              <textarea name="admin_note" rows={3} defaultValue={order.admin_note ?? ''} />
            </label>

            <label className="flex items-start gap-2 text-xs text-slate-300">
              <input type="checkbox" name="restore_stock" className="mt-0.5" />
              Restaurar stock de los productos de este pedido (si rechazas o cancelas)
            </label>

            <label className="flex items-start gap-2 text-xs text-slate-300">
              <input type="checkbox" name="credit_balance" className="mt-0.5" />
              Abonar el total del pedido al saldo del cliente como reembolso
            </label>

            <button type="submit" className="btn btn-primary w-full">Guardar verificación</button>
          </form>

          <form action={restoreStockAction} className="panel p-4">
            <input type="hidden" name="order_id" value={order.id} />
            <p className="mb-2 text-xs text-slate-400">
              Usa esta opción solo si necesitas devolver el stock al catálogo sin cambiar el estado.
            </p>
            <button type="submit" className="btn btn-outline btn-sm w-full">Restaurar stock</button>
          </form>
        </section>
      </div>

      <section className="panel mt-5 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-purple-300">
            Datos de entrega para el cliente
          </h2>
          {delivery ? (
            <form action={deleteOrderDeliveryAction}>
              <input type="hidden" name="order_id" value={order.id} />
              <button type="submit" className="btn btn-ghost btn-xs">
                Eliminar datos de entrega
              </button>
            </form>
          ) : null}
        </div>
        <p className="mb-3 text-xs text-slate-400">
          Escribe lo que recibe el cliente (correo, contraseña, perfil, PIN, fecha de vencimiento) y
          las instrucciones de uso. Cuando el pedido esté entregado, el cliente verá estos datos con
          el icono de ojo en «Mis compras» y podrá copiar cada uno.
        </p>
        <OrderDeliveryForm
          orderId={order.id}
          initialFields={delivery?.fields ?? []}
          initialInstructions={delivery?.instructions ?? ''}
          delivered={order.status === 'entregado'}
        />
      </section>

      {isNumberOrder ? (
        <section className="panel mt-5 p-5">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-purple-300">
            Número virtual del pedido
          </h2>
          <p className="mb-3 mt-1 text-xs text-slate-400">
            Confirma el pago y asigna un número disponible. Al asignarlo, el número queda vendido, el
            pedido pasa a entregado y el cliente ve el número en «Mis compras». La entrega es manual.
          </p>

          {orderNumbers.length > 0 ? (
            <ul className="mb-4 space-y-2 text-sm">
              {orderNumbers.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2"
                >
                  <span className="font-mono text-white">{item.phone}</span>
                  <span className="text-xs text-slate-400">
                    {item.country} · {item.service}
                    {item.duration_label ? ` · ${item.duration_label}` : ''}
                  </span>
                  <span
                    className={
                      item.status === 'vendido'
                        ? 'badge badge-ok'
                        : 'badge'
                    }
                  >
                    {item.status === 'vendido' ? 'Vendido / entregado' : 'Reservado'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-4 text-xs text-amber-300">Todavía no hay un número asignado a este pedido.</p>
          )}

          {assignable.length === 0 ? (
            <p className="text-sm text-slate-400">
              No hay números disponibles en el inventario. Registra uno en «Números virtuales».
            </p>
          ) : (
            <form action={assignVirtualNumberAction} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="order_id" value={order.id} />
              <label className="field flex-1">
                <span>Número disponible</span>
                <select name="number_id" defaultValue="" required className="w-full">
                  <option value="" disabled>
                    Selecciona un número
                  </option>
                  {assignable.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.country} · {item.service} · {item.phone}
                      {item.duration_label ? ` · ${item.duration_label}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" name="mode" value="asignar" className="btn btn-primary">
                Asignar y entregar
              </button>
              <button type="submit" name="mode" value="reservar" className="btn btn-ghost">
                Solo reservar
              </button>
            </form>
          )}
        </section>
      ) : null}
    </div>
  );
}
