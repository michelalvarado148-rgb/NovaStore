'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import {
  addFreeFireSection,
  deleteFreeFireSection,
  findFreeFireRootCategoryId,
  moveFreeFireSection,
  renameFreeFireSection,
  setProductFreeFireSection,
} from '@/lib/freefire-sections';

const BACK = '/admin/freefire';

function back(message: string, type: 'ok' | 'error' = 'error'): never {
  redirect(`${BACK}?${type}=${encodeURIComponent(message)}`);
}

/** El cambio se ve de inmediato en la tienda y en el panel. */
function refreshStore(): void {
  revalidatePath('/', 'layout');
  revalidatePath(BACK);
}

export async function addFreeFireSectionAction(formData: FormData) {
  await requireAdmin(BACK);

  const result = addFreeFireSection(
    findFreeFireRootCategoryId(),
    String(formData.get('title') ?? ''),
  );
  if (!result.ok) back(result.error);

  refreshStore();
  back(`Sección «${result.section.title}» creada.`, 'ok');
}

export async function renameFreeFireSectionAction(formData: FormData) {
  await requireAdmin(BACK);

  const result = renameFreeFireSection(
    findFreeFireRootCategoryId(),
    String(formData.get('id') ?? ''),
    String(formData.get('title') ?? ''),
  );
  if (!result.ok) back(result.error);

  refreshStore();
  back('Nombre de la sección actualizado.', 'ok');
}

export async function moveFreeFireSectionAction(formData: FormData) {
  await requireAdmin(BACK);

  const direction = String(formData.get('direction') ?? 'up') === 'down' ? 'down' : 'up';
  const result = moveFreeFireSection(
    findFreeFireRootCategoryId(),
    String(formData.get('id') ?? ''),
    direction,
  );
  if (!result.ok) back(result.error);

  refreshStore();
  back('Orden de las secciones actualizado.', 'ok');
}

export async function deleteFreeFireSectionAction(formData: FormData) {
  await requireAdmin(BACK);

  const result = deleteFreeFireSection(
    findFreeFireRootCategoryId(),
    String(formData.get('id') ?? ''),
  );
  if (!result.ok) back(result.error);

  refreshStore();
  back(
    result.movedProducts > 0
      ? `Sección eliminada. ${result.movedProducts} producto(s) se movieron automáticamente a otra sección.`
      : 'Sección eliminada.',
    'ok',
  );
}

/** Guarda la sección elegida para cada producto del formulario. */
export async function saveFreeFireAssignmentsAction(formData: FormData) {
  await requireAdmin(BACK);

  const rootId = findFreeFireRootCategoryId();
  let saved = 0;

  for (const [key, value] of formData.entries()) {
    if (!key.startsWith('section_')) continue;
    const productId = Number(key.slice('section_'.length));
    if (!Number.isInteger(productId) || productId <= 0) continue;
    const sectionId = String(value ?? '').trim();
    const result = setProductFreeFireSection(rootId, productId, sectionId === '' ? null : sectionId);
    if (!result.ok) back(result.error);
    saved += 1;
  }

  refreshStore();
  back(
    saved > 0
      ? 'Secciones de los productos guardadas. Revisa la tienda: cada producto aparece bajo su título.'
      : 'No se recibieron productos para guardar.',
    'ok',
  );
}
