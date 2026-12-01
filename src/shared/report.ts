// Cálculo de la pestaña VENTAS. Funciones puras: reciben pedidos y devuelven números.
// Todos los días se miran en hora de Argentina.
//
// Definiciones (las mismas que explica la pantalla):
//   - COBRADO:   pedidos marcados como cobrados y no cancelados, por el DÍA EN QUE SE MARCÓ COBRADO.
//   - POR COBRAR: pedidos confirmados (confirmado, preparado o entregado) que todavía no se cobraron,
//                 por el día en que se hizo el pedido. "Pendiente de cualquier fecha" es lo mismo sin mirar el período.
//   - POR CONFIRMAR / CANCELADOS: pedidos en estado "nuevo" / "cancelado" hechos dentro del período.
//   - POR PRODUCTO: líneas de los pedidos cobrados en el período (el importe es de productos, sin envío).

import type { Category, Order, OrderSource } from "./types";

const TZ = "America/Argentina/Buenos_Aires";

/** "2026-11-30" en hora de Argentina. */
export function dayKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** Suma (o resta) días a un día "YYYY-MM-DD". */
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lista de días entre dos fechas "YYYY-MM-DD", inclusive. */
export function daysBetween(from: string, to: string) {
  const out: string[] = [];
  for (let day = from; day <= to && out.length < 400; day = addDays(day, 1)) out.push(day);
  return out;
}

// ---------- Períodos ----------

export type PeriodKey = "hoy" | "semana" | "mes" | "30" | "personalizado";

/**
 * Desde y hasta ("YYYY-MM-DD") de cada período. La semana empieza el lunes.
 * Con "personalizado" usa las fechas que eligió la persona (si las puso al revés, las da vuelta).
 */
