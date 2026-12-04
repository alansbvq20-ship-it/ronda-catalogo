// Pruebas de zonas de reparto y fechas de entrega. Correlas con: npm test
import { describe, expect, it } from "vitest";
import {
  addDays,
  arDate,
  formatDeliveryDate,
  groupDeliveries,
  isoWeekday,
  nextDeliveryDates,
  orderDeadline,
  OTHER_ZONE_ID,
  resolveDelivery,
  shippingText,
  validateZones,
} from "./delivery";
import { prepareOrder, whatsappOrderText } from "./order-logic";
import { seedProducts, seedSettings, seedZones } from "./seed";
import type { Order } from "./types";

const settings = { ...seedSettings, whatsappNumber: "5491100000000" }; // Zona Sur: lun y jue; Capital: mié; límite 20 h
const sur = seedZones[0];
const capital = seedZones[1];
const yerba = seedProducts.find((p) => p.slug === "yerba-tradicional-1kg")!;

// Fechas de referencia (hora de Argentina = UTC-3)
const at = (iso: string) => new Date(`${iso}-03:00`).getTime();
const miercoles = at("2026-12-09T10:00:00"); // miércoles 9/12

describe("fechas en hora de Argentina", () => {
  it("día de la semana ISO y suma de días", () => {
    expect(isoWeekday("2026-12-07")).toBe(1); // lunes
    expect(isoWeekday("2026-12-13")).toBe(7); // domingo
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(formatDeliveryDate("2026-12-10")).toBe("jueves 10/12");
  });

  it("arDate usa la hora de Argentina, no la de UTC", () => {
    expect(arDate(new Date("2026-12-10T01:30:00Z"))).toBe("2026-12-09"); // en Argentina todavía es 9/12 (22:30)
    expect(arDate(new Date("2026-12-10T03:00:00Z"))).toBe("2026-12-10");
  });

  it("la hora límite es la del día anterior al reparto", () => {
    expect(orderDeadline("2026-12-10", 20).toISOString()).toBe(new Date("2026-12-09T20:00:00-03:00").toISOString());
  });
});

describe("próximas fechas de reparto", () => {
  it("devuelve los próximos días de la zona, en orden", () => {
    expect(nextDeliveryDates(sur, settings, miercoles, 3)).toEqual(["2026-12-10", "2026-12-14", "2026-12-17"]); // jue, lun, jue
    expect(nextDeliveryDates(capital, settings, miercoles, 2)).toEqual(["2026-12-16", "2026-12-23"]); // hoy ya pasó la hora límite del martes
  });

  it("respeta la hora límite: pasadas las 20 h del día anterior, ese reparto ya no se ofrece", () => {
    const antes = at("2026-12-09T19:59:00");
    const despues = at("2026-12-09T20:00:00");
    expect(nextDeliveryDates(sur, settings, antes, 1)).toEqual(["2026-12-10"]);
    expect(nextDeliveryDates(sur, settings, despues, 1)).toEqual(["2026-12-14"]);
  });

  it("no ofrece un día que cae dentro de una pausa de la tienda (feriados, vacaciones)", () => {
    const conPausa = { ...settings, pauses: [{ start: "2026-12-10T00:00:00-03:00", end: "2026-12-12T00:00:00-03:00" }] };
    expect(nextDeliveryDates(sur, conPausa, miercoles, 2)).toEqual(["2026-12-14", "2026-12-17"]);
  });

  it("con ignoreCutoff (panel) ofrece también el día más cercano", () => {
    const tarde = at("2026-12-09T23:00:00");
    expect(nextDeliveryDates(sur, settings, tarde, 1, true)).toEqual(["2026-12-10"]);
  });
});

