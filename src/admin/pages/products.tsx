import { useState } from "react";
import { Link } from "react-router";
import { formatPrice } from "../../shared/format";
import { ProductImage } from "../../shared/product-image";
import { repo } from "../../shared/repo";
import type { Product } from "../../shared/types";
import { useAsync } from "../../shared/use-async";
import { priceFrom, totalStock } from "../../shared/variants";
import { CategoriesManager } from "../categories";
import { Card, PageTitle, inputClass } from "../ui";

type Msg = { ok: boolean; text: string };

export function ProductsPage() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [products, categories] = await Promise.all([repo.listProducts({ all: true }), repo.listCategories()]);
    return { products, categories };
  });
  const [search, setSearch] = useState("");
  const [showCategories, setShowCategories] = useState(false);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);

  const text = search.trim().toLowerCase();
  const matches = (p: Product) =>
    !text || p.name.toLowerCase().includes(text) || (p.subtitle ?? "").toLowerCase().includes(text);

  // Un grupo por rubro, en el orden de los rubros; los productos de un rubro que ya no existe van al final.
  const categories = data?.categories ?? [];
  const products = (data?.products ?? []).filter(matches);
  const groups = [
    ...categories.map((c) => ({ key: c.slug, name: c.name, items: products.filter((p) => p.category === c.slug) })),
    { key: "_sin-rubro", name: "Sin rubro", items: products.filter((p) => !categories.some((c) => c.slug === p.category)) },
  ].filter((g) => g.items.length > 0);

  const databaseEmpty = !loading && !error && (data?.products.length ?? 0) === 0;

  async function loadSamples() {
    setLoadingSamples(true);
    setMsg(null);
    try {
      await repo.initialize(true);
      reload();
      setMsg({ ok: true, text: "Listo: se cargaron los productos iniciales." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "No se pudieron cargar los productos." });
    } finally {
      setLoadingSamples(false);
    }
  }

  return (
    <>
      <PageTitle>Productos</PageTitle>

      <div className="mb-3 grid grid-cols-2 gap-2">
        <Link to="/admin/productos/nuevo" className="btn-oro bg-oro text-noche">
          Agregar producto
        </Link>
        <button type="button" onClick={() => setShowCategories((v) => !v)} aria-expanded={showCategories} className="btn-oro">
          {showCategories ? "Cerrar rubros" : "Rubros"}
        </button>
      </div>

      {showCategories && (
        <div className="mb-4">
          <CategoriesManager title="Rubros" onMessage={setMsg} onChange={reload} />
        </div>
      )}

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar producto…"
        aria-label="Buscar producto"
        className={`${inputClass} mb-4`}
      />

      {msg && (
        <p
          role="status"
          className={`mb-4 border p-3 text-sm ${msg.ok ? "border-green-300/50 bg-green-400/10 text-green-200" : "border-red-400/60 bg-red-950/40 text-red-200"}`}
        >
          {msg.text}
        </p>
      )}
      {error && <p className="border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">{error.message}</p>}

      {loading ? (
        <p className="text-crema/70">Cargando…</p>
      ) : databaseEmpty ? (
        <Card className="grid justify-items-center gap-3 py-10 text-center">
          <p className="font-display text-2xl font-semibold text-oro">Todavía no hay productos</p>
          <p className="max-w-sm text-sm text-crema/70">
            Podés cargar los productos de ejemplo para ver cómo queda la tienda y después editarlos, o agregar el primero a mano.
          </p>
          <button type="button" disabled={loadingSamples} onClick={() => void loadSamples()} className="btn-oro bg-oro text-noche">
            {loadingSamples ? "Cargando…" : "Cargar productos iniciales"}
          </button>
        </Card>
      ) : groups.length === 0 ? (
        <Card className="py-10 text-center text-crema/70">No hay productos con ese nombre.</Card>
      ) : (
        <div className="grid gap-4">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.name} className="min-w-0">
              <h2 className="mb-1 flex items-baseline justify-between border-b border-oro/30 pb-1 font-display text-2xl font-semibold text-oro">
                {g.name}
                <span className="font-sans text-xs font-normal text-crema/70">
                  {g.items.length} {g.items.length === 1 ? "producto" : "productos"}
                </span>
              </h2>
              <Card className="p-0!">
                <ul className="divide-y divide-oro/15">
                  {g.items.map((p) => (
                    <li key={p.id}>
                      <Link
                        to={`/admin/productos/${p.id}`}
                        className={`flex items-center gap-3 px-3 py-3 hover:bg-oro/10 ${p.active ? "" : "opacity-50"}`}
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden">
                          <ProductImage name={p.name} category={p.category} image={p.image} className="h-full w-full" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{p.name}</p>
                          {p.subtitle && <p className="truncate text-sm text-crema/75">{p.subtitle}</p>}
                          <p className="text-xs text-crema/70">
                            {[!p.active && "oculto", p.featured && "destacado", p.variants.length > 0 && `${p.variants.length} ${p.variantLabel ? p.variantLabel.toLowerCase() : "variantes"}`].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className={`font-semibold tabular-nums ${priceFrom(p).price === null ? "text-calabaza-400" : ""}`}>
                            {priceFrom(p).varies && <span className="mr-1 text-[11px] font-normal text-crema/70">desde</span>}
                            {formatPrice(priceFrom(p).price)}
                          </p>
                          {totalStock(p) !== null && (
                            <p className={`text-xs ${totalStock(p) === 0 ? "font-medium text-red-300" : totalStock(p)! <= 3 ? "text-calabaza-400" : "text-crema/70"}`}>
                              Stock {totalStock(p)}
                            </p>
                          )}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
