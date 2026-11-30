import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useCatalog } from "../catalog";
import { ProductCard } from "../product-card";

export function HomePage() {
  const { categories, products } = useCatalog();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const active = params.get("c"); // categoría elegida: /?c=mates

  const list = useMemo(() => {
    const text = search.trim().toLowerCase();
    return products
      .filter((p) => !active || p.category === active)
      .filter((p) => !text || p.name.toLowerCase().includes(text))
      .sort((a, b) => Number(b.featured) - Number(a.featured)); // destacados primero
  }, [products, active, search]);

  // Solo mostramos categorías que tienen productos
  const used = categories.filter((c) => products.some((p) => p.category === c.slug));

  const chip = (selected: boolean) =>
    `shrink-0 rounded-full px-4 py-2 text-sm font-medium ring-1 transition ${
      selected ? "bg-yerba-700 text-white ring-yerba-700" : "bg-white ring-black/10 hover:ring-yerba-500"
    }`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar productos…"
        className="w-full rounded-full bg-white px-5 py-3 ring-1 ring-black/10 outline-none focus:ring-2 focus:ring-yerba-500"
      />

      <nav className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2" aria-label="Categorías">
        <button className={chip(!active)} onClick={() => setParams({})}>
          Todo
        </button>
        {used.map((c) => (
          <button key={c.slug} className={chip(active === c.slug)} onClick={() => setParams({ c: c.slug })}>
            {c.name}
          </button>
        ))}
      </nav>

      {list.length === 0 ? (
        <p className="mt-12 text-center text-black/50">No encontramos productos.</p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {list.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
