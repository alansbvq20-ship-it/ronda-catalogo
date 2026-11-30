// Piezas visuales compartidas por las pantallas del panel.
import type { OrderStatus } from "../shared/types";
import { STATUS_LABEL } from "../shared/types";

const statusStyle: Record<OrderStatus, string> = {
  nuevo: "bg-sky-100 text-sky-800",
  confirmado: "bg-violet-100 text-violet-800",
  preparado: "bg-amber-100 text-amber-900",
  entregado: "bg-green-100 text-green-800",
  cancelado: "bg-stone-200 text-stone-600",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyle[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PaidBadge({ paid }: { paid: boolean }) {
  return paid ? (
    <span className="inline-block rounded-full bg-green-600 px-2.5 py-0.5 text-xs font-medium text-white">Pagado</span>
  ) : (
    <span className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium text-red-700 ring-1 ring-red-200">
      Sin pagar
    </span>
  );
}

const dateTime = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

export function formatDateTime(iso: string) {
  return dateTime.format(new Date(iso));
}

/** "hace 5 min", "hace 2 h", o la fecha si es más viejo. */
export function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "recién";
  if (minutes < 60) return `hace ${minutes} min`;
  if (minutes < 24 * 60) return `hace ${Math.round(minutes / 60)} h`;
  return formatDateTime(iso);
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 ${className}`}>{children}</div>;
}

export function PageTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="font-display text-3xl">{children}</h1>
      {action}
    </div>
  );
}

export const inputClass =
  "w-full rounded-xl bg-white px-4 py-2.5 ring-1 ring-black/15 outline-none focus:ring-2 focus:ring-yerba-500";
