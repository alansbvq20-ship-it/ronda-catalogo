import { useEffect, useMemo, useState } from "react";
import { formatARS } from "../../shared/format";
import { repo } from "../../shared/repo";
import {
  addDays,
  dayKey,
  periodRange,
  salesReport,
  type PeriodKey,
  type Pile,
  type ProductRow,
  type SalesReport,
  type SourceFilter,
  type Split,
} from "../../shared/report";
import type { Category, Order } from "../../shared/types";
import { totalStock } from "../../shared/variants";
import { Card, PageTitle, inputClass } from "../ui";

// Pestaña VENTAS. Todo el cálculo está en src/shared/report.ts (con pruebas).

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "hoy", label: "Hoy" },
  { key: "semana", label: "Esta semana" },
  { key: "mes", label: "Este mes" },
  { key: "30", label: "Últimos 30 días" },
  { key: "personalizado", label: "Personalizado" },
];

const SOURCES: { key: SourceFilter; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "catalogo", label: "Catálogo" },
  { key: "particular", label: "Particulares" },
];

type Loaded = {
  key: string;
  orders: Order[];
  products: { id: string; stock: number | null }[];
  categories: Category[];
  at: Date;
};

const hhmm = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Argentina/Buenos_Aires" });
const shortDay = (day: string) => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`;
const compact = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1).replace(".", ",")} M` : n >= 1000 ? `$${Math.round(n / 1000)} mil` : `$${n}`;
const pct = (n: number) => `${n.toFixed(1).replace(".", ",")}%`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const chip = (active: boolean) =>
  `min-h-10 border px-3.5 py-1.5 text-sm ${active ? "border-oro bg-oro font-semibold text-noche" : "border-oro/40 text-crema"}`;

export function DashboardPage() {
  const [today, setToday] = useState(() => dayKey(new Date()));
  const [periodKey, setPeriodKey] = useState<PeriodKey>("semana");
  const [custom, setCustom] = useState(() => ({ from: addDays(dayKey(new Date()), -6), to: dayKey(new Date()) }));
  const [source, setSource] = useState<SourceFilter>("todos");
  const [tick, setTick] = useState(0); // sube cada vez que tocás ACTUALIZAR
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  const range = periodRange(periodKey, today, custom);
  // Se vuelve a pedir a la base cuando cambia el comienzo del período o tocás ACTUALIZAR.
  // Cambiar el final o el origen solo recalcula en pantalla.
  const key = `${range.from}|${tick}`;

  useEffect(() => {
    let alive = true;
    Promise.all([
      repo.listOrdersForReport(new Date(`${range.from}T00:00:00-03:00`)), // Argentina es UTC-3 todo el año
      repo.listProducts({ all: true }),
      repo.listCategories(),
    ]).then(
      ([orders, products, categories]) => {
        if (!alive) return;
        setLoaded({ key, orders, products: products.map((p) => ({ id: p.id, stock: totalStock(p) })), categories, at: new Date() });
        setError(null);
      },
      (e: Error) => alive && setError(e.message),
    );
    return () => {
      alive = false;
    };
  }, [key, range.from]);

  const loading = loaded?.key !== key && !error;
  const report = useMemo(
    () => (loaded ? salesReport(loaded.orders, { from: range.from, to: range.to, source }, loaded.products, loaded.categories) : null),
    [loaded, range.from, range.to, source],
  );

  function refresh() {
    setToday(dayKey(new Date())); // por si pasó la medianoche con el panel abierto
    setTick((n) => n + 1);
  }

  return (
    <>
      <PageTitle
        action={
          <button type="button" onClick={refresh} disabled={loading} className="btn-oro px-4">
            {loading ? "Actualizando…" : "Actualizar"}
          </button>
        }
      >
        Ventas
      </PageTitle>

      <p className="-mt-2 mb-4 text-sm text-crema/70">
        {loaded ? `Datos al ${hhmm.format(loaded.at)}` : "Cargando datos…"}
        {range.from === range.to ? ` · ${shortDay(range.from)}` : ` · del ${shortDay(range.from)} al ${shortDay(range.to)}`}
      </p>

      {/* Período */}
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Período">
        {PERIODS.map((p) => (
          <button key={p.key} type="button" onClick={() => setPeriodKey(p.key)} aria-pressed={p.key === periodKey} className={chip(p.key === periodKey)}>
            {p.label}
          </button>
        ))}
      </div>
      {periodKey === "personalizado" && (
        <div className="mb-3 grid grid-cols-2 gap-3">
          <label className="grid gap-1.5">
            <span className="etiqueta text-crema/80">Desde</span>
            <input
              type="date"
              value={custom.from}
              max={today}
              onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))}
              className={inputClass}
            />
          </label>
          <label className="grid gap-1.5">
            <span className="etiqueta text-crema/80">Hasta</span>
            <input
              type="date"
              value={custom.to}
              max={today}
              onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))}
              className={inputClass}
            />
          </label>
        </div>
      )}

      {/* Origen */}
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Origen de los pedidos">
        {SOURCES.map((s) => (
          <button key={s.key} type="button" onClick={() => setSource(s.key)} aria-pressed={s.key === source} className={chip(s.key === source)}>
            {s.label}
          </button>
        ))}
      </div>

      {error && <p className="mb-4 border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}

      {report ? <Report report={report} categories={loaded?.categories ?? []} dim={loading} /> : !error && <p className="text-crema/70">Calculando…</p>}
    </>
  );
}

