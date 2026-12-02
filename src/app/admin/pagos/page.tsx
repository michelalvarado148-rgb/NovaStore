import { listAdminPaymentMethods } from '@/lib/admin';
import { savePaymentMethodAction, savePlinDetailsAction } from '@/app/actions/admin';
import { getMethodPaymentCards } from '@/lib/method-payments';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Métodos de pago' };

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const params = await searchParams;
  const methods = listAdminPaymentMethods();
  const plinCard = getMethodPaymentCards().find((card) => card.code === 'plin');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black text-white">Métodos de pago</h1>
        <p className="text-sm text-slate-400">
          Configura los datos de cuenta que verá el cliente al pagar con Yape, Plin o tarjeta. Los pagos
          siempre quedan pendientes hasta la verificación manual del administrador.
        </p>
      </div>

      {params.ok ? <p className="alert alert-ok">{params.ok}</p> : null}
      {params.error ? <p className="alert alert-error">{params.error}</p> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {methods.map((method) => (
          <div key={method.id} className="space-y-3">
            <form action={savePaymentMethodAction} className="panel space-y-3 p-5">
              <input type="hidden" name="id" value={method.id} />
              <div className="flex items-center justify-between">
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-purple-300">
                  {method.code}
                </p>
                <span className={`badge ${method.is_enabled ? 'badge-success' : 'badge-muted'}`}>
                  {method.is_enabled ? 'Habilitado' : 'Deshabilitado'}
                </span>
              </div>

              <label className="field">
                <span>Nombre visible</span>
                <input name="name" defaultValue={method.name} required />
              </label>

              <label className="field">
                <span>Descripción corta</span>
                <input name="description" defaultValue={method.description} />
              </label>

              <label className="field">
                <span>Datos de la cuenta / número</span>
                <textarea name="account_info" rows={2} defaultValue={method.account_info} />
              </label>

              <label className="field">
                <span>Instrucciones para el cliente</span>
                <textarea name="instructions" rows={3} defaultValue={method.instructions} />
              </label>

              <div className="flex items-end gap-3">
                <label className="field w-24">
                  <span>Orden</span>
                  <input name="position" inputMode="numeric" defaultValue={method.position} />
                </label>
                <label className="flex items-center gap-2 pb-2 text-sm text-slate-300">
                  <input type="checkbox" name="is_enabled" defaultChecked={method.is_enabled === 1} />
                  Habilitado
                </label>
              </div>

              <button type="submit" className="btn btn-primary btn-sm w-full">Guardar método</button>
            </form>

            {method.code === 'plin' && method.is_enabled ? (
              <form action={savePlinDetailsAction} className="panel space-y-3 border-orange-500/30 p-5">
                <div>
                  <p className="text-sm font-black text-white">Tarjeta PLIN del checkout</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Titular y número que el cliente ve al confirmar un pedido con PLIN. Si dejas el
                    número vacío se usa el de «Datos de la cuenta». Los cambios se aplican al instante.
                  </p>
                </div>

                <label className="field">
                  <span>Nombre del titular de PLIN</span>
                  <input
                    name="holder"
                    defaultValue={plinCard?.holder ?? ''}
                    maxLength={80}
                    placeholder="Ej. Nombre Apellido"
                  />
                </label>

                <label className="field">
                  <span>Número de pago PLIN</span>
                  <input
                    name="phone"
                    defaultValue={plinCard?.phone ?? ''}
                    maxLength={40}
                    inputMode="tel"
                    placeholder="Ej. 987 654 321"
                  />
                </label>

                <button type="submit" className="btn btn-primary btn-sm w-full">
                  Guardar datos de PLIN
                </button>
              </form>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
