import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { formatARS } from "../shared/format";
import { repo } from "../shared/repo";
import { useAsync } from "../shared/use-async";
import { useStoreStatus } from "../shared/use-store-status";
import { useAdmin } from "./auth";
import { useAdminData } from "./orders-context";

// Pestañas en el orden pedido. "Tienda" es el estado y las pausas; los ajustes (datos, portada,
// categorías) cuelgan de ahí, así que la pestaña también queda marcada en /admin/ajustes.
const tabs = [
  { to: "/admin/productos", label: "Productos" },
  { to: "/admin/pedidos", label: "Pedidos" },
  { to: "/admin/ventas", label: "Ventas" },
  { to: "/admin/tienda", label: "Tienda", also: ["/admin/ajustes", "/admin/interesados"] },
];

export function AdminLayout() {
  const { orders, settings, toast, dismissToast } = useAdminData();
  const user = useAdmin();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const status = useStoreStatus(settings);
  const setup = useAsync(() => repo.isInitialized());
  const newCount = orders.filter((o) => o.status === "nuevo").length;

  return (
    <div className="flex min-h-dvh flex-col bg-noche text-crema">
      <header className="border-b border-oro/25 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-5xl px-4 pb-4 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link to="/admin/pedidos" className="flex min-w-0 items-center gap-3">
                {settings?.logo && <img src={settings.logo} alt="" className="h-10 w-10 shrink-0 object-cover" />}
                <span className="truncate font-display text-3xl font-semibold uppercase leading-none tracking-[0.2em]">
                  {settings?.storeName ?? "Panel"}
                </span>
                {repo.mode === "demo" && (
                  <span className="shrink-0 border border-oro px-1.5 text-xs font-semibold tracking-[0.1em] text-oro">DEMO</span>
                )}
              </Link>
              {user && (
                <p className="mt-1.5 truncate text-sm text-crema/75">{user.name ? `${user.name} · ${user.email}` : user.email}</p>
              )}
            </div>
            <button type="button" onClick={() => void repo.signOut()} className="btn-oro min-h-11 shrink-0 px-3">
              Cerrar sesión
            </button>
          </div>

          {/* Estado de la tienda: lleva a la pestaña Tienda, donde se abre o se pausa */}
          {settings && (
            <Link
              to="/admin/tienda"
              title="Ir a la pestaña Tienda"
              className={`mt-3 inline-flex min-h-11 items-center gap-2.5 border px-3 text-xs font-semibold uppercase tracking-[0.15em] ${
                status?.open ? "border-green-400/60 text-green-300" : "border-calabaza-400 bg-calabaza-400/15 text-calabaza-400"
              }`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${status?.open ? "bg-green-400" : "bg-calabaza-400"}`} />
              {status?.open ? "Tienda abierta" : "Tienda pausada"}
            </Link>
          )}
        </div>

        {/* Pestañas: 2x2 en el celular, una fila desde 460 px. Sin scroll lateral. */}
        <nav className="mx-auto grid max-w-5xl grid-cols-2 gap-2 px-4 pb-4 min-[460px]:grid-cols-4" aria-label="Secciones del panel">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                `flex min-h-11 items-center justify-center gap-2 border px-2 text-xs font-semibold uppercase tracking-[0.15em] ${
                  isActive || (t.also && t.also.some((a) => pathname.startsWith(a)))
                    ? "border-oro bg-oro/15 text-oro"
                    : "border-oro/25 text-crema/80 hover:border-oro/60"
                }`
              }
            >
              {t.label}
              {t.to === "/admin/pedidos" && newCount > 0 && (
                <span
                  className="min-w-5 rounded-full bg-oro px-1.5 text-center text-xs font-bold tabular-nums leading-5 text-noche"
                  aria-label={`${newCount} por confirmar`}
                  title={`${newCount} por confirmar`}
                >
                  {newCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </header>

      {setup.data === false && (
        <div className="border-b border-oro/40 bg-oro/10 px-4 py-3 text-center text-sm">
          Falta la configuración inicial de la tienda.{" "}
          <Link to="/admin/ajustes" className="font-semibold text-oro underline underline-offset-4">
            Hacela en Ajustes
          </Link>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <Outlet context={{ reloadSetup: setup.reload }} />
      </main>

      {/* Aviso de pedido nuevo */}
      {toast && (
        <div className="fixed inset-x-3 top-[calc(1rem+env(safe-area-inset-top))] z-40 mx-auto max-w-md border border-oro bg-panel p-4 shadow-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-oro">Pedido nuevo</p>
          <p className="mt-1 font-medium">
            #{toast.number} · {toast.customerName} · {formatARS(toast.total)}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                navigate(`/admin/pedidos/${toast.id}`);
                dismissToast();
              }}
              className="btn-oro min-h-11 px-4"
            >
              Ver pedido
            </button>
            <button type="button" onClick={dismissToast} className="min-h-11 border border-oro/40 px-4 text-xs font-semibold uppercase tracking-[0.15em] text-crema/85">
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
