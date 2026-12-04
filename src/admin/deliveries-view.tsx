import { useState } from "react";
import { Link } from "react-router";
import {
  arDate,
  type DeliveryGroup,
  deliveryPromise,
  findZone,
  formatDeliveryDate,
  groupDeliveries,
  nextDeliveryDates,
  orderAddress,
} from "../shared/delivery";
import { formatARS } from "../shared/format";
import { normalizeArPhone, whatsappUrl } from "../shared/order-logic";
import { repo } from "../shared/repo";
import type { Order, Settings } from "../shared/types";
import { RouteList } from "./route-planner";
import { Card, PaidBadge } from "./ui";

/**
 * REPARTOS: los pedidos agrupados por día de entrega y zona, para salir a repartir.
 * En cada grupo: ruta de Google Maps con todas las paradas, tildar entregados y mover un pedido a otra fecha.
 */
export function DeliveriesView({ orders, settings }: { orders: Order[]; settings: Settings | null }) {
  const groups = groupDeliveries(orders);

  if (groups.length === 0) {
    return (
      <Card className="py-10 text-center text-crema/70">
        No hay pedidos para repartir. Acá aparecen los pedidos por día de entrega y zona, con retiros y envíos a coordinar aparte.
      </Card>
    );
  }
  return (
    <div className="grid gap-4">
      {groups.map((g) => (
        <GroupCard key={g.key} group={g} settings={settings} />
      ))}
    </div>
  );
}

function GroupCard({ group, settings }: { group: DeliveryGroup; settings: Settings | null }) {
  const [route, setRoute] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Pedidos movidos de fecha en esta pantalla: guardamos el link de WhatsApp para avisarle al cliente.
  const [moved, setMoved] = useState<Record<string, { text: string; url: string }>>({});

  const delivered = group.orders.filter((o) => o.status === "entregado").length;
  const stops = group.orders.filter((o) => o.delivery === "envio" && o.status !== "entregado" && o.address.trim() !== "");
  const zone = settings && group.zoneId ? findZone(settings, group.zoneId) : undefined;
  const open = group.orders.length - delivered;

  async function toggleDelivered(o: Order, done: boolean) {
    setError(null);
    setBusyId(o.id);
    try {
      await repo.setOrderStatus(o.id, done ? "entregado" : "preparado");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar el estado.");
    } finally {
      setBusyId(null);
    }
  }

  async function move(o: Order, date: string) {
    setError(null);
    setBusyId(o.id);
    try {
      await repo.updateOrder(o.id, { deliveryDate: date });
      const first = o.customerName.trim().split(/\s+/)[0];
      const text = `¡Hola ${first}! Te escribimos de ${settings?.storeName ?? "la tienda"}: movimos la entrega de tu pedido #${o.number} al ${formatDeliveryDate(date)}${o.deliveryHours ? `, ${o.deliveryHours}` : ""}. ¡Gracias por la paciencia!`;
      setMoved((all) => ({ ...all, [o.id]: { text: `Pasó al ${formatDeliveryDate(date)}.`, url: whatsappUrl(normalizeArPhone(o.phone), text) } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo mover el pedido.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className={`grid gap-3 ${group.late ? "border-calabaza-400/70" : ""}`}>
      <div>
        <h2 className="font-display text-2xl font-semibold leading-tight text-oro first-letter:uppercase">{group.title}</h2>
        <p className="text-sm text-crema/75">
          {group.orders.length} {group.orders.length === 1 ? "pedido" : "pedidos"}
          {delivered > 0 && ` · ${delivered} entregado${delivered === 1 ? "" : "s"}`}
          {group.toCollect > 0 && (
            <>
              {" · "}
              <span className="font-semibold text-crema">A cobrar {formatARS(group.toCollect)}</span>
            </>
          )}
        </p>
        {group.late && <p className="text-sm font-medium text-calabaza-400">Atrasado: la fecha ya pasó y quedan {open} sin entregar.</p>}
        {group.kind === "coordinar" && <p className="text-xs text-crema/70">Envíos sin día fijo: se coordinan con el cliente por WhatsApp.</p>}
      </div>

      {stops.length > 0 && (
        <button type="button" onClick={() => setRoute((v) => !v)} aria-expanded={route} className="btn-oro">
          {route ? "Cerrar la ruta" : `Ruta de este reparto (${stops.length})`}
        </button>
      )}
      {route && <RouteList key={stops.map((o) => o.id).join(",")} pending={stops} defaultLocality={settings?.defaultLocality ?? ""} title="Paradas de este reparto" />}

      {error && (
        <p role="alert" className="border border-red-400/60 bg-red-950/40 p-2 text-sm text-red-200">
          {error}
        </p>
      )}

      <ul className="divide-y divide-oro/15 border border-oro/20">
        {group.orders.map((o) => {
          const done = o.status === "entregado";
          const dates =
            zone && group.kind === "fecha"
              ? nextDeliveryDates(zone, settings!, Date.now(), 5, true).filter((d) => d !== o.deliveryDate && d >= arDate())
              : [];
          return (
            <li key={o.id} className="grid gap-2 p-3">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={done}
                  disabled={busyId === o.id || o.status === "nuevo"}
                  onChange={(e) => void toggleDelivered(o, e.target.checked)}
                  aria-label={`Marcar entregado el pedido #${o.number}`}
                  className="mt-1 h-6 w-6 shrink-0 accent-oro"
                />
                <div className="min-w-0 flex-1 text-sm">
                  <p className={`font-semibold ${done ? "line-through opacity-60" : ""}`}>
                    <Link to={`/admin/pedidos/${o.id}`} className="underline-offset-4 hover:underline">
                      #{o.number}
                    </Link>{" "}
                    · {o.customerName}
                  </p>
                  {o.delivery === "envio" && <p className="break-words text-crema/75">{orderAddress(o) || "sin dirección"}</p>}
                  {o.status === "nuevo" && <p className="text-xs text-calabaza-400">Por confirmar: confirmalo antes de entregarlo.</p>}
                </div>
                <div className="shrink-0 text-right text-sm">
                  <p className="font-semibold tabular-nums">{formatARS(o.total)}</p>
                  <PaidBadge paid={o.paid} />
                </div>
              </div>

              {moved[o.id] ? (
                <p className="ml-9 text-sm text-green-200">
                  {moved[o.id].text}{" "}
                  <a href={moved[o.id].url} target="_blank" rel="noreferrer" className="font-semibold text-oro underline underline-offset-4">
                    Avisarle por WhatsApp
                  </a>
                </p>
              ) : (
                dates.length > 0 &&
                !done && (
                  <label className="ml-9 flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-crema/70">Mover a</span>
                    <select
                      value=""
                      disabled={busyId === o.id}
                      onChange={(e) => e.target.value && void move(o, e.target.value)}
                      aria-label={`Mover el pedido #${o.number} a otra fecha`}
                      className="campo min-h-10 w-auto py-1"
                    >
                      <option value="">otra fecha…</option>
                      {dates.map((d) => (
                        <option key={d} value={d}>
                          {formatDeliveryDate(d)}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              )}
              {deliveryPromise(o) && group.kind !== "fecha" && <p className="ml-9 text-xs text-crema/70">{deliveryPromise(o)}</p>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
