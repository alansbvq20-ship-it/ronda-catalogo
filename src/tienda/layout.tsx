import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { formatARS } from "../shared/format";
import { repo } from "../shared/repo";
import { formatArgentina } from "../shared/store-hours";
import { useStoreStatus } from "../shared/use-store-status";
import { useCart } from "./cart";
import { useCatalog } from "./catalog";
import { BagIcon, CheckIcon, InstagramIcon } from "./icons";

// Frase que va debajo del nombre de la tienda.
const TAGLINE = "Mates, yerbas y accesorios seleccionados";

export function Layout() {
  const { settings } = useCatalog();
  const status = useStoreStatus(settings); // abierta o pausada ahora (pausa manual o programada)
  const { count, subtotal, hasPriceToConfirm } = useCart();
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
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-noche text-crema">
      {repo.mode === "demo" && (
        <div className="bg-oro/15 px-4 py-1 text-center text-xs text-oro">
          Modo demo: los pedidos se guardan en este navegador.
        </div>
      )}
      {!status.open ? (
        <div className="border-b border-oro bg-oro/10 px-4 py-2.5 text-center text-sm text-crema">
          {settings.closedMessage}
          {status.reopensAt && ` Volvemos el ${formatArgentina(status.reopensAt)}.`} Podés mirar el catálogo, pero por ahora no tomamos pedidos.
        </div>
      ) : (
        settings.announcement && (
          <div className="border-b border-oro/20 px-4 py-2 text-center text-xs uppercase tracking-[0.18em] text-crema/80">
            {settings.announcement}
          </div>
        )
      )}

      <header className="border-b border-oro/20 px-4 pb-7 text-center">
        {/* Accesos arriba a la derecha */}
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-1 py-1">
          {settings.instagram && (
            <a
              href={`https://instagram.com/${settings.instagram}`}
              target="_blank"
              rel="noreferrer"
              className="grid h-11 w-11 place-items-center text-oro"
              aria-label="Instagram"
            >
              <InstagramIcon />
            </a>
          )}
          <Link
            key={bump}
            to="/carrito"
            className={`flex min-h-11 items-center gap-2 px-3 text-xs font-semibold uppercase tracking-[0.15em] text-oro ${bump ? "animate-pop" : ""}`}
          >
            <BagIcon />
            Mi pedido
            {count > 0 && <span className="border border-oro px-1.5 tabular-nums">{count}</span>}
          </Link>
        </div>

        <Link to="/" className="mt-2 inline-block max-w-full">
          {settings.logo && <img src={settings.logo} alt="" className="mx-auto mb-3 h-16 w-16 object-cover" />}
          <span className="block break-words pl-[0.3em] font-display text-4xl font-semibold uppercase leading-none tracking-[0.3em] text-crema sm:text-5xl">
            {settings.storeName}
          </span>
        </Link>
        <p className="mt-4 text-xs font-medium uppercase tracking-[0.2em] text-crema/75">{TAGLINE}</p>
        {settings.freeDeliveryFrom > 0 && (
          <p className="mt-2 text-xs font-medium uppercase tracking-[0.2em] text-oro">
            Envío sin cargo desde {formatARS(settings.freeDeliveryFrom)}
          </p>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Barra fija abajo en el celular cuando hay productos en el pedido */}
      {count > 0 && pathname !== "/carrito" && (
        <div className="sticky bottom-0 z-30 border-t border-oro bg-panel pb-[env(safe-area-inset-bottom)] sm:hidden">
          <Link
            to="/carrito"
            className="flex min-h-14 items-center justify-center text-xs font-semibold uppercase tracking-[1.5px] text-oro active:bg-oro active:text-noche"
          >
            Ver pedido · <span className="ml-1 tabular-nums">
              {hasPriceToConfirm ? (subtotal > 0 ? `${formatARS(subtotal)} + consultar` : "a consultar") : formatARS(subtotal)}
            </span>
          </Link>
        </div>
      )}

      {/* Cartelito de "agregado" */}
      {added && (
        <div className="animate-toast fixed bottom-20 left-1/2 z-40 flex w-[min(92vw,26rem)] -translate-x-1/2 items-center gap-3 border border-oro/60 bg-panel p-3 pr-4 shadow-2xl sm:bottom-8">
          <span className="grid h-9 w-9 shrink-0 place-items-center border border-oro text-oro">
            <CheckIcon />
          </span>
          <p className="min-w-0 flex-1 truncate text-sm">
            Agregaste <strong className="font-semibold">{added}</strong>
          </p>
          <Link
            to="/carrito"
            className="shrink-0 py-2 text-xs font-semibold uppercase tracking-[0.15em] text-oro"
            onClick={() => setAdded(null)}
          >
            Ver pedido
          </Link>
        </div>
      )}

      <footer className="mt-12 border-t border-oro/20 sm:mt-20">
        <div className="mx-auto grid max-w-5xl gap-8 px-5 py-12 text-center sm:grid-cols-3 sm:text-left">
          <div>
            <p className="font-display text-3xl font-semibold uppercase tracking-[0.2em] text-crema">{settings.storeName}</p>
            <p className="mx-auto mt-3 max-w-xs text-sm text-crema/70 sm:mx-0">{settings.heroSubtitle}</p>
          </div>
          <div className="text-sm">
            <p className="font-display text-xl font-semibold text-oro">Cómo comprar</p>
            <ol className="mt-2 space-y-1 text-crema/75">
              <li>1. Elegí tus productos</li>
              <li>2. Completá tus datos</li>
              <li>3. Enviá el pedido por WhatsApp</li>
            </ol>
          </div>
          <div className="text-sm">
            <p className="font-display text-xl font-semibold text-oro">Contacto</p>
            <div className="mt-2 flex flex-col gap-1 text-crema/75">
              {whatsappLink && (
                <a href={whatsappLink} target="_blank" rel="noreferrer" className="py-1 underline-offset-4 hover:underline">
                  WhatsApp
                </a>
              )}
              {settings.instagram && (
                <a
                  href={`https://instagram.com/${settings.instagram}`}
                  target="_blank"
                  rel="noreferrer"
                  className="py-1 underline-offset-4 hover:underline"
                >
                  @{settings.instagram}
                </a>
              )}
              {settings.pickupInfo && <p>{settings.pickupInfo}</p>}
            </div>
          </div>
        </div>
        <p className="border-t border-oro/15 py-4 text-center text-xs text-crema/60">
          © {YEAR} {settings.storeName}
        </p>
      </footer>
    </div>
  );
}

const YEAR = new Date().getFullYear();
