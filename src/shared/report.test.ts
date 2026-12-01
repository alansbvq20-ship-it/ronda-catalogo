// Pruebas del reporte de ventas. Correlas con: npm test
import { describe, expect, it } from "vitest";
import { addDays, daysBetween, periodRange, salesReport } from "./report";
import type { Order } from "./types";

const categories = [
  { slug: "mates", name: "Mates", sort: 1 },
  { slug: "yerbas", name: "Yerbas", sort: 2 },
];
const products = [
  { id: "mate", stock: 6 },
  { id: "yerba", stock: null },
];

const MATE = { productId: "mate", name: "Mate camionero", category: "mates", unitPrice: 45000 };
const YERBA = { productId: "yerba", name: "Yerba", category: "yerbas", unitPrice: 8000 };

let n = 1000;
/** Un pedido de ejemplo: cobrado, de catálogo, hecho y cobrado el 30/11 (hora de Argentina). */
function order(extra: Partial<Order> & { total?: number } = {}): Order {
  n += 1;
  return {
    id: String(n), number: n, createdAt: "2026-11-30T15:00:00Z", updatedAt: "2026-11-30T15:00:00Z",
    customerName: "x", phone: "1155551234", delivery: "retiro", address: "", notes: "", paymentMethod: "efectivo",
    source: "catalogo", status: "entregado", paid: true, paidAt: "2026-11-30T16:00:00Z",
    subtotal: 45000, deliveryCost: 0, total: 45000, stockApplied: true,
    items: [{ ...MATE, quantity: 1 }],
    ...extra,
  };
}

const day = (d: string) => ({ from: d, to: d });
const report = (orders: Order[], from: string, to: string, source: "todos" | "catalogo" | "particular" = "todos") =>
  salesReport(orders, { from, to, source }, products, categories);

describe("períodos", () => {
  it("hoy, mes y últimos 30 días", () => {
    expect(periodRange("hoy", "2026-12-03")).toEqual(day("2026-12-03"));
    expect(periodRange("mes", "2026-12-03")).toEqual({ from: "2026-12-01", to: "2026-12-03" });
    expect(periodRange("30", "2026-12-03")).toEqual({ from: "2026-11-04", to: "2026-12-03" }); // 30 días contando hoy
  });

  it("la semana empieza el lunes", () => {
    expect(periodRange("semana", "2026-12-03")).toEqual({ from: "2026-11-30", to: "2026-12-03" }); // jueves
    expect(periodRange("semana", "2026-11-30")).toEqual(day("2026-11-30")); // lunes: solo hoy
    expect(periodRange("semana", "2026-12-06")).toEqual({ from: "2026-11-30", to: "2026-12-06" }); // domingo
  });

  it("personalizado: usa las fechas elegidas y las ordena si vienen al revés", () => {
    expect(periodRange("personalizado", "2026-12-03", { from: "2026-11-10", to: "2026-11-20" })).toEqual({ from: "2026-11-10", to: "2026-11-20" });
    expect(periodRange("personalizado", "2026-12-03", { from: "2026-11-20", to: "2026-11-10" })).toEqual({ from: "2026-11-10", to: "2026-11-20" });
    expect(periodRange("personalizado", "2026-12-03", { from: "", to: "" })).toEqual(day("2026-12-03"));
  });

  it("suma días y arma listas de días entre fechas", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(daysBetween("2026-11-29", "2026-12-01")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });
});

describe("COBRADO: por el día en que se marcó cobrado", () => {
  it("cuenta por la fecha de cobro, no por la del pedido", () => {
    const o = order({ createdAt: "2026-11-25T15:00:00Z", paidAt: "2026-11-30T16:00:00Z" });
    expect(report([o], "2026-11-30", "2026-11-30").collected.shown).toEqual({ amount: 45000, orders: 1 });
    expect(report([o], "2026-11-25", "2026-11-25").collected.shown).toEqual({ amount: 0, orders: 0 });
  });

  it("respeta el día de Argentina: 23:30 de allá es otro día en UTC", () => {
    const o = order({ paidAt: "2026-12-01T02:30:00Z" }); // 30/11 23:30 en Argentina
    expect(report([o], "2026-11-30", "2026-11-30").collected.shown.orders).toBe(1);
    expect(report([o], "2026-12-01", "2026-12-01").collected.shown.orders).toBe(0);
  });

  it("no cuenta cancelados ni los que no están cobrados", () => {
    const list = [order(), order({ status: "cancelado" }), order({ paid: false, paidAt: null, status: "confirmado" })];
    expect(report(list, "2026-11-30", "2026-11-30").collected.shown).toEqual({ amount: 45000, orders: 1 });
  });

  it("un pedido cobrado sin fecha de cobro (dato viejo) cuenta por la fecha del pedido", () => {
    const o = order({ paidAt: null });
    expect(report([o], "2026-11-30", "2026-11-30").collected.shown.orders).toBe(1);
  });

  it("incluye el envío en el monto (es lo que se cobró)", () => {
    const o = order({ delivery: "envio", deliveryCost: 6500, total: 51500, subtotal: 45000 });
    expect(report([o], "2026-11-30", "2026-11-30").collected.shown.amount).toBe(51500);
  });
});

