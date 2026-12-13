'use server';

import { guardStoreOpen } from '@/lib/maintenance';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { getCart } from '@/lib/cart';
import { getPaymentMethods } from '@/lib/catalog';
import { SALDO_METHOD, placeOrder } from '@/lib/orders';
import { getActiveNotices, saveOrderNoticeAnswers } from '@/lib/product-notice';
import {
  FREE_FIRE_FIELD_LABEL,
  isFreeFireProduct,
  saveFreeFireId,
  validateFreeFireId,
  withFreeFireNotices,
} from '@/lib/freefire';
import {
  MAX_FIELD_VALUE,
  type NoticeAnswerPayload,
  type OrderNoticeAnswer,
} from '@/lib/notice-meta';
import { notifyAdminNewOrder } from '@/lib/push';

export async function placeOrderAction(formData: FormData) {
  await guardStoreOpen();
  const user = await requireUser('/checkout');
  const paymentMethod = String(formData.get('payment_method') ?? '').trim();
  const contactEmail = String(formData.get('contact_email') ?? '').trim();
  const contactPhone = String(formData.get('contact_phone') ?? '').trim();
  const customerNote = String(formData.get('customer_note') ?? '').trim().slice(0, 500);
  const idempotencyKey = String(formData.get('idempotency_key') ?? '').trim() || randomUUID();

  // Declaración con retorno `never`: corta el flujo y TypeScript descarta la rama de error.
  function fail(message: string): never {
    redirect(`/checkout?error=${encodeURIComponent(message)}`);
  }

  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(contactEmail)) {
    fail('Ingresa un correo de contacto válido.');
  }
  if (!/^[0-9+\s()-]{6,20}$/.test(contactPhone)) {
    fail('Ingresa un teléfono de contacto válido.');
  }

  const method = getPaymentMethods(true).find((item) => item.code === paymentMethod);
  if (!method) {
    fail('Selecciona un método de pago válido.');
  }
  // El checkout cobra únicamente con el saldo NovaStore: no hay métodos externos
  // ni comprobante. Las recargas siguen disponibles en «Añadir saldo».
  if (method.code !== SALDO_METHOD) {
    fail('El pago con tu saldo NEXUS MARKET es el único método disponible. Recarga tu saldo para continuar.');
  }

  const cart = await getCart();
  if (cart.lines.length === 0) {
    fail('Tu carrito está vacío.');
  }

  // Avisos y requisitos por producto: se validan aquí, en el servidor, antes de
  // cobrar el saldo o registrar el pedido con un método externo.
  const noticeMap = withFreeFireNotices(
    getActiveNotices(cart.lines.map((line) => line.product_id)),
    cart.lines,
  );
  const noticeAnswers: OrderNoticeAnswer[] = [];
  let freeFireIdToRemember = '';
  if (noticeMap.size > 0) {
    let payload: NoticeAnswerPayload[] = [];
    try {
      const parsed = JSON.parse(String(formData.get('notice_answers') ?? '[]'));
      if (Array.isArray(parsed)) payload = parsed as NoticeAnswerPayload[];
    } catch {
      payload = [];
    }

    const provided = new Map<number, Map<string, string>>();
    for (const item of payload) {
      const productId = Number(item?.productId);
      if (!Number.isInteger(productId)) continue;
      const values = new Map<string, string>();
      for (const value of Array.isArray(item?.values) ? item.values : []) {
        const label = String(value?.label ?? '').trim();
        if (!label) continue;
        values.set(label, String(value?.value ?? '').trim().slice(0, MAX_FIELD_VALUE));
      }
      provided.set(productId, values);
    }

    const names = new Map<number, string>();
    for (const line of cart.lines) {
      if (!names.has(line.product_id)) names.set(line.product_id, line.name);
    }

    for (const [productId, notice] of noticeMap) {
      const productName = names.get(productId) ?? 'Producto';
      const values = provided.get(productId);
      if (!values) {
        fail(`Debes leer y confirmar el aviso de "${productName}" antes de continuar.`);
      }
      const answers = notice.fields.map((field) => ({
        label: field.label,
        required: field.required,
        value: (values.get(field.label) ?? '').slice(0, MAX_FIELD_VALUE),
      }));
      const missing = answers.find((answer) => answer.required && !answer.value);
      if (missing) {
        fail(`Completa el dato "${missing.label}" para "${productName}".`);
      }

      // El ID de Free Fire se valida además en formato (solo dígitos y una
      // longitud razonable) para que el administrador reciba un dato usable.
      if (isFreeFireProduct(productId)) {
        const answer = answers.find((item) => item.label === FREE_FIRE_FIELD_LABEL);
        const checked = validateFreeFireId(answer?.value ?? '');
        if (!checked.ok) fail(checked.error);
        if (answer) answer.value = checked.value;
        freeFireIdToRemember = checked.value;
      }
      noticeAnswers.push({
        productId,
        productName,
        type: notice.type,
        message: notice.message,
        deliveryTime: notice.deliveryTime,
        values: answers,
        acknowledgedAt: new Date().toISOString(),
      });
    }
  }

  const result = placeOrder({
    userId: user.id,
    paymentMethod: method.code,
    contactEmail,
    contactPhone,
    customerNote,
    idempotencyKey,
    proof: null,
  });

  revalidatePath('/', 'layout');
  if (!result.ok) {
    redirect(`/checkout?error=${encodeURIComponent(result.error)}`);
  }

  // Los avisos aceptados y los datos del cliente quedan guardados con el pedido.
  if (!result.duplicated && noticeAnswers.length > 0) {
    saveOrderNoticeAnswers(result.orderNumber, noticeAnswers);
  }

  // El ID queda recordado en la cuenta del cliente para su próxima compra.
  if (!result.duplicated && freeFireIdToRemember) {
    saveFreeFireId(user.id, freeFireIdToRemember);
  }

  // Aviso al teléfono del administrador. Un pedido repetido no vuelve a notificar
  // y un fallo de push nunca impide registrar la compra.
  if (!result.duplicated) {
    try {
      await notifyAdminNewOrder({
        orderNumber: result.orderNumber,
        totalCents: result.totalCents,
        methodName: method.name,
      });
    } catch (error) {
      console.warn(
        '[novastore] no se pudo enviar la notificación push del pedido:',
        error instanceof Error ? error.message : String(error),
      );
    }
  }
  redirect(`/pedido/${result.orderNumber}?nuevo=1`);
}
