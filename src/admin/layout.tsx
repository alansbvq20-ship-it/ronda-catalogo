import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { formatARS } from "../shared/format";
import { repo } from "../shared/repo";
import { useAsync } from "../shared/use-async";
import { useAdminData } from "./orders-context";

const tabs = [
  { to: "/admin/pedidos", label: "Pedidos", icon: "M4 6h16M4 12h16M4 18h10" },
  { to: "/admin/ventas", label: "Ventas", icon: "M5 20V10m7 10V4m7 16v-7" },
  { to: "/admin/productos", label: "Productos", icon: "M4 7l8-4 8 4-8 4-8-4zm0 0v10l8 4 8-4V7" },
  { to: "/admin/ajustes", label: "Ajustes", icon: "M12 15a3 3 0 100-6 3 3 0 000 6zm7-3l2-1-2-4-2 1-2-1V5h-4v2l-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1v2h4v-2l2-1 2 1 2-4-2-1z" },
];

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function AdminLayout() {
  const { orders, settings, reloadSettings, toast, dismissToast } = useAdminData();
  const navigate = useNavigate();
  const [switching, setSwitching] = useState(false);
  const setup = useAsync(() => repo.isInitialized());
  const newCount = orders.filter((o) => o.status === "nuevo").length;

  async function toggleStore() {
    if (!settings) return;
    const open = !settings.storeOpen;
    if (!open && !confirm("¿Pausar la tienda? El catálogo se va a ver, pero nadie va a poder enviar pedidos.")) return;
    setSwitching(true);
    try {
      await repo.saveSettings({ storeOpen: open });
      await reloadSettings();
    } catch (e) {
      alert(e instanceof Error ? e.message : "No se pudo cambiar.");
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-stone-100 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="sticky top-0 z-30 bg-yerba-900 pt-[env(safe-area-inset-top)] text-crema">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link to="/admin/pedidos" className="font-display text-xl">
            {settings?.storeName ?? "Panel"}
          </Link>
          {repo.mode === "demo" && <span className="rounded bg-amber-300 px-1.5 text-xs font-medium text-amber-950">DEMO</span>}

          <nav className="ml-4 hidden flex-1 gap-1 md:flex">
            {tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                className={({ isActive }) => `rounded-full px-3 py-1.5 text-sm ${isActive ? "bg-white/15" : "opacity-80 hover:opacity-100"}`}
              >
                {t.label}
                {t.to === "/admin/pedidos" && newCount > 0 && <span className="ml-1.5 rounded-full bg-calabaza-400 px-1.5 text-xs">{newCount}</span>}
              </NavLink>
            ))}
          </nav>

          {/* Interruptor de la tienda */}
          {settings && (
            <button
              onClick={toggleStore}
              disabled={switching}
              className={`ml-auto flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ring-1 md:ml-0 ${
                settings.storeOpen ? "ring-green-400/60" : "bg-calabaza-600 ring-calabaza-400"
              }`}
              title="Habilitar o pausar la tienda"
            >
              <span className={`h-2 w-2 rounded-full ${settings.storeOpen ? "bg-green-400" : "bg-white"}`} />
              {settings.storeOpen ? "Tienda abierta" : "Tienda pausada"}
            </button>
          )}
        </div>
      </header>

      {setup.data === false && (
        <div className="bg-amber-100 px-4 py-3 text-center text-sm text-amber-900">
          Falta la configuración inicial de la tienda.{" "}
          <Link to="/admin/ajustes" className="font-medium underline">
            Hacela en Ajustes
          </Link>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5">
        <Outlet context={{ reloadSetup: setup.reload }} />
      </main>

      {/* Barra de pestañas abajo (celular), como una app */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-black/10 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) => `relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] ${isActive ? "text-yerba-700" : "text-black/50"}`}
          >
            <Icon d={t.icon} />
            {t.label}
            {t.to === "/admin/pedidos" && newCount > 0 && (
              <span className="absolute right-[calc(50%-1.4rem)] top-1.5 rounded-full bg-calabaza-600 px-1.5 text-[10px] font-semibold text-white">
                {newCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Aviso de pedido nuevo */}
      {toast && (
        <div className="fixed inset-x-3 top-[calc(4rem+env(safe-area-inset-top))] z-40 mx-auto max-w-md rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-black/10">
          <p className="text-xs font-semibold uppercase tracking-wider text-calabaza-600">Pedido nuevo</p>
          <p className="mt-1 font-medium">
            #{toast.number} · {toast.customerName} · {formatARS(toast.total)}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => {
                navigate(`/admin/pedidos/${toast.id}`);
                dismissToast();
              }}
              className="rounded-full bg-yerba-700 px-4 py-2 text-sm font-medium text-white"
            >
              Ver pedido
            </button>
            <button onClick={dismissToast} className="rounded-full px-4 py-2 text-sm ring-1 ring-black/15">
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