describe("POR COBRAR y pendiente de cualquier fecha", () => {
  const sinCobrar = (extra: Partial<Order> = {}) => order({ paid: false, paidAt: null, status: "confirmado", ...extra });

  it("cuenta los confirmados, preparados y entregados sin cobrar hechos en el período", () => {
    const list = [sinCobrar(), sinCobrar({ status: "preparado" }), sinCobrar({ status: "entregado" })];
    expect(report(list, "2026-11-30", "2026-11-30").receivable.shown).toEqual({ amount: 135000, orders: 3 });
  });

  it("no cuenta los por confirmar, los cancelados ni los cobrados", () => {
    const list = [sinCobrar({ status: "nuevo" }), sinCobrar({ status: "cancelado" }), order()];
    expect(report(list, "2026-11-30", "2026-11-30").receivable.shown).toEqual({ amount: 0, orders: 0 });
  });

  it("'por cobrar' mira el período, 'pendiente' mira cualquier fecha", () => {
    const viejo = sinCobrar({ createdAt: "2026-10-01T15:00:00Z", total: 10000 });
    const r = report([viejo, sinCobrar()], "2026-11-30", "2026-11-30");
    expect(r.receivable.shown).toEqual({ amount: 45000, orders: 1 });
    expect(r.pending.shown).toEqual({ amount: 55000, orders: 2 });
  });
});

describe("origen: catálogo y particulares", () => {
  const list = [
    order({ total: 45000 }),
    order({ source: "particular", total: 20000, items: [{ ...YERBA, quantity: 2 }, { ...MATE, quantity: 1 }] }),
    order({ source: "particular", paid: false, paidAt: null, status: "confirmado", total: 8000, items: [{ ...YERBA, quantity: 1 }] }),
    order({ paid: false, paidAt: null, status: "nuevo", total: 5000 }),
    order({ status: "cancelado", paid: false, paidAt: null, total: 7000 }),
  ];

  it("sin filtro suma todo y deja el desglose", () => {
    const r = report(list, "2026-11-30", "2026-11-30");
    expect(r.collected).toEqual({
      shown: { amount: 65000, orders: 2 },
      catalogo: { amount: 45000, orders: 1 },
      particular: { amount: 20000, orders: 1 },
    });
    expect(r.receivable.shown).toEqual({ amount: 8000, orders: 1 });
    expect(r.receivable.particular).toEqual({ amount: 8000, orders: 1 });
    expect(r.receivable.catalogo).toEqual({ amount: 0, orders: 0 });
  });

  it("el filtro cambia lo que se muestra pero el desglose queda completo", () => {
    const r = report(list, "2026-11-30", "2026-11-30", "particular");
    expect(r.collected.shown).toEqual({ amount: 20000, orders: 1 });
    expect(r.collected.catalogo.amount).toBe(45000);
    expect(r.avgTicket).toBe(20000);
    expect(r.toConfirm).toBe(0); // el "por confirmar" es de catálogo
    expect(report(list, "2026-11-30", "2026-11-30", "catalogo").toConfirm).toBe(1);
  });

  it("los pedidos viejos sin origen cuentan como catálogo", () => {
    const viejo = order();
    delete (viejo as Partial<Order>).source;
    expect(report([viejo], "2026-11-30", "2026-11-30").collected.catalogo.orders).toBe(1);
  });

  it("cuenta por confirmar y cancelados del período, y el ticket promedio", () => {
    const r = report(list, "2026-11-30", "2026-11-30");
    expect(r.toConfirm).toBe(1);
    expect(r.cancelled).toBe(1);
    expect(r.avgTicket).toBe(32500); // (45.000 + 20.000) / 2
    expect(r.units).toBe(4); // 1 mate + (2 yerbas + 1 mate)
  });

  it("'Por origen' siempre muestra catálogo, particulares y total, sin importar el filtro", () => {
    for (const filter of ["todos", "catalogo", "particular"] as const) {
      const r = report(list, "2026-11-30", "2026-11-30", filter);
      expect(r.byOrigin.catalogo).toEqual({ orders: 2, collected: 45000, receivable: 0 }); // sin el cancelado
      expect(r.byOrigin.particular).toEqual({ orders: 2, collected: 20000, receivable: 8000 });
      expect(r.byOrigin.total).toEqual({ orders: 4, collected: 65000, receivable: 8000 });
    }
  });
});