export function periodRange(key: PeriodKey, today: string, custom?: { from: string; to: string }): { from: string; to: string } {
  switch (key) {
    case "hoy":
      return { from: today, to: today };
    case "semana": {
      const weekday = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 = domingo
      return { from: addDays(today, -((weekday + 6) % 7)), to: today };
    }
    case "mes":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "30":
      return { from: addDays(today, -29), to: today };
    case "personalizado": {
      const from = custom?.from || today;
      const to = custom?.to || today;
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}

// ---------- Reporte ----------

export type SourceFilter = "todos" | OrderSource;

/** Monto y cantidad de pedidos. */
export type Pile = { amount: number; orders: number };
/** `shown` respeta el filtro de origen; los otros dos muestran siempre el desglose. */
export type Split = { shown: Pile; catalogo: Pile; particular: Pile };

export type OriginRow = { orders: number; collected: number; receivable: number };

export type ProductRow = {
  productId: string;
  name: string;
  category: string; // slug
  categoryName: string; // el rubro
  units: number;
  unitsCatalogo: number;
  unitsParticular: number;
  revenue: number; // importe de productos, sin envío
  pctRevenue: number; // 0 a 100
  pctUnits: number; // 0 a 100
  orders: number; // en cuántos pedidos aparece
  avgPrice: number;
  stock: number | null; // null = no se controla (o el producto ya no existe)
};

export type SalesReport = {
  from: string;
  to: string;
  source: SourceFilter;
  collected: Split;
  receivable: Split;
  /** Pendiente de cobro de cualquier fecha (ignora el período). */
  pending: Split;
  avgTicket: number;
  units: number;
  toConfirm: number;
  cancelled: number;
  byOrigin: { catalogo: OriginRow; particular: OriginRow; total: OriginRow };
  products: ProductRow[];
  byDay: { day: string; revenue: number; orders: number }[];
};

const CONFIRMED = ["confirmado", "preparado", "entregado"];

/** Los pedidos viejos no tienen `source`: son de catálogo. */
const sourceOf = (o: Pick<Order, "source">): OrderSource => (o.source === "particular" ? "particular" : "catalogo");

/** El día (Argentina) en que se cobró. Si por algún motivo falta la fecha de cobro, usamos la del pedido. */
const collectedDay = (o: Order) => dayKey(new Date(o.paidAt ?? o.createdAt));
const createdDay = (o: Order) => dayKey(new Date(o.createdAt));

const pile = (orders: Order[]): Pile => ({ amount: orders.reduce((n, o) => n + o.total, 0), orders: orders.length });

function split(orders: Order[], source: SourceFilter): Split {
  const catalogo = orders.filter((o) => sourceOf(o) === "catalogo");
  const particular = orders.filter((o) => sourceOf(o) === "particular");
  const shown = source === "todos" ? orders : source === "catalogo" ? catalogo : particular;
  return { shown: pile(shown), catalogo: pile(catalogo), particular: pile(particular) };
}

export function salesReport(
  orders: Order[],
  options: { from: string; to: string; source?: SourceFilter },
  products: { id: string; stock: number | null }[],
  categories: Category[],
): SalesReport {
  const { from, to } = options;
  const source = options.source ?? "todos";
  const inRange = (day: string) => day >= from && day <= to;
  const matches = (o: Order) => source === "todos" || sourceOf(o) === source;

  const collectedAll = orders.filter((o) => o.paid && o.status !== "cancelado" && inRange(collectedDay(o)));
  const unpaidConfirmed = orders.filter((o) => !o.paid && CONFIRMED.includes(o.status));
  const receivableAll = unpaidConfirmed.filter((o) => inRange(createdDay(o)));
  const created = orders.filter((o) => inRange(createdDay(o)));

  const collected = split(collectedAll, source);
  const collectedShown = collectedAll.filter(matches);
  const units = collectedShown.reduce((n, o) => n + o.items.reduce((m, i) => m + i.quantity, 0), 0);

  // Por origen: siempre los dos, sin importar el filtro
  const originRow = (src: OrderSource): OriginRow => ({
    orders: created.filter((o) => sourceOf(o) === src && o.status !== "cancelado").length,
    collected: pile(collectedAll.filter((o) => sourceOf(o) === src)).amount,
    receivable: pile(receivableAll.filter((o) => sourceOf(o) === src)).amount,
  });
  const catalogoRow = originRow("catalogo");
  const particularRow = originRow("particular");

  // Por día: lo cobrado, con los días sin cobros en 0
  const perDay = new Map(daysBetween(from, to).map((d) => [d, { day: d, revenue: 0, orders: 0 }]));
  for (const o of collectedShown) {
    const row = perDay.get(collectedDay(o));
    if (row) {
      row.revenue += o.total;
      row.orders += 1;
    }
  }

  // Por producto
  const stockById = new Map(products.map((p) => [p.id, p.stock]));
  const perProduct = new Map<string, ProductRow>();
  for (const o of collectedShown) {
    const src = sourceOf(o);
    const seen = new Set<string>();
    for (const i of o.items) {
      const row =
        perProduct.get(i.productId) ??
        ({
          productId: i.productId,
          name: i.name,
          category: i.category,
          categoryName: categories.find((c) => c.slug === i.category)?.name ?? i.category,
          units: 0,
          unitsCatalogo: 0,
          unitsParticular: 0,
          revenue: 0,
          pctRevenue: 0,
          pctUnits: 0,
          orders: 0,
          avgPrice: 0,
          stock: stockById.get(i.productId) ?? null,
        } satisfies ProductRow);
      row.units += i.quantity;
      if (src === "catalogo") row.unitsCatalogo += i.quantity;
      else row.unitsParticular += i.quantity;
      row.revenue += i.unitPrice === null ? 0 : i.unitPrice * i.quantity; // "a consultar" sin completar no suma
      if (!seen.has(i.productId)) {
        row.orders += 1;
        seen.add(i.productId);
      }
      perProduct.set(i.productId, row);
    }
  }
  const rows = [...perProduct.values()];
  const totalRevenue = rows.reduce((n, r) => n + r.revenue, 0);
  const totalUnits = rows.reduce((n, r) => n + r.units, 0);
  for (const r of rows) {
    r.pctRevenue = totalRevenue ? (r.revenue / totalRevenue) * 100 : 0;
    r.pctUnits = totalUnits ? (r.units / totalUnits) * 100 : 0;
    r.avgPrice = r.units ? Math.round(r.revenue / r.units) : 0;
  }
  rows.sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name, "es"));

  return {
    from,
    to,
    source,
    collected,
    receivable: split(receivableAll, source),
    pending: split(unpaidConfirmed, source),
    avgTicket: collected.shown.orders ? Math.round(collected.shown.amount / collected.shown.orders) : 0,
    units,
    toConfirm: created.filter((o) => o.status === "nuevo" && matches(o)).length,
    cancelled: created.filter((o) => o.status === "cancelado" && matches(o)).length,
    byOrigin: {
      catalogo: catalogoRow,
      particular: particularRow,
      total: {
        orders: catalogoRow.orders + particularRow.orders,
        collected: catalogoRow.collected + particularRow.collected,
        receivable: catalogoRow.receivable + particularRow.receivable,
      },
    },
    products: rows,
    byDay: [...perDay.values()],
  };
}
