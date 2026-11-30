import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { useCart } from "./cart";
import { useCatalog } from "./catalog";
import { formatARS } from "../shared/format";
import { repo } from "../shared/repo";

export function Layout() {
  const { settings } = useCatalog();
  const { count, subtotal } = useCart();
  const { pathname } = useLocation();

  // Al cambiar de página, volver arriba
  useEffect(() => window.scrollTo(0, 0), [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      {repo.mode === "demo" && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-900">
          Modo demo: los pedidos se guardan en este navegador. Configurá Firebase para usarlo de verdad.
        </div>
      )}
      {!settings.storeOpen && (
        <div className="bg-calabaza-600 px-4 py-2 text-center text-sm font-medium text-white">
          {settings.closedMessage} Podés mirar el catálogo, pero por ahora no tomamos pedidos.
        </div>
      )}

      <header className="sticky top-0 z-20 border-b border-black/5 bg-crema/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/" className="font-display text-2xl font-semibold tracking-tight text-yerba-900">
            {settings.storeName}
            <span className="text-calabaza-600">.</span>
          </Link>
          <Link
            to="/carrito"
            className="flex items-center gap-2 rounded-full bg-yerba-700 px-4 py-2 text-sm font-medium text-white hover:bg-yerba-900"
          >
            Mi pedido
            {count > 0 && (
              <span className="rounded-full bg-crema px-2 text-xs text-yerba-900">{count}</span>
            )}
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Barra fija abajo en el celular cuando hay productos en el pedido */}
      {count > 0 && pathname !== "/carrito" && (
        <div className="sticky bottom-0 z-20 border-t border-black/10 bg-white/95 p-3 backdrop-blur sm:hidden">
          <Link
            to="/carrito"
            className="flex items-center justify-between rounded-full bg-yerba-700 px-5 py-3 font-medium text-white"
          >
            <span>Ver mi pedido ({count})</span>
            <span>{formatARS(subtotal)}</span>
          </Link>
        </div>
      )}

      <footer className="mt-16 bg-yerba-900 px-4 py-10 text-center text-sm text-yerba-100">
        <p className="font-display text-xl text-white">{settings.storeName}.</p>
        <p className="mt-2 opacity-80">Elegí tus productos y mandanos el pedido por WhatsApp.</p>
        {settings.pickupInfo && <p className="mt-1 opacity-80">{settings.pickupInfo}</p>}
      </footer>
    </div>
  );
}
