import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { matchesOrderSearch, ORDER_FILTERS } from "../../shared/order-logic";
import type { OrderSource } from "../../shared/types";
import { useAdminData } from "../orders-context";
import { DeliveriesView } from "../deliveries-view";
import { groupDeliveries } from "../../shared/delivery";
import { OrderCard } from "../order-card";
import { RoutePlanner } from "../route-planner";
import { Card, PageTitle, inputClass } from "../ui";

const SOURCES: { key: OrderSource; label: string }[] = [
  { key: "catalogo", label: "Pedidos por catálogo" },
  { key: "particular", label: "Pedidos particulares" },
];

export function OrdersPage() {
  const { orders, loaded, ordersError, settings } = useAdminData();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");

  const view = params.get("v") === "repartos" ? "repartos" : "pedidos";
  const source: OrderSource = params.get("o") === "particular" ? "particular" : "catalogo";
  const filter = ORDER_FILTERS.find((f) => f.key === params.get("f")) ?? ORDER_FILTERS[0];

  // La URL guarda el selector y el filtro (así el botón "atrás" y los links funcionan)
  const go = (next: { o?: OrderSource; f?: string }) => {
    const o = next.o ?? source;
    const f = next.f ?? filter.key;
    const query: Record<string, string> = {};
    if (view === "repartos") query.v = "repartos";
    if (o !== "catalogo") query.o = o;
    if (f !== ORDER_FILTERS[0].key) query.f = f;
    setParams(query);
  };

  const ofSource = orders.filter((o) => o.source === source);
  const list = ofSource.filter(filter.match).filter((o) => matchesOrderSearch(o, search));
  const pendingBySource = (key: OrderSource) => orders.filter((o) => o.source === key && o.status === "nuevo").length;

  return (
    <>
      <PageTitle
        action={
          <Link to="/admin/pedidos/nuevo" className="btn-oro px-4">
            Nuevo pedido
          </Link>
        }
      >
        Pedidos
      </PageTitle>

      {/* Pedidos (lista y filtros) o Repartos (agrupados por día de entrega y zona) */}
      <div className="mb-4 grid grid-cols-2 gap-2" role="tablist" aria-label="Vista de pedidos">
        {(
          [
            { key: "pedidos", label: "Pedidos" },
            { key: "repartos", label: "Repartos" },
          ] as const
        ).map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={view === v.key}
            onClick={() => setParams(v.key === "repartos" ? { v: "repartos" } : {})}
            className={`min-h-11 border px-2 text-sm font-semibold uppercase tracking-[0.12em] ${view === v.key ? "border-oro bg-oro text-noche" : "border-oro/40 text-crema"}`}
          >
            {v.label}
            {v.key === "repartos" && groupDeliveries(orders).length > 0 && ` (${groupDeliveries(orders).length})`}
          </button>
        ))}
      </div>

      {view === "repartos" ? (
        loaded ? <DeliveriesView orders={orders} settings={settings} /> : <p className="text-crema/70">Cargando pedidos…</p>
      ) : (
        <>
      <RoutePlanner orders={orders} defaultLocality={settings?.defaultLocality ?? ""} />

      {ordersError && (
        <p className="mb-4 border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">{ordersError}</p>
      )}

      {/* Selector: pedidos que hizo el cliente en el catálogo / pedidos que cargo yo */}
      <div className="mb-4 grid grid-cols-2 gap-2" role="tablist" aria-label="Origen de los pedidos">
        {SOURCES.map((s) => {
          const active = s.key === source;
          const pending = pendingBySource(s.key);
          return (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => go({ o: s.key })}
              className={`flex min-h-12 items-center justify-center gap-2 border px-2 py-2 text-center text-xs font-semibold uppercase leading-tight tracking-[0.12em] ${
                active ? "border-oro bg-oro text-noche" : "border-oro/40 text-crema"
              }`}
            >
              {s.label}
              {pending > 0 && (
                <span
                  className={`min-w-5 rounded-full px-1.5 text-center text-xs font-bold leading-5 ${active ? "bg-noche text-oro" : "bg-oro text-noche"}`}
                  title={`${pending} por confirmar`}
                >
                  {pending}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Filtros por estado, con cantidad */}
      <div className="mb-3 flex flex-wrap gap-2">
        {ORDER_FILTERS.map((f) => {
          const active = f.key === filter.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => go({ f: f.key })}
              className={`min-h-10 border px-3.5 py-1.5 text-sm ${
                active ? "border-oro bg-oro font-semibold text-noche" : "border-oro/40 text-crema"
              }`}
            >
              {f.label} ({ofSource.filter(f.match).length})
            </button>
          );
        })}
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar por número, nombre o celular…"
        aria-label="Buscar pedidos"
        className={`${inputClass} mb-4`}
      />

      {!loaded ? (
        <p className="text-crema/70">Cargando pedidos…</p>
      ) : list.length === 0 ? (
        <Card className="py-10 text-center text-crema/70">
          {search.trim()
            ? "No encontramos pedidos con esa búsqueda."
            : `No hay pedidos ${filter.label.toLowerCase()} ${source === "catalogo" ? "por catálogo" : "particulares"}.`}
        </Card>
      ) : (
        <ul className="grid gap-3">
          {list.map((o) => (
            <li key={o.id}>
              <OrderCard order={o} storeName={settings?.storeName ?? "la tienda"} />
            </li>
          ))}
        </ul>
      )}
        </>
      )}
    </>
  );
}
