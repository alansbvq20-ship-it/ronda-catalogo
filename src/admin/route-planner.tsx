import { useState } from "react";
import { isPendingDelivery, MAX_ROUTE_STOPS, routeUrl } from "../shared/order-logic";
import { orderAddress } from "../shared/delivery";
import type { Order } from "../shared/types";
import { Card } from "./ui";

/**
 * RUTA DEL DÍA: arma en Google Maps un solo recorrido con las entregas pendientes (envíos confirmados o preparados).
 * Antes de abrirlo muestra la lista, para sacar entregas o cambiar el orden. Sale desde la ubicación actual.
 */
export function RoutePlanner({ orders, defaultLocality }: { orders: Order[]; defaultLocality: string }) {
  const [open, setOpen] = useState(false);
  const pending = orders.filter(isPendingDelivery);

  return (
    <div className="mb-4">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn-oro w-full">
        {open ? "Cerrar ruta del día" : `Ruta del día (${pending.length})`}
      </button>
      {open && <RouteList key={pending.map((o) => o.id).join(",")} pending={pending} defaultLocality={defaultLocality} />}
    </div>
  );
}

/** La lista reordenable de paradas + el botón de Google Maps. También la usa cada grupo de la vista Repartos. */
export function RouteList({ pending, defaultLocality, title = "Entregas del día" }: { pending: Order[]; defaultLocality: string; title?: string }) {
  // El orden y lo que se saca es solo de esta pantalla: no cambia ningún pedido.
  const [ids, setIds] = useState(() => [...pending].sort((a, b) => a.number - b.number).map((o) => o.id));
  const byId = new Map(pending.map((o) => [o.id, o]));
  const stops = ids.flatMap((id) => (byId.get(id) ? [byId.get(id)!] : []));
  const route = routeUrl(stops.map((o) => orderAddress(o)), defaultLocality);

  const move = (index: number, dir: -1 | 1) =>
    setIds((all) => {
      const next = [...all];
      const to = index + dir;
      if (to < 0 || to >= next.length) return all;
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });

  if (pending.length === 0) {
    return (
      <Card className="mt-2 text-sm text-crema/75">
        No hay entregas pendientes. Acá aparecen los pedidos con envío que están confirmados o preparados.
      </Card>
    );
  }

  return (
    <Card className="mt-2 grid gap-3">
      <div>
        <h2 className="font-display text-2xl font-semibold text-oro">{title}</h2>
        <p className="text-sm text-crema/70">
          Sacá las que no vayan o cambiá el orden con las flechas. Google Maps arma el recorrido en este orden, saliendo de donde estés.
        </p>
      </div>

      {stops.length === 0 ? (
        <p className="text-sm text-crema/75">Sacaste todas las entregas.</p>
      ) : (
        <ol className="grid gap-2">
          {stops.map((o, i) => {
            const outOfRoute = i >= MAX_ROUTE_STOPS;
            return (
              <li key={o.id} className={`grid grid-cols-[auto_1fr_auto] items-center gap-2 border p-2 ${outOfRoute ? "border-calabaza-400/60 opacity-60" : "border-oro/25"}`}>
                <span className="grid h-7 w-7 place-items-center border border-oro/60 text-sm font-semibold tabular-nums text-oro">{i + 1}</span>
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">
                    #{o.number} · {o.customerName}
                  </p>
                  <p className="break-words text-crema/75">{orderAddress(o)}</p>
                  {outOfRoute && <p className="text-xs font-medium text-calabaza-400">Queda afuera de este recorrido</p>}
                </div>
                <div className="flex">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir el pedido #${o.number}`} className="grid h-11 w-9 place-items-center text-oro disabled:opacity-25">
                    ↑
                  </button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === stops.length - 1} aria-label={`Bajar el pedido #${o.number}`} className="grid h-11 w-9 place-items-center text-oro disabled:opacity-25">
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => setIds((all) => all.filter((id) => id !== o.id))}
                    aria-label={`Sacar el pedido #${o.number} de la ruta`}
                    className="grid h-11 w-9 place-items-center text-lg text-crema/80"
                  >
                    ×
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {route && route.skipped > 0 && (
        <p role="status" className="border border-calabaza-400/60 p-2 text-sm text-calabaza-400">
          Google Maps permite hasta {MAX_ROUTE_STOPS} paradas por recorrido (9 intermedias y el destino). Hay {stops.length}: la ruta se arma con las
          primeras {MAX_ROUTE_STOPS} y quedan {route.skipped} afuera. Hacé otra ruta con el resto después.
        </p>
      )}

      {route ? (
        <a href={route.url} target="_blank" rel="noreferrer" className="btn-oro bg-oro text-noche">
          Abrir en Google Maps ({route.stops} {route.stops === 1 ? "parada" : "paradas"})
        </a>
      ) : (
        <span className="btn-oro pointer-events-none opacity-40" aria-disabled="true">
          Abrir en Google Maps
        </span>
      )}
    </Card>
  );
}
