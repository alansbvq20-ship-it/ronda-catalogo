import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { formatARS } from "../shared/format";
import { repo } from "../shared/repo";
import { formatArgentina } from "../shared/store-hours";
import { useStoreStatus } from "../shared/use-store-status";
import { useCart } from "./cart";
import { useCatalog } from "./catalog";
import { BagIcon, CheckIcon, InstagramIcon, WhatsAppIcon } from "./icons";

export function Layout() {
  const { settings } = useCatalog();
  const status = useStoreStatus(settings); // abierta o pausada ahora (pausa manual o programada)
  const { count, subtotal, hasPriceToConfirm } = useCart();
  const { pathname, hash } = useLocation();
  const [added, setAdded] = useState<string | null>(null);
  const [bump, setBump] = useState(0);
  const timer = useRef<number>(undefined);

  // Al cambiar de página, volver arriba; si el link trae #ancla (ej. /guia/cuidados#cebar), bajar suave hasta ahí
  useEffect(() => {
    const el = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (el) {
      const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" });
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);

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

      {/* Encabezado fijo, una sola línea: logo a la izquierda, accesos a la derecha */}
      <header className="sticky top-0 z-40 border-b border-oro/20 bg-noche/95 px-4 backdrop-blur">
        <div className="mx-auto flex h-[var(--header-h)] max-w-6xl items-center justify-between gap-3">
          <Link to="/" aria-label={`${settings.storeName}, ir al inicio`} className="flex h-11 min-w-0 items-center">
            <img
              src={settings.logo ?? "/logo-ronda.svg"}
              alt={settings.storeName}
              className={settings.logo ? "h-8 w-8 object-cover" : "h-8 w-auto max-w-[40vw]"}
            />
          </Link>
          <div className="flex items-center">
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
              className={`flex min-h-11 items-center gap-2 px-2 text-xs font-semibold uppercase tracking-[0.15em] text-oro ${bump ? "animate-pop" : ""}`}
            >
              <BagIcon />
              Mi pedido
              {count > 0 && <span className="border border-oro px-1.5 tabular-nums">{count}</span>}
            </Link>
          </div>
        </div>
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

      {/* Botón flotante de WhatsApp: sube cuando está la barra "Ver pedido" y no se muestra en el carrito */}
      {whatsappLink && pathname !== "/carrito" && (
        <a
          href={`${whatsappLink}?text=${encodeURIComponent("Hola! Tengo una consulta")}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Escribinos por WhatsApp"
          className={`fixed right-4 z-30 grid h-14 w-14 place-items-center border border-oro bg-panel text-oro shadow-2xl active:bg-oro active:text-noche sm:bottom-6 ${count > 0 ? "bottom-[4.75rem]" : "bottom-5"}`}
        >
          <WhatsAppIcon />
        </a>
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
              {settings.howToBuy.map((step, i) => (
                <li key={i}>
                  {i + 1}. {step}
                </li>
              ))}
            </ol>
            <Link to="/guia/cuidados" className="mt-3 inline-block py-1 text-oro underline underline-offset-4">
              Cómo cuidar tu mate →
            </Link>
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
          <span className="mt-1 block">
            Diseño y desarrollo:{" "}
            <a href="https://www.auradigitalestudio.com" target="_blank" rel="noreferrer" className="text-oro underline-offset-4 hover:underline">
              Aura Digital Estudio
            </a>
            {" · "}
            <a href="https://instagram.com/auradigitalestudio.ok" target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
              @auradigitalestudio.ok
            </a>
          </span>
        </p>
      </footer>
    </div>
  );
}

const YEAR = new Date().getFullYear();
