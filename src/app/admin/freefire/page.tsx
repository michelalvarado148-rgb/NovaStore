import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { formatPEN } from '@/lib/format';
import {
  findFreeFireRootCategoryId,
  freeFireRootName,
  listFreeFireProducts,
  readFreeFireSections,
} from '@/lib/freefire-sections';
import {
  addFreeFireSectionAction,
  deleteFreeFireSectionAction,
  moveFreeFireSectionAction,
  renameFreeFireSectionAction,
  saveFreeFireAssignmentsAction,
} from '@/app/actions/freefire';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Secciones de Free Fire' };

export default async function AdminFreeFireSectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  await requireAdmin('/admin/freefire');

  const params = await searchParams;
  const rootId = findFreeFireRootCategoryId();
  const rootName = freeFireRootName(rootId);
  const sections = readFreeFireSections(rootId);
  const products = listFreeFireProducts(rootId);

  const countBySection = new Map<string, number>();
  for (const product of products) {
    countBySection.set(product.sectionId, (countBySection.get(product.sectionId) ?? 0) + 1);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-xl font-black text-white">Secciones de {rootName}</h1>
        <Link href="/admin/productos" className="btn btn-ghost btn-sm">
          Gestionar productos
        </Link>
      </div>

      <p className="text-sm text-slate-400">
        Cada sección aparece como un título independiente en la pantalla de compra y sus productos se
        muestran debajo. Los productos sin sección asignada se colocan automáticamente: las recargas
        de diamantes en DIAMANTES, los pases y membresías en PASES y el resto en EXTRAS.
      </p>

      {params.ok ? <p className="alert alert-ok">{params.ok}</p> : null}
      {params.error ? <p className="alert alert-error">{params.error}</p> : null}

      {!rootId ? (
        <p className="alert alert-error">
          No se encontró una categoría Free Fire. Créala primero en{' '}
          <Link href="/admin/categorias" className="underline">
            Categorías
          </Link>
          .
        </p>
      ) : null}

      {/* CREAR SECCIÓN */}
      <form action={addFreeFireSectionAction} className="panel grid gap-3 p-5 md:grid-cols-[1fr_auto]">
        <label className="field">
          <span>Nueva sección</span>
          <input
            name="title"
            required
            minLength={2}
            maxLength={32}
            placeholder="Ej. Cuentas, Membresías, Combos"
          />
        </label>
        <div className="flex items-end">
          <button type="submit" className="btn btn-primary w-full md:w-auto">
            Crear sección
          </button>
        </div>
      </form>

      {/* LISTA DE SECCIONES */}
      <section className="panel space-y-3 p-5">
        <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-purple-300">
          Secciones y orden ({sections.length})
        </h2>

        <ul className="space-y-2">
          {sections.map((section, index) => (
            <li
              key={section.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-3"
            >
              <span className="badge badge-purple">{index + 1}</span>

              <form action={renameFreeFireSectionAction} className="flex min-w-0 flex-1 items-center gap-2">
                <input type="hidden" name="id" value={section.id} />
                <input
                  name="title"
                  defaultValue={section.title}
                  required
                  minLength={2}
                  maxLength={32}
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm font-semibold text-white"
                />
                <button type="submit" className="btn btn-outline btn-sm">
                  Guardar
                </button>
              </form>

              <span className="text-xs text-slate-400">
                {countBySection.get(section.id) ?? 0} producto(s)
              </span>

              <form action={moveFreeFireSectionAction}>
                <input type="hidden" name="id" value={section.id} />
                <input type="hidden" name="direction" value="up" />
                <button
                  type="submit"
                  className="btn btn-outline btn-sm"
                  aria-label={`Subir ${section.title}`}
                  disabled={index === 0}
                >
                  ↑
                </button>
              </form>

              <form action={moveFreeFireSectionAction}>
                <input type="hidden" name="id" value={section.id} />
                <input type="hidden" name="direction" value="down" />
                <button
                  type="submit"
                  className="btn btn-outline btn-sm"
                  aria-label={`Bajar ${section.title}`}
                  disabled={index === sections.length - 1}
                >
                  ↓
                </button>
              </form>

              <form action={deleteFreeFireSectionAction}>
                <input type="hidden" name="id" value={section.id} />
                <button
                  type="submit"
                  className="btn btn-outline btn-sm text-rose-200"
                  disabled={sections.length <= 1}
                  aria-label={`Eliminar ${section.title}`}
                >
                  Eliminar
                </button>
              </form>
            </li>
          ))}
        </ul>

        <p className="text-xs text-slate-500">
          Al eliminar una sección sus productos no se borran: pasan automáticamente a su sección
          correspondiente para que sigan visibles en la tienda.
        </p>
      </section>

      {/* ASIGNACIÓN DE PRODUCTOS */}
      <form action={saveFreeFireAssignmentsAction} className="panel space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-purple-300">
            Productos y su sección ({products.length})
          </h2>
          <button type="submit" className="btn btn-primary btn-sm">
            Guardar asignaciones
          </button>
        </div>

        {products.length === 0 ? (
          <p className="text-sm text-slate-400">
            Todavía no hay productos en {rootName}. Créalos en{' '}
            <Link href="/admin/productos" className="underline">
              Productos
            </Link>{' '}
            y aparecerán aquí para asignarles una sección.
          </p>
        ) : (
          <ul className="space-y-2">
            {products.map((product) => (
              <li
                key={product.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{product.name}</p>
                  <p className="text-xs text-slate-400">
                    {product.categoryName ?? 'Sin categoría'} · {formatPEN(product.priceCents)}
                    {product.isActive ? '' : ' · inactivo'}
                  </p>
                </div>
                <select
                  name={`section_${product.id}`}
                  defaultValue={product.sectionId}
                  aria-label={`Sección de ${product.name}`}
                  className="rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm font-semibold text-white"
                >
                  {sections.map((section) => (
                    <option key={section.id} value={section.id}>
                      {section.title}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        )}

        <p className="text-xs text-slate-500">
          Los cambios se guardan en la base de datos de la tienda (Supabase) y se aplican de
          inmediato en la pantalla de Free Fire.
        </p>
      </form>
    </div>
  );
}
