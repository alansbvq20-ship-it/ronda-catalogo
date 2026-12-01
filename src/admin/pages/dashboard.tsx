import { useMemo, useState } from "react";
import { formatARS } from "../../shared/format";
import { repo } from "../../shared/repo";
import { dayKey, salesReport, type SalesReport } from "../../shared/report";
import { useAsync } from "../../shared/use-async";
import { PAYMENT_LABEL } from "../../shared/types";
import { useAdminData } from "../orders-context";
import { Card, PageTitle } from "../ui";

// Dashboard de ventas. Cuenta como venta todo pedido COBRADO y no cancelado.

type Period = { key: string; label: string; range: () => [string, string] };

const today = () => dayKey(new Date());
const daysAgo = (n: number) => dayKey(new Date(Date.now() - n * 86400000));

const PERIODS: Period[] = [
  { key: "hoy", label: "Hoy", range: () => [today(), today()] },
  { key: "7", label: "7 días", range: () => [daysAgo(6), today()] },
  { key: "30", label: "30 días", range: () => [daysAgo(29), today()] },
  { key: "mes", label: "Este mes", range: () => [today().slice(0, 8) + "01", today()] },
  {
    key: "mes-pasado",
    label: "Mes pasado",
    range: () => {
      const [y, m] = today().split("-").map(Number);
      const first = new Date(Date.UTC(m === 1 ? y - 1 : y, m === 1 ? 11 : m - 2, 1));
      const last = new Date(Date.UTC(y, m - 1, 0));
      return [first.toISOString().slice(0, 10), last.toISOString().slice(0, 10)];
    },
  },
];

const shortDay = (day: string) => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`;
const compact = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1).replace(".", ",")} M` : n >= 1000 ? `$${Math.round(n / 1000)} mil` : `$${n}`;

