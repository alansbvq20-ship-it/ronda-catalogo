import { useEffect, useState } from "react";
import { useAdminData } from "../orders-context";
import { Link, useParams } from "react-router";
import { formatARS } from "../../shared/format";
import { directionsUrl, formatArPhone, hasPriceToConfirm, lineTotal, normalizeArPhone, whatsappUrl } from "../../shared/order-logic";
import { deliveryPromise, orderAddress } from "../../shared/delivery";
import { discountLabel } from "../../shared/offers";
import { repo } from "../../shared/repo";
import { useAsync } from "../../shared/use-async";
import { itemLabel } from "../../shared/variants";
import {
  ORDER_STATUSES,
  PAYMENT_LABEL,
  PAYMENT_METHODS,
  STATUS_LABEL,
  type Order,
  type OrderStatus,
  type PaymentMethod,
} from "../../shared/types";
import { Card, PaidBadge, StatusBadge, formatDateTime } from "../ui";

// El paso siguiente de cada estado, para el botón principal
const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  nuevo: { status: "confirmado", label: "Confirmar pedido" },
  confirmado: { status: "preparado", label: "Marcar como preparado" },
  preparado: { status: "entregado", label: "Marcar como entregado" },
};

export function OrderPage() {
  const { id = "" } = useParams();
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const { settings } = useAdminData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const products = useAsync(() => repo.listProducts({ all: true }));

  useEffect(() => repo.watchOrder(id, setOrder), [id]);

  if (order === undefined) return <p className="text-crema/70">Cargando…</p>;
  if (order === null)
    return (
      <p>
        No existe este pedido.{" "}
        <Link to="/admin/pedidos" className="underline">
          Volver
        </Link>
      </p>
    );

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

  const setStatus = (status: OrderStatus) => {
    if (status === "cancelado" && !confirm(`¿Cancelar el pedido #${order.number}? Si tenía stock reservado, vuelve al catálogo.`)) return;
    void run(() => repo.setOrderStatus(order.id, status));
  };

  const next = NEXT[order.status];
  const firstName = order.customerName.split(" ")[0];
  const wa = (text: string) => whatsappUrl(normalizeArPhone(order.phone), text);

  // ¿Algún precio del pedido es distinto al del catálogo? (puede pasar si cambiaste
  // el precio después, o si alguien manipuló el pedido desde el navegador)
  const mismatched = order.items.filter((i) => {
    const p = products.data?.find((x) => x.id === i.productId);
    return p && p.price !== i.unitPrice;
  });

  return (
    <div className="grid gap-4">
      <Link to="/admin/pedidos" className="text-sm text-oro">
        ← Pedidos
      </Link>

      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-3xl">Pedido #{order.number}</h1>
        <StatusBadge status={order.status} />
        <PaidBadge paid={order.paid} />
        {order.source === "particular" && (
          <span className="inline-block border border-oro/60 px-2 py-0.5 text-xs font-medium uppercase tracking-[0.1em] text-oro">Particular</span>
        )}
      </div>
      <p className="-mt-3 text-sm text-crema/70">{formatDateTime(order.createdAt)}</p>

      {error && <p className="border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}

      {/* Estado */}
      <Card className="grid gap-3">
        {next && (
          <button
            disabled={busy}
            onClick={() => setStatus(next.status)}
            className="btn-oro px-5 py-3 disabled:opacity-50"
          >
            {next.label}
          </button>
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-crema/70">Estado:</span>
          <select
            value={order.status}
            disabled={busy}
            onChange={(e) => setStatus(e.target.value as OrderStatus)}
            className="rounded-none bg-panel px-2 py-1.5 border border-oro/30"
          >
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <span className="text-xs text-crema/60">El stock se reserva cuando el cliente envía el pedido y vuelve si lo cancelás.</span>
        </div>
      </Card>

      {/* Pago */}
      <Card className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            checked={order.paid}
            disabled={busy}
            onChange={(e) => void run(() => repo.updateOrder(order.id, { paid: e.target.checked }))}
            className="h-5 w-5 accent-oro"
          />
          Cobrado
        </label>
        <select
          value={order.paymentMethod}
          disabled={busy}
          onChange={(e) => void run(() => repo.updateOrder(order.id, { paymentMethod: e.target.value as PaymentMethod }))}
          className="rounded-none bg-panel px-2 py-1.5 text-sm border border-oro/30"
        >
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {PAYMENT_LABEL[m]}
            </option>
          ))}
        </select>
        {order.paidAt && <span className="text-xs text-crema/70">Cobrado el {formatDateTime(order.paidAt)}</span>}
      </Card>

      {/* Cliente */}
      <Card className="grid gap-2">
        <p className="text-lg font-semibold">{order.customerName}</p>
        <p className="text-sm">{formatArPhone(order.phone) ?? order.phone}</p>
        <p className="text-sm">
          {order.delivery === "envio" ? (
            <>
              <span className="font-medium">Envío a:</span> {orderAddress(order)}
            </>
          ) : (
            <span className="font-medium">Retira</span>
          )}
        </p>
        {order.delivery === "envio" && order.zoneName && (
          <p className="text-sm">
            <span className="font-medium">Zona:</span> {order.zoneName}
            {" · "}
            {deliveryPromise(order) ? <span className="font-medium text-oro">{deliveryPromise(order)}</span> : "a coordinar"}
          </p>
        )}
        {order.notes && <p className="rounded-none bg-oro/5 p-2 text-sm">“{order.notes}”</p>}
        <div className="mt-1 flex flex-wrap gap-2">
          {order.delivery === "envio" && order.address.trim() && (
            <a href={directionsUrl(orderAddress(order), settings?.defaultLocality)} target="_blank" rel="noreferrer" className="btn-oro px-4 py-2">
              Cómo llegar
            </a>
          )}
          <a href={wa(`¡Hola ${firstName}! Te escribimos por tu pedido #${order.number}.`)} target="_blank" rel="noreferrer" className="btn-oro px-4 py-2">
            WhatsApp
          </a>
          <a
            href={wa(`¡Hola ${firstName}! Confirmamos tu pedido #${order.number} por ${formatARS(order.total)}. ¡Gracias!`)}
            target="_blank"
            rel="noreferrer"
            className="btn-oro px-4 py-2"
          >
            Enviar confirmación
          </a>
          <a
            href={wa(
              order.delivery === "envio"
                ? `¡Hola ${firstName}! Tu pedido #${order.number} ya salió. ¡Que lo disfrutes!`
                : `¡Hola ${firstName}! Tu pedido #${order.number} ya está listo para retirar.`,
            )}
            target="_blank"
            rel="noreferrer"
            className="btn-oro px-4 py-2"
          >
            {order.delivery === "envio" ? "Avisar que salió" : "Avisar que está listo"}
          </a>
        </div>
      </Card>

      {/* Productos */}
      <Card>
        {mismatched.length > 0 && (
          <p className="mb-3 border border-oro/50 bg-oro/10 p-2 text-sm">
            Ojo: el precio de {mismatched.map((i) => i.name).join(", ")} es distinto al del catálogo actual. Revisalo antes de cobrar.
          </p>
        )}
        <ul className="divide-y divide-oro/15">
          {order.items.map((i, index) => (
            <li key={index} className="flex justify-between gap-3 py-2 text-sm">
              <span>
                <span className="font-medium">{i.quantity} ×</span> {itemLabel(i)}
                <span className="block text-xs text-crema/60">{i.unitPrice === null ? "precio a consultar" : `${formatARS(i.unitPrice)} c/u`}</span>
              </span>
              <span className={i.unitPrice === null ? "text-calabaza-400" : "tabular-nums"}>{i.unitPrice === null ? "a consultar" : formatARS(lineTotal(i))}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-2 grid gap-1 border-t border-oro/25 pt-2 text-sm">
          <div className="flex justify-between">
            <dt>Productos</dt>
            <dd className="tabular-nums">{formatARS(order.subtotal)}</dd>
          </div>
          {Boolean(order.discount) && (
            <div className="flex justify-between gap-3 text-calabaza-400">
              <dt>{discountLabel(order.paymentMethod, order.discountPercent ?? 0)}</dt>
              <dd className="shrink-0 tabular-nums">-{formatARS(order.discount ?? 0)}</dd>
            </div>
          )}
          {order.delivery === "envio" && (
            <div className="flex justify-between">
              <dt>Envío</dt>
              <dd className="tabular-nums">{order.deliveryCost ? formatARS(order.deliveryCost) : "—"}</dd>
            </div>
          )}
          <div className="flex justify-between text-base font-semibold">
            <dt>{hasPriceToConfirm(order.items) ? "Total parcial" : "Total"}</dt>
            <dd className="tabular-nums">{formatARS(order.total)}</dd>
          </div>
        </dl>
      </Card>

      {order.status !== "cancelado" && (
        <button onClick={() => setStatus("cancelado")} disabled={busy} className="justify-self-start text-sm text-red-300 underline">
          Cancelar pedido
        </button>
      )}
    </div>
  );
}
