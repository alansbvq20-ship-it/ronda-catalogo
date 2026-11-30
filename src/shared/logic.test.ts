// Pruebas de las reglas del negocio. Correlas con: npm test
import { describe, expect, it } from "vitest";
import { normalizeArPhone, prepareOrder, stockDirection, whatsappOrderText, whatsappUrl } from "./order-logic";
import { salesReport } from "./report";
import { seedCategories, seedProducts, seedSettings } from "./seed";
import type { Order } from "./types";

const settings = { ...seedSettings, deliveryCost: 6500, freeDeliveryFrom: 60000 };
const mate = seedProducts.find((p) => p.slug === "mate-camionero")!; // $45.000, stock 10
const yerba = seedProducts.find((p) => p.slug === "yerba-tradicional-1kg")!; // $7.900
const sinStock = seedProducts.find((p) => p.stock === 0)!;

const base = {
  customerName: "Lucía",
  phone: "11 5555-1234",
  delivery: "envio" as const,
  address: "Calle 123, Quilmes",
  notes: "",
  paymentMethod: "transferencia" as const,
};

describe("prepareOrder", () => {
  it("usa el precio de la base, no el del carrito, y suma el envío", () => {
    const r = prepareOrder({ ...base, cart: [{ productId: yerba.id, quantity: 2 }] }, seedProducts, settings);
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.subtotal).toBe(15800);
    expect(r.draft.deliveryCost).toBe(6500);
    expect(r.draft.total).toBe(22300);
    expect(r.draft.status).toBe("nuevo");
  });

  it("envío gratis desde el monto configurado", () => {
    const r = prepareOrder({ ...base, cart: [{ productId: mate.id, quantity: 2 }] }, seedProducts, settings);
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.deliveryCost).toBe(0);
  });

  it("retiro no cobra envío ni guarda dirección", () => {
    const r = prepareOrder({ ...base, delivery: "retiro", cart: [{ productId: yerba.id, quantity: 1 }] }, seedProducts, settings);
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.deliveryCost).toBe(0);
    expect(r.draft.address).toBe("");
  });

  it("rechaza sin stock, cantidad mayor al stock y tienda cerrada", () => {
    expect(prepareOrder({ ...base, cart: [{ productId: sinStock.id, quantity: 1 }] }, seedProducts, settings)).toHaveProperty("error");
    expect(prepareOrder({ ...base, cart: [{ productId: mate.id, quantity: 11 }] }, seedProducts, settings)).toHaveProperty("error");
    expect(
      prepareOrder({ ...base, cart: [{ productId: mate.id, quantity: 1 }] }, seedProducts, { ...settings, storeOpen: false }),
    ).toHaveProperty("error");
  });

  it("pide dirección cuando es envío", () => {
    expect(prepareOrder({ ...base, address: "", cart: [{ productId: mate.id, quantity: 1 }] }, seedProducts, settings)).toHaveProperty("error");
  });
});

describe("stock", () => {
  it("descuenta al confirmar y devuelve al cancelar, una sola vez", () => {
    expect(stockDirection(false, "confirmado")).toBe(-1);
    expect(stockDirection(true, "preparado")).toBe(0);
    expect(stockDirection(true, "cancelado")).toBe(1);
    expect(stockDirection(false, "cancelado")).toBe(0);
    expect(stockDirection(true, "nuevo")).toBe(1);
  });
});

describe("WhatsApp", () => {
  it("normaliza teléfonos argentinos", () => {
    expect(normalizeArPhone("11 5555-1234")).toBe("5491155551234");
    expect(normalizeArPhone("011 15 5555-1234")).toBe("5491155551234");
    expect(normalizeArPhone("+54 9 11 5555 1234")).toBe("5491155551234");
  });

  it("arma el mensaje del pedido con el número y el total", () => {
    const r = prepareOrder({ ...base, cart: [{ productId: yerba.id, quantity: 2 }] }, seedProducts, settings);
    if ("error" in r) throw new Error(r.error);
    const order: Order = { ...r.draft, id: "1001", number: 1001, createdAt: "", updatedAt: "" };
    const text = whatsappOrderText(order, settings);
    expect(text).toContain("Pedido #1001");
    expect(text).toContain("2 × Yerba tradicional 1 kg");
    expect(text).toMatch(/Total: \$\s?22\.300/);
    expect(whatsappUrl("+54 9 11 0000-0000", text)).toMatch(/^https:\/\/wa\.me\/5491100000000\?text=/);
  });
});

describe("salesReport", () => {
  const order = (n: number, createdAt: string, extra: Partial<Order>): Order => ({
    id: String(n), number: n, createdAt, updatedAt: createdAt, customerName: "x", phone: "1", delivery: "envio",
    address: "", notes: "", paymentMethod: "efectivo", status: "entregado", paid: true, paidAt: createdAt,
    subtotal: 0, deliveryCost: 0, total: 0, stockApplied: true, items: [], ...extra,
  });
  const orders = [
    order(1, "2026-11-28T15:00:00Z", { total: 52900, subtotal: 52900, paymentMethod: "transferencia",
      items: [{ productId: "a", name: "Mate", category: "mates", unitPrice: 45000, quantity: 1 }, { productId: "b", name: "Yerba", category: "yerbas", unitPrice: 7900, quantity: 1 }] }),
    order(2, "2026-11-30T02:30:00Z", { total: 15800, subtotal: 15800, // 29/11 23:30 en Argentina
      items: [{ productId: "b", name: "Yerba", category: "yerbas", unitPrice: 7900, quantity: 2 }] }),
    order(3, "2026-11-29T15:00:00Z", { total: 99999, paid: false }), // no pagado: no cuenta
    order(4, "2026-11-29T15:00:00Z", { total: 99999, status: "cancelado" }), // cancelado: no cuenta
  ];

  it("cuenta solo pagados no cancelados, agrupa por día (hora argentina), categoría y pago", () => {
    const r = salesReport(orders, "2026-11-28", "2026-11-30", seedCategories);
    expect(r.revenue).toBe(68700);
    expect(r.orders).toBe(2);
    expect(r.units).toBe(4);
    expect(r.avgTicket).toBe(34350);
    expect(r.byDay.map((d) => d.revenue)).toEqual([52900, 15800, 0]);
    expect(r.byCategory[0]).toMatchObject({ slug: "mates", name: "Mates", revenue: 45000 });
    expect(r.byCategory[1]).toMatchObject({ slug: "yerbas", revenue: 23700, units: 3 });
    expect(r.byPayment.map((p) => p.method)).toEqual(["transferencia", "efectivo"]);
    expect(r.topProducts[0]).toMatchObject({ name: "Yerba", units: 3 });
  });
});