export function DashboardPage() {
  const { orders } = useAdminData();
  const [periodKey, setPeriodKey] = useState("7");
  const period = PERIODS.find((p) => p.key === periodKey)!;
  const [from, to] = period.range();

  // Firma de los pedidos: cambia cuando entra o se modifica uno (así no releemos de más)
  const signature = `${orders.length}|${orders.reduce((m, o) => (o.updatedAt > m ? o.updatedAt : m), "")}`;

  const data = useAsync(async () => {
    // Argentina es UTC-3 todo el año: el día empieza a las 03:00 UTC
    const [sales, categories] = await Promise.all([
      repo.listOrdersSince(new Date(`${from}T00:00:00-03:00`)),
      repo.listCategories(),
    ]);
    return salesReport(sales, from, to, categories);
    // se recalcula cuando cambia el período o cambia algún pedido
  }, [from, to, signature]);

  // Pendientes (en vivo, sin importar el período)
  const pendingNew = orders.filter((o) => o.status === "nuevo").length;
  const unpaid = orders.filter((o) => !o.paid && o.status !== "cancelado");

  return (
    <>
      <PageTitle>Ventas</PageTitle>

      <div className="mb-4 flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPeriodKey(p.key)}
            className={`min-h-10 border px-3.5 py-1.5 text-sm ${p.key === periodKey ? "border-oro bg-oro font-semibold text-noche" : "border-oro/40 text-crema"}`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {data.error && <p className="mb-4 border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">{data.error.message}</p>}

      {data.data ? (
        <Report report={data.data} />
      ) : (
        <p className="text-crema/70">Calculando…</p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Card>
          <p className="text-xs text-crema/70">Pedidos nuevos sin atender</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{pendingNew}</p>
        </Card>
        <Card>
          <p className="text-xs text-crema/70">Por cobrar ({unpaid.length} pedidos)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatARS(unpaid.reduce((n, o) => n + o.total, 0))}</p>
        </Card>
      </div>
      <p className="mt-6 text-center text-xs text-crema/60">
        Se cuentan como ventas los pedidos marcados como cobrados y no cancelados, por fecha del pedido.
      </p>
    </>
  );
}

function Report({ report }: { report: SalesReport }) {
  const totalPayment = report.byPayment.reduce((n, p) => n + p.revenue, 0);
  const totalDelivery = report.byDelivery.reduce((n, d) => n + d.orders, 0);

  return (
    <div className="grid gap-4">
      {/* Números principales */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Ventas" value={formatARS(report.revenue)} big />
        <Stat label="Pedidos cobrados" value={String(report.orders)} />
        <Stat label="Ticket promedio" value={formatARS(report.avgTicket)} />
        <Stat label="Productos vendidos" value={String(report.units)} />
      </div>

      {report.byDay.length > 1 && (
        <Card>
          <h2 className="mb-3 font-display text-2xl font-semibold text-oro">Ventas por día</h2>
          <DayChart data={report.byDay} />
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-display text-2xl font-semibold text-oro">Por categoría</h2>
          <Bars rows={report.byCategory.map((c) => ({ label: c.name, value: c.revenue, detail: `${c.units} u.` }))} />
        </Card>
        <Card>
          <h2 className="mb-3 font-display text-2xl font-semibold text-oro">Por forma de pago</h2>
          <Bars
            rows={report.byPayment.map((p) => ({
              label: PAYMENT_LABEL[p.method],
              value: p.revenue,
              detail: `${Math.round((p.revenue / (totalPayment || 1)) * 100)}% · ${p.orders} ped.`,
            }))}
          />
          {totalDelivery > 0 && (
            <p className="mt-4 border-t border-oro/20 pt-3 text-xs text-crema/70">
              Entrega:{" "}
              {report.byDelivery
                .map((d) => `${d.delivery === "envio" ? "envío" : "retiro"} ${Math.round((d.orders / totalDelivery) * 100)}%`)
                .join(" · ")}
            </p>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="mb-3 font-display text-2xl font-semibold text-oro">Más vendidos</h2>
        {report.topProducts.length === 0 ? (
          <Empty />
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-crema/70">
              <tr>
                <th className="pb-2 font-normal">Producto</th>
                <th className="pb-2 pl-3 text-right font-normal">Unidades</th>
                <th className="pb-2 pl-3 text-right font-normal">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-oro/15">
              {report.topProducts.map((p) => (
                <tr key={p.name}>
                  <td className="py-2">{p.name}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{p.units}</td>
                  <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{formatARS(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <Card>
      <p className="text-xs text-crema/70">{label}</p>
      <p className={`mt-1 font-semibold tabular-nums ${big ? "text-2xl text-oro" : "text-xl"}`}>{value}</p>
    </Card>
  );
}

function Empty() {
  return <p className="py-4 text-center text-sm text-crema/60">Sin ventas en este período.</p>;
}

/** Barras horizontales con el valor al lado (una sola serie, un solo color). */
function Bars({ rows }: { rows: { label: string; value: number; detail?: string }[] }) {
  if (rows.length === 0) return <Empty />;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span>{r.label}</span>
            <span className="tabular-nums">
              <span className="font-medium">{formatARS(r.value)}</span>
              {r.detail && <span className="ml-1.5 text-xs text-crema/70">{r.detail}</span>}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-none bg-noche">
            <div className="h-2 rounded-none bg-oro" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Columnas por día, con el valor al tocar/pasar el mouse. */
function DayChart({ data }: { data: { day: string; revenue: number; orders: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  // Máximo "redondo" para el eje (ej: 297.000 -> 300.000)
  const raw = Math.max(...data.map((d) => d.revenue), 1);
  const step = 10 ** Math.floor(Math.log10(raw));
  const max = Math.ceil(raw / step) * step;
  const W = 360, H = 170, top = 10, bottom = 20, left = 58;
  const plotH = H - top - bottom;
  const slot = (W - left) / data.length;
  const bar = Math.max(2, Math.min(28, slot - 4));
  const ticks = useMemo(() => [0, 0.5, 1].map((f) => Math.round(max * f)), [max]);
  const labelEvery = Math.ceil(data.length / 8);
  const shown = hover !== null ? data[hover] : null;

  return (
    <div>
      <p className="mb-1 h-5 text-sm text-crema/80">
        {shown ? (
          <>
            <span className="font-medium">{shortDay(shown.day)}</span>: {formatARS(shown.revenue)} · {shown.orders} pedido(s)
          </>
        ) : (
          <span className="text-crema/60">Tocá una columna para ver el detalle</span>
        )}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Ventas por día" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => {
          const y = top + plotH - (t / max) * plotH;
          return (
            <g key={t}>
              <line x1={left} x2={W} y1={y} y2={y} stroke="#c9a66b" strokeOpacity="0.2" strokeWidth="1" />
              <text x={left - 6} y={y + 4} textAnchor="end" fontSize="13" fill="#f7f2e8" fillOpacity="0.7">
                {compact(t)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.revenue / max) * plotH;
          const x = left + i * slot + (slot - bar) / 2;
          const y = top + plotH - h;
          const r = 0; // esquinas rectas
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              {/* zona de toque más grande que la barra */}
              <rect x={left + i * slot} y={top} width={slot} height={plotH} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${top + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + bar - r} Q${x + bar},${y} ${x + bar},${y + r} V${top + plotH} Z`}
                  fill="#c9a66b" fillOpacity={hover === i ? 1 : 0.7}
                />
              )}
              {i % labelEvery === 0 && (
                <text x={left + i * slot + slot / 2} y={H - 6} textAnchor="middle" fontSize="13" fill="#f7f2e8" fillOpacity="0.7">
                  {shortDay(d.day)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
