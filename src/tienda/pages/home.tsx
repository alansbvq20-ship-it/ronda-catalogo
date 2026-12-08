import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Product } from "../../shared/types";
import { offerOf } from "../../shared/offers";
import { isSoldOut, priceFrom } from "../../shared/variants";
import { useCatalog } from "../catalog";
import { Hero } from "../hero";
import { SearchIcon } from "../icons";
import { ProductRow } from "../product-card";

type Section = { slug: string; name: string; items: Product[] };

export function HomePage() {
  const { settings, categories, products } = useCatalog();
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const navRef = useRef<HTMLElement>(null);
  const wanted = params.get("c"); // /?c=mates baja directo a esa sección
  const [onlyOffers, setOnlyOffers] = useState(false); // filtro "Ofertas"
  const hasOffers = useMemo(() => products.some((p) => offerOf(p, priceFrom(p).price)), [products]);

  // Secciones por categoría. Primero los destacados y al final los sin stock.
  const sections = useMemo<Section[]>(() => {
    const text = search.trim().toLowerCase();
    const matches = products
      .filter((p) => !text || p.name.toLowerCase().includes(text) || p.description?.toLowerCase().includes(text))
      .filter((p) => !onlyOffers || offerOf(p, priceFrom(p).price))
      .sort((a, b) => Number(b.featured) - Number(a.featured) || Number(isSoldOut(a)) - Number(isSoldOut(b)));
    const known = new Set(categories.map((c) => c.slug));
    const list: Section[] = categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      items: matches.filter((p) => p.category === c.slug),
    }));
    const others = matches.filter((p) => !known.has(p.category));
    if (others.length) list.push({ slug: "otros", name: "Otros", items: others });
    return list.filter((s) => s.items.length > 0);
  }, [products, categories, search, onlyOffers]);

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
      {/* ---------- Portada (el mismo componente que usa la vista previa de Ajustes) ---------- */}
      <Hero data={settings} />

      {/* ---------- Buscador ---------- */}
      <div className="mx-auto max-w-3xl px-5 pt-4">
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
      {(sections.length > 0 || onlyOffers) && (
        <nav
          ref={navRef}
          aria-label="Categorías"
          className="sticky top-[var(--header-h)] z-30 mt-4 border-y border-oro/20 bg-panel/95 px-3 py-1 backdrop-blur"
        >
          <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-x-1">
            {(hasOffers || onlyOffers) && (
              <button
                type="button"
                aria-pressed={onlyOffers}
                onClick={() => setOnlyOffers((v) => !v)}
                className={`min-h-11 cursor-pointer px-3 text-xs font-bold uppercase tracking-[0.15em] transition-colors ${onlyOffers ? "bg-calabaza-400 text-noche hover:bg-calabaza-400/85" : "border-b-2 border-transparent text-calabaza-400 hover:border-calabaza-400"}`}
              >
                {onlyOffers ? "Ver todo" : "Ofertas"}
              </button>
            )}
            {sections.map((s) => (
              <button
                key={s.slug}
                type="button"
                onClick={() => goTo(s.slug)}
                className="min-h-11 cursor-pointer border-b-2 border-transparent px-3 text-xs font-semibold uppercase tracking-[0.15em] text-crema/85 transition-colors hover:border-oro hover:text-oro active:text-oro"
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
          <p className="py-16 text-center text-crema/70">{onlyOffers ? "Por ahora no hay ofertas con esa búsqueda." : "No encontramos productos."}</p>
        ) : (
          sections.map((s) => (
            <section
              key={s.slug}
              id={`cat-${s.slug}`}
              className="pt-10"
              style={{ scrollMarginTop: "calc(var(--header-h) + var(--nav-h, 96px) + 4px)" }}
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

      {/* ---------- Preguntas frecuentes ---------- */}
      {(
        <section className="mx-auto mt-14 max-w-3xl px-5">
          <h2 className="font-display text-[30px] font-semibold leading-none text-oro">Preguntas frecuentes</h2>
          <div className="mt-3 h-px bg-oro/30" />
          {settings.faqs.map((f, i) => (
            <details key={i} className="group border-b border-oro/20">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-2 py-3 text-sm font-semibold transition hover:bg-oro/10 hover:text-oro group-open:text-oro">
                {f.q}
                <span className="text-oro transition group-open:rotate-45" aria-hidden>+</span>
              </summary>
              <p className="px-2 pb-4 text-sm leading-relaxed text-crema/75">{f.a}</p>
            </details>
          ))}
          {/* Pregunta fija sobre el cuero: enlaza a la guía (no se edita desde Ajustes) */}
          <details className="group border-b border-oro/20">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-2 py-3 text-sm font-semibold transition hover:bg-oro/10 hover:text-oro group-open:text-oro">
              ¿Por qué se pone feo el cuero de mi mate?
              <span className="text-oro transition group-open:rotate-45" aria-hidden>+</span>
            </summary>
            <p className="px-2 pb-4 text-sm leading-relaxed text-crema/75">
              Casi siempre es porque el agua se filtra entre el cuero y la calabaza: no se seca y aparecen manchas, olor y moho. Cebá sin que el agua llegue a la virola ni moje el cuero.{" "}
              <Link to="/guia/cuidados#cebar" className="text-oro underline underline-offset-4">
                Mirá la guía “Cómo cuidar tu mate” →
              </Link>
            </p>
          </details>
        </section>
      )}
    </>
  );
}
