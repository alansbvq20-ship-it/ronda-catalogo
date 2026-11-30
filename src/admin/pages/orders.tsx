import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { formatARS } from "../../shared/format";
import type { Order } from "../../shared/types";
import { useAdminData } from "../orders-context";
import { Card, PageTitle, PaidBadge, StatusBadge, inputClass, timeAgo } from "../ui";

type Filter = { key: string; label: string; match: (o: Order) => boolean };

const FILTERS: Filter[] = [
  { key: "activos", label: "En curso", match: (o) => ["nuevo", "confirmado", "preparado"].includes(o.status) },
  { key: "nuevo", label: "Nuevos", match: (o) => o.status === "nuevo" },
  { key: "confirmado", label: "Confirmados", match: (o) => o.status === "confirmado" },
  { key: "preparado", label: "Preparados", match: (o) => o.status === "preparado" },
  { key: "sin-cobrar", label: "Sin cobrar", match: (o) => !o.paid && o.status !== "cancelado" },
  { key: "entregado", label: "Entregados", match: (o) => o.status === "entregado" },
  { key: "cancelado", label: "Cancelados", match: (o) => o.status === "cancelado" },
  { key: "todos", label: "Todos", match: () => true },
];

export function OrdersPage() {
  const { orders, loaded, ordersError } = useAdminData();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const filter = FILTERS.find((f) => f.key === params.get("f")) ?? FILTERS[0];

  const text = search.trim().toLowerCase();
  const list = orders
    .filter(filter.match)
    .filter((o) => !text || o.customerName.toLowerCase().includes(text) || String(o.number).includes(text));

  return (
    <>
      <PageTitle>Pedidos</PageTitle>

      {ordersError && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{ordersError}</p>}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-3">
        {FILTERS.map((f) => {
          const count = orders.filter(f.match).length;
          const active = f.key === filter.key;
          return (
            <button
              key={f.key}
              onClick={() => setParams(f.key === "activos" ? {} : { f: f.key })}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm ring-1 ${active ? "bg-yerba-700 text-white ring-yerba-700" : "bg-white ring-black/10"}`}
            >
              {f.label} {f.key !== "todos" && count > 0 && <span className="opacity-70">({count})</span>}
            </button>
          );
        })}
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar por nombre o número…"
        className={`${inputClass} mb-4`}
      />

      {!loaded ? (
        <p className="text-black/50">Cargando pedidos…</p>
      ) : list.length === 0 ? (
        <Card className="py-10 text-center text-black/50">No hay pedidos acá.</Card>
      ) : (
        <ul className="grid gap-2">
          {list.map((o) => (
            <li key={o.id}>
              <Link to={`/admin/pedidos/${o.id}`}>
                <Card className={`flex items-center gap-3 transition hover:shadow-md ${o.status === "nuevo" ? "ring-2 ring-sky-300" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2">
                      <span className="font-semibold">#{o.number}</span>
                      <span className="truncate">{o.customerName}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-black/50">
                      {timeAgo(o.createdAt)} · {o.items.reduce((n, i) => n + i.quantity, 0)} prod. ·{" "}
                      {o.delivery === "envio" ? "Envío" : "Retiro"}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <StatusBadge status={o.status} />
                      <PaidBadge paid={o.paid} />
                    </div>
                  </div>
                  <p className="font-semibold tabular-nums">{formatARS(o.total)}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
