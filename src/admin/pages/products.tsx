import { useState } from "react";
import { Link } from "react-router";
import { formatARS } from "../../shared/format";
import { ProductImage } from "../../shared/product-image";
import { repo } from "../../shared/repo";
import { useAsync } from "../../shared/use-async";
import { Card, PageTitle, inputClass } from "../ui";

export function ProductsPage() {
  const { data, error, loading } = useAsync(async () => {
    const [products, categories] = await Promise.all([repo.listProducts({ all: true }), repo.listCategories()]);
    return { products, categories };
  });
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");

  const text = search.trim().toLowerCase();
  const list = (data?.products ?? [])
    .filter((p) => !category || p.category === category)
    .filter((p) => !text || p.name.toLowerCase().includes(text));

  return (
    <>
      <PageTitle
        action={
          <Link to="/admin/productos/nuevo" className="rounded-full bg-yerba-700 px-4 py-2 text-sm font-medium text-white">
            + Nuevo
          </Link>
        }
      >
        Productos
      </PageTitle>

      <div className="mb-4 grid grid-cols-[2fr_1fr] gap-2">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar…" className={inputClass} />
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
          <option value="">Todas</option>
          {data?.categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error.message}</p>}
      {loading ? (
        <p className="text-black/50">Cargando…</p>
      ) : list.length === 0 ? (
        <Card className="py-10 text-center text-black/50">No hay productos.</Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-black/5">
            {list.map((p) => (
              <li key={p.id}>
                <Link to={`/admin/productos/${p.id}`} className={`flex items-center gap-3 px-4 py-3 hover:bg-stone-50 ${p.active ? "" : "opacity-50"}`}>
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg">
                    <ProductImage name={p.name} category={p.category} image={p.image} className="h-full w-full" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="text-xs text-black/50">
                      {data?.categories.find((c) => c.slug === p.category)?.name ?? p.category}
                      {!p.active && " · oculto"}
                      {p.featured && " · destacado"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums">{formatARS(p.price)}</p>
                    {p.stock !== null && (
                      <p className={`text-xs ${p.stock === 0 ? "font-medium text-red-700" : p.stock <= 3 ? "text-amber-700" : "text-black/50"}`}>
                        Stock {p.stock}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