describe("por producto", () => {
  const list = [
    order({ items: [{ ...MATE, quantity: 2 }], total: 90000 }),
    order({ source: "particular", items: [{ ...MATE, quantity: 1 }, { ...YERBA, quantity: 5 }], total: 85000 }),
    order({ items: [{ ...YERBA, quantity: 5 }], total: 40000 }),
    order({ paid: false, paidAt: null, status: "confirmado", items: [{ ...MATE, quantity: 9 }] }), // sin cobrar: no cuenta
  ];

  it("suma unidades por origen, importe, pedidos y precio promedio", () => {
    const rows = report(list, "2026-11-30", "2026-11-30").products;
    expect(rows.map((r) => r.productId)).toEqual(["mate", "yerba"]); // por importe: 135.000 y 80.000
    expect(rows[0]).toMatchObject({
      name: "Mate camionero", categoryName: "Mates", units: 3, unitsCatalogo: 2, unitsParticular: 1,
      revenue: 135000, orders: 2, avgPrice: 45000, stock: 6,
    });
    expect(rows[1]).toMatchObject({ units: 10, unitsCatalogo: 5, unitsParticular: 5, revenue: 80000, orders: 2, avgPrice: 8000, stock: null });
  });

  it("los porcentajes salen de los totales y suman 100", () => {
    const rows = report(list, "2026-11-30", "2026-11-30").products;
    expect(rows[0].pctRevenue).toBeCloseTo((135000 / 215000) * 100);
    expect(rows[0].pctUnits).toBeCloseTo((3 / 13) * 100);
    expect(rows.reduce((s, r) => s + r.pctRevenue, 0)).toBeCloseTo(100);
    expect(rows.reduce((s, r) => s + r.pctUnits, 0)).toBeCloseTo(100);
  });

  it("el filtro de origen cuenta solo las líneas de ese origen", () => {
    const rows = report(list, "2026-11-30", "2026-11-30", "particular").products;
    expect(rows.find((r) => r.productId === "mate")).toMatchObject({ units: 1, unitsCatalogo: 0, unitsParticular: 1, revenue: 45000 });
    expect(rows.reduce((s, r) => s + r.pctRevenue, 0)).toBeCloseTo(100);
  });

  it("un producto que ya no existe queda con stock sin dato", () => {
    const rows = salesReport([order()], { from: "2026-11-30", to: "2026-11-30" }, [], categories).products;
    expect(rows[0].stock).toBeNull();
  });

  it("sin ventas devuelve la tabla vacía y todo en cero", () => {
    const r = report([], "2026-11-30", "2026-11-30");
    expect(r.products).toEqual([]);
    expect(r.collected.shown).toEqual({ amount: 0, orders: 0 });
    expect(r.avgTicket).toBe(0);
    expect(r.units).toBe(0);
  });
});

describe("ventas por día", () => {
  it("incluye los días sin cobros en 0 y agrupa por día de cobro", () => {
    const list = [
      order({ paidAt: "2026-11-28T15:00:00Z", total: 1000 }),
      order({ paidAt: "2026-11-30T15:00:00Z", total: 2000 }),
      order({ paidAt: "2026-11-30T20:00:00Z", total: 3000 }),
      order({ paidAt: "2026-12-05T15:00:00Z", total: 9999 }), // fuera del período
    ];
    const r = report(list, "2026-11-28", "2026-11-30");
    expect(r.byDay).toEqual([
      { day: "2026-11-28", revenue: 1000, orders: 1 },
      { day: "2026-11-29", revenue: 0, orders: 0 },
      { day: "2026-11-30", revenue: 5000, orders: 2 },
    ]);
  });

  it("respeta el filtro de origen", () => {
    const list = [order({ total: 1000 }), order({ source: "particular", total: 4000 })];
    expect(report(list, "2026-11-30", "2026-11-30", "particular").byDay[0]).toMatchObject({ revenue: 4000, orders: 1 });
  });
});