describe("resolveDelivery: costo y fecha según la zona", () => {
  const ok = { zoneId: "zona-sur", locality: "Bernal", deliveryDate: "2026-12-10" };

  it("Zona Sur es gratis y guarda zona, localidad, fecha y horario", () => {
    const r = resolveDelivery(settings, ok, 10000, miercoles);
    if ("error" in r) throw new Error(r.error);
    expect(r.cost).toBe(0);
    expect(r.fields).toEqual({ zoneId: "zona-sur", zoneName: "Zona Sur", locality: "Bernal", deliveryDate: "2026-12-10", deliveryHours: "de 14 a 20 h" });
  });

  it("Capital Federal cobra su costo, y 'gratis desde' lo saca", () => {
    const cap = { zoneId: "capital-federal", locality: "Capital Federal", deliveryDate: "2026-12-16" };
    expect(resolveDelivery(settings, cap, 10000, miercoles)).toMatchObject({ cost: 6500 });
    const conGratis = { ...settings, deliveryZones: [sur, { ...capital, freeFrom: 50000 }] };
    expect(resolveDelivery(conGratis, cap, 49999, miercoles)).toMatchObject({ cost: 6500 });
    expect(resolveDelivery(conGratis, cap, 50000, miercoles)).toMatchObject({ cost: 0 });
  });

  it("rechaza localidad de otra zona, zona inexistente, zona apagada y fechas que no corresponden", () => {
    expect(resolveDelivery(settings, { ...ok, locality: "Palermo" }, 1000, miercoles)).toHaveProperty("error");
    expect(resolveDelivery(settings, { ...ok, zoneId: "inventada" }, 1000, miercoles)).toHaveProperty("error");
    expect(resolveDelivery(settings, { ...ok, deliveryDate: "2026-12-11" }, 1000, miercoles)).toHaveProperty("error"); // viernes: no se reparte
    expect(resolveDelivery(settings, { ...ok, deliveryDate: null }, 1000, miercoles)).toHaveProperty("error");
    const apagada = { ...settings, deliveryZones: [{ ...sur, active: false }, capital] };
    expect(resolveDelivery(apagada, ok, 1000, miercoles)).toHaveProperty("error");
    expect(resolveDelivery(settings, ok, 1000, at("2026-12-09T21:00:00"))).toHaveProperty("error"); // ya pasó la hora límite
  });

  it("Otra localidad: a coordinar (sin fecha) o con costo fijo", () => {
    const otra = { zoneId: OTHER_ZONE_ID, locality: "La Plata", deliveryDate: null };
    const coordinar = resolveDelivery(settings, otra, 1000, miercoles);
    if ("error" in coordinar) throw new Error(coordinar.error);
    expect(coordinar).toMatchObject({ cost: 0, toCoordinate: true });
    expect(coordinar.fields.deliveryDate).toBeNull();
    expect(resolveDelivery({ ...settings, otherLocalityMode: "fijo", otherLocalityCost: 9000 }, otra, 1000, miercoles)).toMatchObject({ cost: 9000, toCoordinate: false });
    expect(resolveDelivery(settings, { ...otra, locality: " " }, 1000, miercoles)).toHaveProperty("error");
  });

  it("sin zonas cargadas vale el envío fijo de siempre", () => {
    const fijo = { ...settings, deliveryZones: [], deliveryCost: 6500, freeDeliveryFrom: 60000 };
    expect(resolveDelivery(fijo, {}, 1000, miercoles)).toMatchObject({ cost: 6500, fields: {} });
    expect(resolveDelivery(fijo, {}, 60000, miercoles)).toMatchObject({ cost: 0 });
  });

  it("el admin puede elegir cualquier fecha (sin hora límite)", () => {
    expect(resolveDelivery(settings, { ...ok, deliveryDate: "2026-12-11" }, 1000, miercoles, true)).toMatchObject({ cost: 0 });
  });
});

describe("pedido con zona", () => {
  const input = {
    customerName: "Lucía",
    phone: "11 5555-1234",
    delivery: "envio" as const,
    address: "Calle 123",
    notes: "",
    paymentMethod: "transferencia" as const,
    cart: [{ productId: yerba.id, quantity: 1 }],
    zoneId: "capital-federal",
    locality: "Capital Federal",
    deliveryDate: "2026-12-16",
  };

  it("guarda la zona y el costo sale de la zona; el WhatsApp dice cuándo llega", () => {
    const r = prepareOrder(input, seedProducts, settings, miercoles);
    if ("error" in r) throw new Error(r.error);
    expect(r.draft).toMatchObject({ deliveryCost: 6500, zoneId: "capital-federal", locality: "Capital Federal", deliveryDate: "2026-12-16" });
    expect(r.draft.total).toBe(yerba.price! + 6500);
    const text = whatsappOrderText({ ...r.draft, id: "1", number: 1001, createdAt: "", updatedAt: "" } as Order, settings);
    expect(text).toContain("Zona: Capital Federal");
    expect(text).toContain("Entrega: miércoles 16/12, de 14 a 20 h");
    expect(text).toContain("Envío: $");
  });

  it("con zonas, un envío sin localidad no pasa; el retiro no necesita zona", () => {
    expect(prepareOrder({ ...input, zoneId: undefined, locality: undefined }, seedProducts, settings, miercoles)).toHaveProperty("error");
    const retiro = prepareOrder({ ...input, delivery: "retiro", zoneId: undefined, locality: undefined }, seedProducts, settings, miercoles);
    if ("error" in retiro) throw new Error(retiro.error);
    expect(retiro.draft.deliveryCost).toBe(0);
    expect(retiro.draft.zoneId).toBeUndefined();
  });

  it("texto del envío: gratis, a coordinar o con monto", () => {
    expect(shippingText({ deliveryCost: 6500, zoneId: "capital-federal" }, settings)).toContain("6.500");
    expect(shippingText({ deliveryCost: 0, zoneId: "zona-sur" }, settings)).toBe("gratis");
    expect(shippingText({ deliveryCost: 0, zoneId: OTHER_ZONE_ID }, settings)).toBe("a coordinar");
  });
});

