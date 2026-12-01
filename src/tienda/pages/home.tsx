import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import type { Product } from "../../shared/types";
import { useCatalog } from "../catalog";
import { SearchIcon } from "../icons";
import { ProductRow } from "../product-card";

type Section = { slug: string; name: string; items: Product[] };

export function HomePage() {
  const { settings, categories, products } = useCatalog();
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const catalogRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const wanted = params.get("c"); // /?c=mates baja directo a esa sección

  // Secciones por categoría. Primero los destacados y al final los sin stock.
  const sections = useMemo<Section[]>(() => {
    const text = search.trim().toLowerCase();
    const matches = products
      .filter((p) => !text || p.name.toLowerCase().includes(text) || p.description?.toLowerCase().includes(text))
      .sort((a, b) => Number(b.featured) - Number(a.featured) || Number(a.stock === 0) - Number(b.stock === 0));
    const known = new Set(categories.map((c) => c.slug));
    const list: Section[] = categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      items: matches.filter((p) => p.category === c.slug),
    }));
    const others = matches.filter((p) => !known.has(p.category));
    if (others.length) list.push({ slug: "otros", name: "Otros", items: others });
    return list.filter((s) => s.items.length > 0);
  }, [products, categories, search]);

  // La barra de categorías es fija: medimos su alto para que al bajar a una sección
  // el título no quede tapado (puede ocupar 1, 2 o 3 líneas según el ancho).
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const set = () => document.documentElement.style.setProperty("--nav-h", `${nav.offsetHeight}px`);
    set();
    const observer = new ResizeObserver(set);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [sections.length]);

  // Si venimos de /?c=slug (por ejemplo desde la ficha de un producto), bajar a esa sección.
  useEffect(() => {
    if (!wanted) return;
    const id = window.setTimeout(() => goTo(wanted), 50); // después de que el layout suba al tope
    return () => window.clearTimeout(id);
  }, [wanted]);

  function goTo(slug: string) {
    document.getElementById(`cat-${slug}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      {/* ---------- Portada ---------- */}
      <section className="relative overflow-hidden border-b border-oro/20">
        {settings.heroImage && (
          <>
            <img src={settings.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-b from-noche/65 via-noche/75 to-noche" />
          </>
        )}
        <div className="relative mx-auto max-w-3xl px-5 py-14 text-center sm:py-24">
          <h1 className="animate-fade-up text-balance break-words font-display text-4xl font-semibold leading-[1.08] text-crema sm:text-6xl">
            {settings.heroTitle}
          </h1>
          <div className="mx-auto my-5 h-px w-16 bg-oro/70" />
          <p className="mx-auto max-w-md text-base leading-relaxed text-crema/85">{settings.heroSubtitle}</p>
          <button type="button" className="btn-oro mt-8" onClick={() => catalogRef.current?.scrollIntoView({ behavior: "smooth" })}>
            Ver catálogo
          </button>
        </div>
      </section>

      {/* ---------- Buscador ---------- */}
      <div ref={catalogRef} className="mx-auto max-w-3xl scroll-mt-4 px-5 pt-8">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-oro/80" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar en el catálogo…"
            aria-label="Buscar en el catálogo"
            className="campo pl-12"
          />
        </div>
      </div>

      {/* ---------- Barra de categorías (queda fija al scrollear) ---------- */}
      {sections.length > 0 && (
        <nav
          ref={navRef}
          aria-label="Categorías"
          className="sticky top-0 z-30 mt-6 border-y border-oro/20 bg-noche/95 px-3 py-1 backdrop-blur"
        >
          <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-x-1">
            {sections.map((s) => (
              <button
                key={s.slug}
                type="button"
                onClick={() => goTo(s.slug)}
                className="min-h-11 px-3 text-xs font-semibold uppercase tracking-[0.15em] text-crema/85 transition-colors active:text-oro"
              >
                {s.name}
              </button>
            ))}
          </div>
        </nav>
      )}

      {/* ---------- Catálogo por secciones ---------- */}
      <div className="mx-auto max-w-3xl px-5">
        {sections.length === 0 ? (
          <p className="py-16 text-center text-crema/70">No encontramos productos.</p>
        ) : (
          sections.map((s) => (
            <section
              key={s.slug}
              id={`cat-${s.slug}`}
              className="pt-10"
              style={{ scrollMarginTop: "calc(var(--nav-h, 96px) + 4px)" }}
            >
              <h2 className="font-display text-[30px] font-semibold leading-none text-oro">{s.name}</h2>
              <div className="mt-3 h-px bg-oro/30" />
              <div>
                {s.items.map((p) => (
                  <ProductRow key={p.id} product={p} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </>
  );
}
