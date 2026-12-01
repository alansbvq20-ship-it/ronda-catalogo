// Piezas visuales compartidas por las pantallas del panel.
import type { OrderStatus } from "../shared/types";
import { STATUS_LABEL } from "../shared/types";

const statusStyle: Record<OrderStatus, string> = {
  nuevo: "border-sky-300/60 bg-sky-400/10 text-sky-200",
  confirmado: "border-violet-300/60 bg-violet-400/10 text-violet-200",
  preparado: "border-oro/60 bg-oro/10 text-oro",
  entregado: "border-green-300/60 bg-green-400/10 text-green-200",
  cancelado: "border-crema/30 bg-crema/5 text-crema/70",
};

const badge = "inline-block border px-2 py-0.5 text-xs font-medium uppercase tracking-[0.1em]";

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`${badge} ${statusStyle[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function PaidBadge({ paid }: { paid: boolean }) {
  return paid ? (
    <span className={`${badge} border-green-300/60 bg-green-400/10 text-green-200`}>Pagado</span>
  ) : (
    <span className={`${badge} border-calabaza-400/70 text-calabaza-400`}>Sin pagar</span>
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

/** "hace 5 min", "hace 2 horas", "hace 3 días". */
export function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "recién";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} ${hours === 1 ? "hora" : "horas"}`;
  const days = Math.round(hours / 24);
  return `hace ${days} ${days === 1 ? "día" : "días"}`;
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`min-w-0 border border-oro/25 bg-panel p-4 ${className}`}>{children}</div>;
}

export function PageTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3 border-b border-oro/25 pb-3">
      <h1 className="font-display text-[30px] font-semibold leading-none text-oro">{children}</h1>
      {action}
    </div>
  );
}

/** Campos de formulario: fondo verde, borde dorado fino (clase .campo de oscuro.css). */
export const inputClass = "campo";
