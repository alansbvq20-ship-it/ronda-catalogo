import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { formatARS } from "../shared/format";
import { repo } from "../shared/repo";
import { useCart } from "./cart";
import { useCatalog } from "./catalog";
import { BagIcon, CheckIcon, InstagramIcon } from "./icons";

export function Layout() {
  const { settings } = useCatalog();
  const { count, subtotal } = useCart();
  const { pathname } = useLocation();
  const [added, setAdded] = useState<string | null>(null);
  const [bump, setBump] = useState(0);
  const timer = useRef<number>(undefined);

  // Al cambiar de página, volver arriba
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // Cartelito "Agregaste…" + el botón del pedido "salta"
  useEffect(() => {
    const onAdded = (e: Event) => {
      setAdded((e as CustomEvent<string>).detail);
      setBump((n) => n + 1);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setAdded(null), 2500);
    };
    window.addEventListener("ronda-added", onAdded);
    return () => window.removeEventListener("ronda-added", onAdded);
  }, []);

  const whatsappLink = settings.whatsappNumber ? `https://wa.me/${settings.whatsappNumber}` : null;

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      {repo.mode === "demo" && (
        <div className="bg-amber-100 px-4 py-1 text-center text-xs text-amber-900">
          Modo demo: los pedidos se guardan en este navegador.
        </div>
      )}
      {!settings.storeOpen ? (
        <div className="bg-calabaza-600 px-4 py-2 text-center text-sm font-medium text-white">
          {settings.closedMessage} Podés mirar el catálogo, pero por ahora no tomamos pedidos.
        </div>
      ) : (
        settings.announcement && (
          <div className="bg-yerba-900 px-4 py-2 text-center text-xs font-medium tracking-wide text-crema/90">
            {settings.announcement}
          </div>
        )
      )}

      <header className="sticky top-0 z-30 border-b border-black/5 bg-crema/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            {settings.logo && <img src={settings.logo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />}
            <span className="truncate font-display text-2xl font-semibold tracking-tight text-yerba-900">
              {settings.storeName}
              <span className="text-calabaza-600">.</span>
            </span>
          </Link>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            {settings.instagram && (
              <a
                href={`https://instagram.com/${settings.instagram}`}
                target="_blank"
                rel="noreferrer"
                className="grid h-11 w-11 place-items-center rounded-full text-yerba-900 hover:bg-black/5"
                aria-label="Instagram"
              >
                <InstagramIcon />
              </a>
            )}
            <Link
              key={bump}
              to="/carrito"
              className={`flex min-h-11 items-center gap-2 rounded-full bg-yerba-700 py-2 pl-3.5 pr-4 text-sm font-medium text-white shadow-sm hover:bg-yerba-900 ${bump ? "animate-pop" : ""}`}
            >
              <BagIcon />
              <span className="hidden sm:inline">Mi pedido</span>
              {count > 0 && (
                <span className="min-w-5 rounded-full bg-crema px-1.5 text-center text-xs font-semibold text-yerba-900">{count}</span>
              )}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Barra fija abajo en el celular cuando hay productos en el pedido */}
      {count > 0 && pathname !== "/carrito" && (
        <div className="sticky bottom-0 z-20 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">
          <Link
            to="/carrito"
            className="flex items-center justify-between rounded-full bg-yerba-900 px-5 py-3.5 font-medium text-white shadow-xl"
          >
            <span className="flex items-center gap-2">
              <BagIcon /> Ver mi pedido ({count})
            </span>
            <span className="tabular-nums">{formatARS(subtotal)}</span>
          </Link>
        </div>
      )}

      {/* Cartelito de "agregado" */}
      {added && (
        <div className="animate-toast fixed bottom-24 left-1/2 z-40 flex w-[min(92vw,26rem)] -translate-x-1/2 items-center gap-3 rounded-2xl bg-white p-3 pr-4 shadow-2xl ring-1 ring-black/5 sm:bottom-8">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-yerba-700 text-white">
            <CheckIcon />
          </span>
          <p className="min-w-0 flex-1 truncate text-sm">
            Agregaste <strong>{added}</strong>
          </p>
          <Link to="/carrito" className="shrink-0 text-sm font-semibold text-yerba-700" onClick={() => setAdded(null)}>
            Ver pedido
          </Link>
        </div>
      )}

      <footer className="mt-12 bg-yerba-900 sm:mt-20 text-yerba-100">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-3">
          <div>
            <p className="font-display text-3xl text-white">
              {settings.storeName}
              <span className="text-calabaza-400">.</span>
            </p>
            <p className="mt-2 max-w-xs text-sm opacity-80">{settings.heroSubtitle}</p>
          </div>
          <div className="text-sm">
            <p className="font-semibold text-white">Cómo comprar</p>
            <ol className="mt-2 space-y-1 opacity-80">
              <li>1. Elegí tus productos</li>
              <li>2. Completá tus datos</li>
              <li>3. Enviá el pedido por WhatsApp</li>
            </ol>
          </div>
          <div className="text-sm">
            <p className="font-semibold text-white">Contacto</p>
            <div className="mt-2 flex flex-col gap-1 opacity-80">
              {whatsappLink && (
                <a href={whatsappLink} target="_blank" rel="noreferrer" className="hover:underline">
                  WhatsApp
                </a>
              )}
              {settings.instagram && (
                <a href={`https://instagram.com/${settings.instagram}`} target="_blank" rel="noreferrer" className="hover:underline">
                  @{settings.instagram}
                </a>
              )}
              {settings.pickupInfo && <p>{settings.pickupInfo}</p>}
            </div>
          </div>
        </div>
        <p className="border-t border-white/10 py-4 text-center text-xs opacity-50">
          © {new Date().getFullYear()} {settings.storeName}
        </p>
      </footer>
    </div>
  );
}
