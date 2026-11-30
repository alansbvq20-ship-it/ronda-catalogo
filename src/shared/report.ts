// Cálculo del dashboard de ventas. Función pura: recibe pedidos y devuelve números.
//
// Cuenta como VENTA todo pedido marcado como PAGADO y no cancelado,
// según la fecha en que se hizo el pedido (hora de Argentina).

import type { Category, Delivery, Order, PaymentMethod } from "./types";

const TZ = "America/Argentina/Buenos_Aires";

/** "2026-11-30" en hora de Argentina. */
export function dayKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export type SalesReport = {
  revenue: number;
  orders: number;
  units: number;
  avgTicket: number;
  byDay: { day: string; revenue: number; orders: number }[];
  byCategory: { slug: string; name: string; revenue: number; units: number }[];
  byPayment: { method: PaymentMethod; revenue: number; orders: number }[];
  byDelivery: { delivery: Delivery; orders: number }[];
  topProducts: { name: string; units: number; revenue: number }[];
};

/** Lista de días entre dos fechas "YYYY-MM-DD", inclusive. */
export function daysBetween(from: string, to: string) {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (d <= end && out.length < 400) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function salesReport(orders: Order[], from: string, to: string, categories: Category[]): SalesReport {
  const sales = orders.filter((o) => {
    const day = dayKey(new Date(o.createdAt));
    return o.paid && o.status !== "cancelado" && day >= from && day <= to;
  });

  const sum = <T>(list: T[], f: (x: T) => number) => list.reduce((n, x) => n + f(x), 0);
  const revenue = sum(sales, (o) => o.total);
  const items = sales.flatMap((o) => o.items);

  // Por día (incluye los días sin ventas, con 0)
  const perDay = new Map(daysBetween(from, to).map((d) => [d, { day: d, revenue: 0, orders: 0 }]));
  for (const o of sales) {
    const row = perDay.get(dayKey(new Date(o.createdAt)));
    if (row) {
      row.revenue += o.total;
      row.orders += 1;
    }
  }

  // Por categoría (sobre los productos, sin el envío)
  const perCategory = new Map<string, { slug: string; name: string; revenue: number; units: number }>();
  for (const i of items) {
    const row = perCategory.get(i.category) ?? {
      slug: i.category,
      name: categories.find((c) => c.slug === i.category)?.name ?? i.category,
      revenue: 0,
      units: 0,
    };
    row.revenue += i.unitPrice * i.quantity;
    row.units += i.quantity;
    perCategory.set(i.category, row);
  }

  const perPayment = new Map<PaymentMethod, { method: PaymentMethod; revenue: number; orders: number }>();
  for (const o of sales) {
    const row = perPayment.get(o.paymentMethod) ?? { method: o.paymentMethod, revenue: 0, orders: 0 };
    row.revenue += o.total;
    row.orders += 1;
    perPayment.set(o.paymentMethod, row);
  }

  const perDelivery = new Map<Delivery, { delivery: Delivery; orders: number }>();
  for (const o of sales) {
    const row = perDelivery.get(o.delivery) ?? { delivery: o.delivery, orders: 0 };
    row.orders += 1;
    perDelivery.set(o.delivery, row);
  }

  const perProduct = new Map<string, { name: string; units: number; revenue: number }>();
  for (const i of items) {
    const row = perProduct.get(i.productId) ?? { name: i.name, units: 0, revenue: 0 };
    row.units += i.quantity;
    row.revenue += i.unitPrice * i.quantity;
    perProduct.set(i.productId, row);
  }

  const byRevenue = <T extends { revenue: number }>(a: T, b: T) => b.revenue - a.revenue;

  return {
    revenue,
    orders: sales.length,
    units: sum(items, (i) => i.quantity),
    avgTicket: sales.length ? Math.round(revenue / sales.length) : 0,
    byDay: [...perDay.values()],
    byCategory: [...perCategory.values()].sort(byRevenue),
    byPayment: [...perPayment.values()].sort(byRevenue),
    byDelivery: [...perDelivery.values()].sort((a, b) => b.orders - a.orders),
    topProducts: [...perProduct.values()].sort((a, b) => b.units - a.units || b.revenue - a.revenue).slice(0, 5),
  };
}
