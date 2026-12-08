'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { isVirtualNumberStatus } from '@/lib/virtual-numbers';
import {
  assignVirtualNumberToOrder,
  deleteVirtualNumber,
  reserveVirtualNumberForOrder,
  saveVirtualNumber,
  setVirtualNumberStatus,
} from '@/lib/virtual-numbers';

function toCents(value: FormDataEntryValue | null): number {
  const raw = String(value ?? '').replace(',', '.').trim();
  if (raw === '') return 0;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

function toInt(value: FormDataEntryValue | null): number | null {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isInteger(parsed) ? parsed : null;
}

function back(target: string, kind: 'ok' | 'error', message: string): never {
  redirect(`${target}?${kind}=${encodeURIComponent(message)}`);
}

/** Registra un número nuevo o actualiza uno existente del inventario. */
export async function saveVirtualNumberAction(formData: FormData): Promise<void> {
  await requireAdmin('/admin/numeros');

  const rawId = toInt(formData.get('number_id'));
  const id = rawId && rawId > 0 ? rawId : undefined;
  const status = String(formData.get('status') ?? 'disponible');

  const result = saveVirtualNumber(
    {
      productId: toInt(formData.get('product_id')),
      country: String(formData.get('country') ?? ''),
      service: String(formData.get('service') ?? ''),
      phone: String(formData.get('phone') ?? ''),
      provider: String(formData.get('provider') ?? ''),
      priceCents: toCents(formData.get('price')),
      durationLabel: String(formData.get('duration') ?? ''),
      status: isVirtualNumberStatus(status) ? status : 'disponible',
      notes: String(formData.get('notes') ?? ''),
    },
    id,
  );

  revalidatePath('/admin/numeros');
  revalidatePath('/categoria/numeros-virtuales');
  revalidatePath('/categoria');

  if (!result.ok) back('/admin/numeros', 'error', result.error);
  back('/admin/numeros', 'ok', id ? 'Número actualizado correctamente.' : 'Número registrado correctamente.');
}

/** Cambia el estado de un número (Disponible, Reservado o Vendido). */
export async function updateVirtualNumberStatusAction(formData: FormData): Promise<void> {
  await requireAdmin('/admin/numeros');

  const id = toInt(formData.get('number_id'));
  const status = String(formData.get('status') ?? '');
  if (!id || !isVirtualNumberStatus(status)) {
    back('/admin/numeros', 'error', 'Selecciona un estado válido.');
  }

  const result = setVirtualNumberStatus(id, status);
  revalidatePath('/admin/numeros');
  revalidatePath('/categoria/numeros-virtuales');

  if (!result.ok) back('/admin/numeros', 'error', result.error);
  back('/admin/numeros', 'ok', 'Estado actualizado.');
}

export async function deleteVirtualNumberAction(formData: FormData): Promise<void> {
  await requireAdmin('/admin/numeros');

  const id = toInt(formData.get('number_id'));
  if (!id) back('/admin/numeros', 'error', 'Número no válido.');

  const result = deleteVirtualNumber(id);
  revalidatePath('/admin/numeros');
  revalidatePath('/categoria/numeros-virtuales');

  if (!result.ok) back('/admin/numeros', 'error', result.error);
  back('/admin/numeros', 'ok', 'Número eliminado del inventario.');
}

/**
 * Asigna un número a un pedido. Con mode=asignar queda vendido, el pedido se
 * marca entregado y los datos se muestran al cliente en «Mis compras».
 * Con mode=reservar solo queda apartado para ese pedido.
 */
export async function assignVirtualNumberAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin('/admin/pedidos');

  const orderId = toInt(formData.get('order_id'));
  const numberId = toInt(formData.get('number_id'));
  const mode = String(formData.get('mode') ?? 'asignar');

  if (!orderId) back('/admin/pedidos', 'error', 'Pedido no válido.');
  const target = `/admin/pedidos/${orderId}`;
  if (!numberId) back(target, 'error', 'Selecciona un número disponible.');

  const result =
    mode === 'reservar'
      ? reserveVirtualNumberForOrder(orderId, numberId)
      : assignVirtualNumberToOrder(orderId, numberId, admin.id);

  revalidatePath('/admin/numeros');
  revalidatePath(`/admin/pedidos/${orderId}`);
  revalidatePath('/admin/pedidos');
  revalidatePath('/cuenta/pedidos');
  revalidatePath('/categoria/numeros-virtuales');

  if (!result.ok) back(target, 'error', result.error);

  back(
    target,
    'ok',
    mode === 'reservar'
      ? 'Número reservado para este pedido.'
      : 'Número asignado y entregado. El cliente puede verlo en «Mis compras».',
  );
}
