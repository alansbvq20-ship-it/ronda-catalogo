import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { formatARS } from "../../shared/format";
import { ProductArt } from "../../shared/product-art";
import { useCatalog } from "../catalog";
import { ArrowIcon, CardIcon, ChatIcon, SearchIcon, TruckIcon } from "../icons";
import { ProductCard } from "../product-card";

export function HomePage() {
  const { settings, categories, products } = useCatalog();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const catalogRef = useRef<HTMLElement>(null);
  const active = params.get("c"); // categoría elegida: /?c=mates

  const list = useMemo(() => {
    const text = search.trim().toLowerCase();
    return products
      .filter((p) => !active || p.category === active)
      .filter((p) => !text || p.name.toLowerCase().includes(text))
      .sort((a, b) => Number(b.featured) - Number(a.featured) || Number(a.stock === 0) - Number(b.stock === 0));
  }, [products, active, search]);

  const featured = products.filter((p) => p.featured && p.stock !== 0);
  const used = categories.filter((c) => products.some((p) => p.category === c.slug));
  const goToCatalog = () => catalogRef.current?.scrollIntoView({ behavior: "smooth" });
  const pickCategory = (slug: string | null) => {
    setParams(slug ? { c: slug } : {});
    goToCatalog();
  };

  return (
    <>
      {/* ---------- Portada ---------- */}
      <section className="relative overflow-hidden bg-yerba-900 text-crema">
        {settings.heroImage ? (
          <>
            <img src={settings.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/10 sm:bg-gradient-to-r" />
          </>
        ) : (
          <HeroIllustration />
        )}
        <div className="relative mx-auto flex min-h-[300px] max-w-6xl flex-col justify-end px-5 pb-8 pt-16 sm:min-h-[480px] sm:justify-center sm:pb-16 sm:pt-24">
          <div className="animate-fade-up max-w-xl">
            <h1 className="text-balance break-words font-display text-[2rem] leading-[1.08] sm:text-6xl">{settings.heroTitle}</h1>
            <p className="mt-3 text-base text-crema/85 sm:mt-4 sm:text-lg">{settings.heroSubtitle}</p>
            <div className="mt-5 flex flex-wrap gap-3 sm:mt-7">
              <button
                onClick={goToCatalog}
                className="flex min-h-11 items-center gap-2 rounded-full bg-crema px-6 py-3 font-semibold text-yerba-900 shadow-lg transition hover:bg-white"
              >
                Ver productos <ArrowIcon />
              </button>
              {featured.length > 0 && (
                <a href="#destacados" className="flex min-h-11 items-center rounded-full px-6 py-3 font-medium ring-1 ring-crema/50 backdrop-blur-sm hover:bg-white/10">
                  Lo más elegido
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Beneficios ---------- */}
      <section className="border-b border-black/5 bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-3 gap-2 px-3 py-4 text-sm sm:flex sm:justify-between sm:gap-6 sm:px-5">
          <Benefit icon={<TruckIcon />} title="Envíos" text={settings.freeDeliveryFrom ? `Gratis desde ${formatARS(settings.freeDeliveryFrom)}` : "A todo el país"} />
          <Benefit icon={<CardIcon />} title="Pagos" text="Efectivo, transfer. o MP" />
          <Benefit icon={<ChatIcon />} title="WhatsApp" text="Te respondemos al toque" />
        </div>
      </section>

      {/* ---------- Categorías ---------- */}
      {used.length > 1 && (
        <section className="mx-auto max-w-6xl px-5 pt-10 sm:pt-12">
          <h2 className="font-display text-2xl sm:text-3xl">Categorías</h2>
          <div className="mt-4 grid grid-cols-3 gap-x-3 gap-y-5 sm:mt-5 sm:grid-cols-5 sm:gap-4">
            {used.map((c) => {
              const count = products.filter((p) => p.category === c.slug).length;
              return (
                <button key={c.slug} onClick={() => pickCategory(c.slug)} className="group min-w-0 text-center">
                  <div className="mx-auto aspect-square w-full max-w-24 overflow-hidden rounded-full ring-4 sm:max-w-none ring-white shadow-md transition group-hover:-translate-y-1 group-hover:shadow-lg">
                    <ProductArt category={c.slug} className="h-full w-full" />
                  </div>
                  <p className="mt-2 text-sm font-medium leading-tight sm:mt-2.5 sm:text-base">{c.name}</p>
                  <p className="text-xs text-black/55">{count} {count === 1 ? "producto" : "productos"}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ---------- Destacados ---------- */}
      {featured.length > 0 && (
        <section id="destacados" className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-10 sm:pt-12">
          <h2 className="font-display text-2xl sm:text-3xl">Lo más elegido</h2>
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:mt-5 sm:grid-cols-4 sm:gap-x-4">
            {featured.slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* ---------- Catálogo completo ---------- */}
      <section ref={catalogRef} className="mx-auto max-w-6xl scroll-mt-16 px-5 pt-10 sm:pt-12">
        <h2 className="font-display text-2xl sm:text-3xl">Todos los productos</h2>

        {/* En el celular no queda fija: con los chips en 2 líneas taparía media pantalla */}
        <div className="z-20 -mx-5 mt-4 px-5 py-3 sm:sticky sm:top-[61px] sm:bg-crema/90 sm:backdrop-blur-md">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-black/40" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar mates, yerbas, bombillas…"
              className="w-full rounded-full bg-white py-3 pl-11 pr-5 shadow-sm ring-1 ring-black/10 outline-none focus:ring-2 focus:ring-yerba-500"
            />
          </div>
          <nav className="mt-3 flex flex-wrap gap-2" aria-label="Categorías">
            <Chip selected={!active} onClick={() => setParams({})}>
              Todo
            </Chip>
            {used.map((c) => (
              <Chip key={c.slug} selected={active === c.slug} onClick={() => setParams({ c: c.slug })}>
                {c.name}
              </Chip>
            ))}
          </nav>
        </div>

        {list.length === 0 ? (
          <p className="py-16 text-center text-black/50">No encontramos productos.</p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-7 md:grid-cols-3 lg:grid-cols-4">
            {list.map((p) => (
              <ProductCard key={p.id} product={p} className="animate-fade-up" />
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`min-h-10 rounded-full px-4 py-2 text-sm font-medium transition ${
        selected ? "bg-yerba-900 text-white shadow" : "bg-white text-tinta/80 ring-1 ring-black/10 hover:ring-yerba-500"
      }`}
    >
      {children}
    </button>
  );
}

function Benefit({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5 text-center sm:flex-row sm:gap-3 sm:text-left">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-yerba-50 text-yerba-700 sm:h-10 sm:w-10">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-semibold leading-tight sm:text-sm">{title}</p>
        <p className="mt-0.5 text-xs leading-snug text-black/60">{text}</p>
      </div>
    </div>
  );
}

/** Ilustración de portada cuando todavía no subiste una foto. */
function HeroIllustration() {
  return (
    <svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="glow" cx="75%" cy="45%" r="60%">
          <stop offset="0" stopColor="#3a5733" />
          <stop offset="1" stopColor="#22341f" />
        </radialGradient>
      </defs>
      <rect width="800" height="500" fill="url(#glow)" />
      {/* hojas de yerba */}
      <g fill="#557a4a" opacity="0.35">
        <path d="M80 420c40-70 120-90 170-60-40 50-110 80-170 60z" />
        <path d="M700 80c-50 20-80 80-60 130 50-25 75-80 60-130z" />
        <path d="M30 140c50-10 90 20 100 60-50 10-90-15-100-60z" />
      </g>
      {/* mate */}
      {/* en el celular el mate queda tenue para no competir con el texto */}
      <g transform="translate(560 120)" className="opacity-25 sm:opacity-100">
        <circle cx="70" cy="150" r="150" fill="#f7f2e8" opacity="0.06" />
        <path d="M118 -10l14 5-34 170-14-5z" fill="#c08a5b" />
        <rect x="-10" y="70" width="160" height="26" rx="6" fill="#c08a5b" />
        <path d="M-4 96h148c10 40 26 70 26 110 0 60-46 90-100 90S-30 266-30 206c0-40 16-70 26-110z" fill="#8a5a3b" />
        <path d="M20 130c-10 30-12 60-6 90" stroke="#f7f2e8" strokeOpacity="0.25" strokeWidth="10" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}
