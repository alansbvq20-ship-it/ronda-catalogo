import { useEffect, useState } from "react";
import { Link } from "react-router";
import { formatARS } from "../shared/format";
import {
  hasPriceToConfirm,
  lineTotal,
  directionsUrl,
  formatArPhone,
  needsWhatsappNudge,
  normalizeArPhone,
  PRICE_ON_REQUEST,
  repriceOrder,
  whatsappToCustomer,
  whatsappUrl,
  WHATSAPP_NUDGE_TEXT,
} from "../shared/order-logic";
import { deliveryPromise, orderAddress, shippingText } from "../shared/delivery";
import { discountLabel } from "../shared/offers";
import { repo } from "../shared/repo";
import { PAYMENT_LABEL, type Order } from "../shared/types";
import { itemLabel } from "../shared/variants";
import { useAdminData } from "./orders-context";
import { Card, PaidBadge, StatusBadge, formatDateTime, timeAgo } from "./ui";

/** Un pedido como tarjeta, con todo lo necesario para atenderlo sin entrar al detalle. */
export function OrderCard({ order, storeName }: { order: Order; storeName: string }) {
  const { settings } = useAdminData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(id);
  }, [copied]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }

  const setStatus = (status: "confirmado" | "entregado" | "cancelado") => run(() => repo.setOrderStatus(order.id, status));

  function discard() {
    const stockNote = order.stockApplied ? " El stock reservado vuelve al catálogo." : "";
    if (!confirm(`¿Descartar el pedido #${order.number} de ${order.customerName}? Se cancela.${stockNote}`)) return;
    void setStatus("cancelado");
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(orderAddress(order));
      setCopied(true);
    } catch {
      setError("No se pudo copiar. Mantené apretada la dirección para copiarla a mano.");
    }
  }

  const isOpen = order.status === "nuevo" || order.status === "confirmado" || order.status === "preparado";
  const canDeliver = order.status === "confirmado" || order.status === "preparado";
  const delivery = order.delivery === "envio" && order.address.trim() !== "";
  const units = order.items.reduce((n, i) => n + i.quantity, 0);
  const partial = hasPriceToConfirm(order.items);

  return (
    <Card className={`grid gap-3 ${order.status === "nuevo" ? "border-sky-300/70" : ""}`}>
      {/* Número, estado y fecha */}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/admin/pedidos/${order.id}`} className="font-display text-3xl font-semibold leading-none" title="Ver el detalle del pedido">
            #{order.number}
          </Link>
          <StatusBadge status={order.status} />
          <PaidBadge paid={order.paid} />
        </div>
        <p className="mt-1.5 text-sm text-crema/70">
          {formatDateTime(order.createdAt)} · {timeAgo(order.createdAt)}
        </p>
      </div>

      {needsWhatsappNudge(order) && (
        <p role="note" className="border border-calabaza-400 bg-calabaza-400/10 p-3 text-sm leading-snug text-crema">
          {WHATSAPP_NUDGE_TEXT}
        </p>
      )}

      {/* Cliente */}
      <div className="grid gap-1 text-sm">
        <p className="text-lg font-semibold leading-tight">{order.customerName}</p>
        <p>
          <a href={`tel:+${normalizeArPhone(order.phone)}`} className="underline underline-offset-4">
            {formatArPhone(order.phone) ?? order.phone}
          </a>
        </p>
        <p>
          {order.delivery === "envio" ? (
            <>
              <span className="text-crema/70">Envío a:</span> {orderAddress(order) || "sin dirección"}
            </>
          ) : (
            <span className="text-crema/70">Retira en el local</span>
          )}
        </p>
        {order.delivery === "envio" && order.zoneName && (
          <p>
            <span className="text-crema/70">Zona:</span> {order.zoneName}
            {" · "}
            {deliveryPromise(order) ? <span className="font-medium text-oro">{deliveryPromise(order)}</span> : "a coordinar"}
          </p>
        )}
        <p>
          <span className="text-crema/70">Pago:</span> {PAYMENT_LABEL[order.paymentMethod]}
        </p>
        {order.notes && <p className="mt-1 bg-oro/5 p-2">“{order.notes}”</p>}
      </div>

      {/* Productos y total (o los campos para corregir precios) */}
      {editing ? (
        <PriceEditor
          order={order}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSave={(prices, shipping, quantities) =>
            run(async () => {
              await repo.repriceOrder(order.id, prices, shipping, quantities);
              setEditing(false);
            })
          }
        />
      ) : (
        <div className="border-t border-oro/20 pt-3">
          <ul className="grid gap-1 text-sm">
            {order.items.map((i, n) => (
              <li key={n} className="flex justify-between gap-3">
                <span className="min-w-0">
                  <span className="font-semibold">{i.quantity} ×</span> {itemLabel(i)}
                </span>
                {i.unitPrice === null ? (
                  <span className="shrink-0 text-xs font-medium uppercase tracking-[0.1em] text-calabaza-400">{PRICE_ON_REQUEST}</span>
                ) : (
                  <span className="shrink-0 tabular-nums text-crema/80">{formatARS(lineTotal(i))}</span>
                )}
              </li>
            ))}
          </ul>
          {Boolean(order.discount) && (
            <p className="mt-2 flex justify-between gap-3 text-sm text-calabaza-400">
              <span>{discountLabel(order.paymentMethod, order.discountPercent ?? 0)}</span>
              <span className="shrink-0 tabular-nums">-{formatARS(order.discount ?? 0)}</span>
            </p>
          )}
          {order.delivery === "envio" && (
            <p className="mt-2 flex justify-between text-sm text-crema/70">
              <span>Envío</span>
              <span className="tabular-nums">{order.zoneId && settings ? shippingText(order, settings) : order.deliveryCost ? formatARS(order.deliveryCost) : "A coordinar / gratis"}</span>
            </p>
          )}
          <p className="mt-2 flex items-baseline justify-between border-t border-oro/20 pt-2 font-display text-3xl font-semibold text-oro">
            <span className="text-base font-sans font-normal text-crema/70">
              {partial ? "Total parcial" : "Total"} · {units} {units === 1 ? "producto" : "productos"}
            </span>
            <span className="tabular-nums">{formatARS(order.total)}</span>
          </p>
          {partial && (
            <p className="mt-1 text-xs text-calabaza-400">Hay productos a consultar: completá el precio con EDITAR PRECIOS.</p>
          )}
        </div>
      )}

      {error && <p role="alert" className="border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}

      {/* Cobrado */}
      <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
        <input
          type="checkbox"
          checked={order.paid}
          disabled={busy}
          onChange={(e) => void run(() => repo.updateOrder(order.id, { paid: e.target.checked }))}
          className="h-5 w-5 accent-oro"
        />
        Cobrado
        {order.paidAt && <span className="text-xs font-normal text-crema/70">el {formatDateTime(order.paidAt)}</span>}
      </label>

      {/* Acciones */}
      <div className="flex flex-wrap gap-2">
        {order.status === "nuevo" && (
          <button type="button" disabled={busy} onClick={() => void setStatus("confirmado")} className="btn-oro bg-oro text-noche">
            Confirmar
          </button>
        )}
        {canDeliver && (
          <button type="button" disabled={busy} onClick={() => void setStatus("entregado")} className="btn-oro">
            Marcar entregado
          </button>
        )}
        <a
          href={whatsappUrl(normalizeArPhone(order.phone), whatsappToCustomer(order, storeName))}
          target="_blank"
          rel="noreferrer"
          className="btn-oro"
        >
          Escribirle
        </a>
        {delivery && (
          <a href={directionsUrl(orderAddress(order), settings?.defaultLocality)} target="_blank" rel="noreferrer" className="btn-oro">
            Cómo llegar
          </a>
        )}
        {delivery && (
          <button type="button" onClick={() => void copyAddress()} className="btn-oro">
            {copied ? "¡Copiada!" : "Copiar dirección"}
          </button>
        )}
        {order.status !== "cancelado" && !editing && (
          <button type="button" disabled={busy} onClick={() => setEditing(true)} className="btn-oro">
            Editar precios
          </button>
        )}
        {isOpen && (
          <button type="button" disabled={busy} onClick={discard} className="btn-peligro">
            Descartar
          </button>
        )}
      </div>
    </Card>
  );
}

/** Corrige el precio de cada línea y el envío; muestra el total nuevo antes de guardar. */
function PriceEditor({
  order,
  busy,
  onSave,
  onCancel,
}: {
  order: Order;
  busy: boolean;
  onSave: (prices: (number | null)[], shipping: number, quantities: number[]) => void;
  onCancel: () => void;
}) {
  const [prices, setPrices] = useState(() => order.items.map((i) => (i.unitPrice === null ? "" : String(i.unitPrice))));
  const [quantities, setQuantities] = useState(() => order.items.map((i) => String(i.quantity)));
  const [shipping, setShipping] = useState(String(order.deliveryCost));

  // Un precio vacío solo vale en los productos que ya estaban "a consultar"; en los demás es un error.
  const parsed = prices.map((p, n) => (p.trim() === "" ? (order.items[n].unitPrice === null ? null : NaN) : Number(p)));
  const parsedQty = quantities.map((q) => (q.trim() === "" ? NaN : Number(q)));
  const preview = repriceOrder(order, parsed, shipping.trim() === "" ? NaN : Number(shipping), parsedQty);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!("error" in preview)) onSave(parsed, order.delivery === "envio" ? Number(shipping) : 0, parsedQty);
      }}
      className="grid gap-3 border-t border-oro/20 pt-3"
    >
      <p className="etiqueta text-oro">Editar precios y cantidades</p>
      {order.items.map((item, n) => (
        <div key={n} className="grid gap-1.5 border border-oro/20 p-2.5 text-sm">
          <span className="font-semibold">{itemLabel(item)}</span>
          <div className="grid grid-cols-[5rem_1fr] gap-3">
            <label className="grid gap-1">
              <span className="text-xs text-crema/70">Cantidad</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                step={1}
                value={quantities[n]}
                onChange={(e) => setQuantities((all) => all.map((q, i) => (i === n ? e.target.value : q)))}
                aria-label={`Cantidad de ${item.name}`}
                className="campo text-right tabular-nums"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-xs text-crema/70">
                {item.unitPrice === null ? "Precio por unidad (a consultar)" : "Precio por unidad"}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={prices[n]}
                placeholder={item.unitPrice === null ? "consultar" : undefined}
                onChange={(e) => setPrices((all) => all.map((p, i) => (i === n ? e.target.value : p)))}
                aria-label={`Precio de ${item.name}`}
                className="campo text-right tabular-nums"
              />
            </label>
          </div>
        </div>
      ))}
      {order.delivery === "envio" && (
        <label className="grid grid-cols-[1fr_8.5rem] items-center gap-3 text-sm">
          <span className="font-semibold">Envío</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={shipping}
            onChange={(e) => setShipping(e.target.value)}
            className="campo text-right tabular-nums"
          />
        </label>
      )}
      <p className="flex items-baseline justify-between border-t border-oro/20 pt-2 font-display text-3xl font-semibold text-oro">
        <span className="font-sans text-base font-normal text-crema/70">{"error" in preview || !hasPriceToConfirm(preview.items) ? "Total nuevo" : "Total parcial"}</span>
        <span className="tabular-nums">{"error" in preview ? "—" : formatARS(preview.total)}</span>
      </p>
      {"error" in preview && <p className="text-sm text-calabaza-400">{preview.error}</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy || "error" in preview} className="btn-oro bg-oro text-noche">
          Guardar precios
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="btn-oro">
          Cancelar
        </button>
      </div>
    </form>
  );
}