describe("validateZones", () => {
  const base = { deliveryZones: seedZones, orderCutoffHour: 20, otherLocalityMode: "coordinar" as const, otherLocalityCost: 0 };
  it("acepta las zonas iniciales", () => expect(validateZones(base)).toBeNull());
  it("pide nombre, localidades y días; no repite localidades entre zonas", () => {
    expect(validateZones({ ...base, deliveryZones: [{ ...sur, name: " " }] })).toMatch(/nombre/);
    expect(validateZones({ ...base, deliveryZones: [{ ...sur, localities: [] }] })).toMatch(/localidad/);
    expect(validateZones({ ...base, deliveryZones: [{ ...sur, days: [] }] })).toMatch(/día/);
    expect(validateZones({ ...base, deliveryZones: [sur, { ...capital, localities: ["Bernal"] }] })).toMatch(/dos zonas/);
    expect(validateZones({ ...base, orderCutoffHour: 25 })).toMatch(/hora límite/);
  });
});

describe("repartos: grupos por fecha y zona", () => {
  const order = (n: number, extra: Partial<Order>): Order => ({
    id: String(n), number: n, createdAt: "", updatedAt: "", customerName: `Cliente ${n}`, phone: "5491155551234", delivery: "envio", address: "Calle " + n,
    notes: "", paymentMethod: "efectivo", source: "catalogo", status: "confirmado", paid: false, paidAt: null, subtotal: 1000, deliveryCost: 0, total: 1000,
    stockApplied: true, items: [], ...extra,
  });

  it("agrupa por fecha y zona, con el total a cobrar; retiro y 'a coordinar' van aparte", () => {
    const groups = groupDeliveries(
      [
        order(1, { zoneId: "zona-sur", zoneName: "Zona Sur", deliveryDate: "2026-12-10" }),
        order(2, { zoneId: "zona-sur", zoneName: "Zona Sur", deliveryDate: "2026-12-10", paid: true }),
        order(3, { zoneId: "capital-federal", zoneName: "Capital Federal", deliveryDate: "2026-12-16", total: 5000 }),
        order(4, { delivery: "retiro" }),
        order(5, { zoneId: OTHER_ZONE_ID, zoneName: "Otra localidad", deliveryDate: null }),
        order(6, {}), // envío viejo, sin zona ni fecha
        order(7, { zoneId: "zona-sur", zoneName: "Zona Sur", deliveryDate: "2026-12-10", status: "cancelado" }),
      ],
      miercoles,
    );
    expect(groups.map((g) => [g.title, g.orders.length, g.toCollect])).toEqual([
      ["Mañana · Zona Sur", 2, 1000],
      ["miércoles 16/12 · Capital Federal", 1, 5000],
      ["A coordinar", 2, 2000],
      ["Retiro en el local", 1, 1000],
    ]);
  });

  it("marca como atrasado un reparto pendiente de una fecha que ya pasó, y oculta los entregados viejos", () => {
    const groups = groupDeliveries(
      [
        order(1, { zoneId: "zona-sur", zoneName: "Zona Sur", deliveryDate: "2026-12-07" }),
        order(2, { zoneId: "zona-sur", zoneName: "Zona Sur", deliveryDate: "2026-12-07", status: "entregado" }),
      ],
      miercoles,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].late).toBe(true);
    expect(groups[0].orders.map((o) => o.number)).toEqual([1]);
  });
});