function Report({ report, categories, dim }: { report: SalesReport; categories: Category[]; dim: boolean }) {
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] gap-4 ${dim ? "opacity-60" : ""}`} aria-busy={dim}>
      {/* Dos tarjetas grandes */}
      <div className="grid gap-4 md:grid-cols-2">
        <BigCard
          title="Cobrado"
          split={report.collected}
          note="Pedidos cobrados, por el día en que marcaste el cobro. Incluye el envío."
        />
        <BigCard
          title="Por cobrar"
          split={report.receivable}
          note="Pedidos confirmados que todavía no cobraste, hechos en el período."
        />
      </div>

      {/* Números sueltos */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Card className="col-span-2 md:col-span-1">
          <p className="text-xs text-crema/70">Total pendiente de cualquier fecha</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-calabaza-400">{formatARS(report.pending.shown.amount)}</p>
          <p className="text-xs text-crema/70">{plural(report.pending.shown.orders, "pedido", "pedidos")} confirmados sin cobrar</p>
        </Card>
        <Stat label="Ticket promedio" value={formatARS(report.avgTicket)} />
        <Stat label="Unidades vendidas" value={String(report.units)} />
        <Stat label="Por confirmar" value={String(report.toConfirm)} />
        <Stat label="Cancelados" value={String(report.cancelled)} />
      </div>

      {report.byDay.length > 1 && (
        <Card>
          <h2 className="mb-3 font-display text-2xl font-semibold text-oro">Ventas por día</h2>
          <DayChart data={report.byDay} />
        </Card>
      )}

      <OriginTable report={report} />
      <ProductsTable rows={report.products} categories={categories} />

      <p className="text-center text-xs text-crema/60">
        Las fechas son en hora de Argentina. "Por origen" muestra siempre catálogo y particulares, sin importar el filtro.
      </p>
    </div>
  );
}

function BigCard({ title, split, note }: { title: string; split: Split; note: string }) {
  const line = (label: string, p: Pile) => (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd className="tabular-nums">
        {formatARS(p.amount)} <span className="text-crema/70">· {plural(p.orders, "pedido", "pedidos")}</span>
      </dd>
    </div>
  );
  return (
    <Card className="grid gap-2">
      <p className="etiqueta text-crema/80">{title}</p>
      <p className="font-display text-4xl font-semibold leading-none tabular-nums text-oro sm:text-5xl">{formatARS(split.shown.amount)}</p>
      <p className="text-sm">{plural(split.shown.orders, "pedido", "pedidos")}</p>
      <dl className="mt-1 grid gap-1 border-t border-oro/20 pt-2 text-sm">
        {line("Catálogo", split.catalogo)}
        {line("Particulares", split.particular)}
      </dl>
      <p className="text-xs text-crema/60">{note}</p>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <p className="text-xs text-crema/70">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </Card>
  );
}

/** Caja con scroll propio: en el celular la tabla se desliza adentro y la página no se mueve de costado. */
function ScrollBox({ children, tall = false }: { children: React.ReactNode; tall?: boolean }) {
  return (
    <div
      className={`max-w-full overflow-auto border border-oro/25 ${tall ? "max-h-[30rem]" : ""}`}
      tabIndex={0}
      role="region"
      aria-label="Tabla (deslizá para ver más columnas)"
    >
      {children}
    </div>
  );
}

const th = "whitespace-nowrap border-b border-oro/30 bg-panel px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-crema/80";
const td = "whitespace-nowrap px-3 py-2.5 tabular-nums";

function OriginTable({ report }: { report: SalesReport }) {
  const rows = [
    { label: "Catálogo", row: report.byOrigin.catalogo },
    { label: "Particulares", row: report.byOrigin.particular },
    { label: "Total", row: report.byOrigin.total, strong: true },
  ];
  return (
    <Card>
      <h2 className="mb-3 font-display text-2xl font-semibold text-oro">Por origen</h2>
      <div className="-mx-3">
        <ScrollBox>
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              <th className={`${th} px-1.5 normal-case tracking-normal text-left`} scope="col">Origen</th>
              <th className={`${th} px-1.5 normal-case tracking-normal text-right`} scope="col">Pedidos</th>
              <th className={`${th} px-1.5 normal-case tracking-normal text-right`} scope="col">Cobrado</th>
              <th className={`${th} px-1.5 normal-case tracking-normal text-right`} scope="col">Por cobrar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-oro/15">
            {rows.map(({ label, row, strong }) => (
              <tr key={label} className={strong ? "border-t border-oro/40 bg-oro/5 font-semibold" : ""}>
                <th scope="row" className="whitespace-nowrap px-1.5 py-2.5 text-left font-medium">{label}</th>
                <td className={`${td} px-1.5 text-right`}>{row.orders}</td>
                <td className={`${td} px-1.5 text-right`}>{formatARS(row.collected)}</td>
                <td className={`${td} px-1.5 text-right`}>{formatARS(row.receivable)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </ScrollBox>
      </div>
      <p className="mt-2 text-xs text-crema/60">Pedidos: los hechos en el período, sin los cancelados.</p>
    </Card>
  );
}

type SortKey = "name" | "categoryName" | "units" | "unitsCatalogo" | "unitsParticular" | "revenue" | "pctRevenue" | "pctUnits" | "orders" | "avgPrice" | "stock";

const COLUMNS: { key: SortKey; label: string; text?: boolean }[] = [
  { key: "name", label: "Producto", text: true },
  { key: "categoryName", label: "Rubro", text: true },
  { key: "units", label: "Unidades" },
  { key: "unitsCatalogo", label: "Catálogo" },
  { key: "unitsParticular", label: "Particular" },
  { key: "revenue", label: "Importe" },
  { key: "pctRevenue", label: "% importe" },
  { key: "pctUnits", label: "% unidades" },
  { key: "orders", label: "Pedidos" },
  { key: "avgPrice", label: "Precio promedio" },
  { key: "stock", label: "Stock" },
];

function ProductsTable({ rows, categories }: { rows: ProductRow[]; categories: Category[] }) {
  const [search, setSearch] = useState("");
  const [rubro, setRubro] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "revenue", dir: "desc" });

  const rubros = useMemo(() => {
    const present = new Set(rows.map((r) => r.category));
    return categories.filter((c) => present.has(c.slug));
  }, [rows, categories]);

  const visible = useMemo(() => {
    const text = search.trim().toLowerCase();
    const list = rows
      .filter((r) => !rubro || r.category === rubro)
      .filter((r) => !text || r.name.toLowerCase().includes(text));
    const sign = sort.dir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      const x = a[sort.key];
      const y = b[sort.key];
      // Sin dato (stock sin control) siempre al final, sin importar el sentido
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      const result = typeof x === "string" ? x.localeCompare(y as string, "es") : (x as number) - (y as number);
      return sign * result || a.name.localeCompare(b.name, "es");
    });
  }, [rows, search, rubro, sort]);

  const total = useMemo(() => {
    const sum = (f: (r: ProductRow) => number) => visible.reduce((n, r) => n + f(r), 0);
    const units = sum((r) => r.units);
    const revenue = sum((r) => r.revenue);
    return {
      units,
      catalogo: sum((r) => r.unitsCatalogo),
      particular: sum((r) => r.unitsParticular),
      revenue,
      pctRevenue: sum((r) => r.pctRevenue),
      pctUnits: sum((r) => r.pctUnits),
      avg: units ? Math.round(revenue / units) : 0,
    };
  }, [visible]);

  const toggle = (key: SortKey, text?: boolean) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: text ? "asc" : "desc" }));

  return (
    <Card>
      <h2 className="mb-1 font-display text-2xl font-semibold text-oro">Por producto</h2>
      <p className="mb-3 text-xs text-crema/70">
        Productos de los pedidos cobrados en el período. El importe es de productos, sin envío y antes de los descuentos por forma de pago. Tocá el título de una columna para ordenar.
      </p>

      <div className="mb-3 grid grid-cols-[1fr_auto] gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar producto…"
          aria-label="Buscar producto"
          className={inputClass}
        />
        <select value={rubro} onChange={(e) => setRubro(e.target.value)} aria-label="Filtrar por rubro" className={`${inputClass} max-w-40`}>
          <option value="">Todos los rubros</option>
          {rubros.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-crema/60">Sin ventas cobradas en este período.</p>
      ) : visible.length === 0 ? (
        <p className="py-4 text-center text-sm text-crema/60">Ningún producto coincide con la búsqueda.</p>
      ) : (
        <ScrollBox tall>
          <table className="w-full min-w-[56rem] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                {COLUMNS.map((c, index) => {
                  const active = sort.key === c.key;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                      className={`${th} sticky top-0 z-10 p-0 ${index === 0 ? "left-0 z-20 text-left" : c.text ? "text-left" : "text-right"}`}
                    >
                      <button
                        type="button"
                        onClick={() => toggle(c.key, c.text)}
                        className={`flex min-h-11 w-full items-center gap-1 px-3 py-2 uppercase tracking-[0.08em] ${c.text ? "justify-start" : "justify-end"} ${active ? "text-oro" : ""}`}
                      >
                        {c.label}
                        <span aria-hidden="true" className="w-3 text-[10px] leading-none">
                          {active ? (sort.dir === "asc" ? "▲" : "▼") : ""}
                        </span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.productId} className="hover:bg-oro/5">
                  <th scope="row" className="sticky left-0 z-[1] min-w-44 max-w-56 border-b border-oro/15 bg-panel px-3 py-2.5 text-left font-medium">
                    {r.name}
                  </th>
                  <td className={`${td} border-b border-oro/15 text-left`}>{r.categoryName}</td>
                  <td className={`${td} border-b border-oro/15 text-right`}>{r.units}</td>
                  <td className={`${td} border-b border-oro/15 text-right`}>{r.unitsCatalogo}</td>
                  <td className={`${td} border-b border-oro/15 text-right`}>{r.unitsParticular}</td>
                  <td className={`${td} border-b border-oro/15 text-right font-semibold`}>{formatARS(r.revenue)}</td>
                  <td className={`${td} border-b border-oro/15 text-right`}>{pct(r.pctRevenue)}</td>
                  <td className={`${td} border-b border-oro/15 text-right`}>{pct(r.pctUnits)}</td>
                  <td className={`${td} border-b border-oro/15 text-right`}>{r.orders}</td>
                  <td className={`${td} border-b border-oro/15 text-right`}>{formatARS(r.avgPrice)}</td>
                  <td className={`${td} border-b border-oro/15 text-right ${r.stock === 0 ? "font-semibold text-calabaza-400" : ""}`}>{r.stock ?? "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-oro/5 font-semibold">
                <th scope="row" className="sticky left-0 bg-panel px-3 py-2.5 text-left">
                  Total ({visible.length})
                </th>
                <td className={td} />
                <td className={`${td} text-right`}>{total.units}</td>
                <td className={`${td} text-right`}>{total.catalogo}</td>
                <td className={`${td} text-right`}>{total.particular}</td>
                <td className={`${td} text-right`}>{formatARS(total.revenue)}</td>
                <td className={`${td} text-right`}>{pct(total.pctRevenue)}</td>
                <td className={`${td} text-right`}>{pct(total.pctUnits)}</td>
                <td className={td} />
                <td className={`${td} text-right`}>{formatARS(total.avg)}</td>
                <td className={td} />
              </tr>
            </tfoot>
          </table>
        </ScrollBox>
      )}
    </Card>
  );
}

/** Columnas doradas por día, con el valor al tocar/pasar el mouse. */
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
      <p className="mb-1 min-h-5 text-sm text-crema/80">
        {shown ? (
          <>
            <span className="font-medium">{shortDay(shown.day)}</span>: {formatARS(shown.revenue)} · {plural(shown.orders, "pedido", "pedidos")}
          </>
        ) : (
          <span className="text-crema/60">Tocá una columna para ver el detalle</span>
        )}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Ventas cobradas por día" onMouseLeave={() => setHover(null)}>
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
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              {/* zona de toque más grande que la barra */}
              <rect x={left + i * slot} y={top} width={slot} height={plotH} fill="transparent" />
              {h > 0 && <rect x={x} y={y} width={bar} height={h} fill={hover === i ? "#e3c88f" : "#c9a66b"} />}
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
