// Zonas de reparto y fechas de entrega: funciones puras, sin base de datos ni React.
//
// Cada zona se visita ciertos días de la semana. El cliente elige su localidad y la tienda le muestra
// la próxima fecha de reparto de su zona, respetando la hora límite de pedidos y las pausas de la tienda.
//
// firestore.rules hace la misma validación con la hora del servidor (costo según la zona, día de reparto
// válido y hora límite): si cambiás algo acá, revisá `validZoneDelivery` allá y corré npm run test:rules.
//
// Fechas: "YYYY-MM-DD" en hora de Argentina (UTC-3 todo el año). Días de la semana ISO: 1 = lunes … 7 = domingo.

import { formatARS } from "./format";
import type { DeliveryZone, Order, Settings } from "./types";

export const OTHER_ZONE_ID = "otra";
export const MAX_ZONES = 6;
/** Cuántos días para adelante se buscan fechas de reparto (y el máximo que aceptan las reglas: 45). */
const SEARCH_DAYS = 45;

export const WEEKDAY_NAMES = ["", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const WEEKDAY_SHORT = ["", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

type ZoneSettings = Pick<Settings, "deliveryZones" | "orderCutoffHour" | "otherLocalityMode" | "otherLocalityCost">;
type ScheduleSettings = ZoneSettings & Pick<Settings, "storeOpen" | "pausedUntil" | "pauses">;

const DAY_MS = 86_400_000;
const AR_OFFSET_MS = 3 * 3_600_000;

/** ¿La tienda reparte por zonas? Si no hay ninguna zona cargada, vale el envío fijo de Ajustes. */
export const zonesEnabled = (s: Pick<Settings, "deliveryZones">) => (s.deliveryZones ?? []).length > 0;

export const activeZones = (s: Pick<Settings, "deliveryZones">) => (s.deliveryZones ?? []).filter((z) => z.active);

export const findZone = (s: Pick<Settings, "deliveryZones">, zoneId: string | undefined) =>
  activeZones(s).find((z) => z.id === zoneId);

// ---------- Fechas ----------

/** Hoy en Argentina: "2026-12-04". */
export function arDate(now: Date | number = Date.now()): string {
  const ms = typeof now === "number" ? now : now.getTime();
  return new Date(ms - AR_OFFSET_MS).toISOString().slice(0, 10);
}

/** Suma días a una fecha "YYYY-MM-DD". */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Día de la semana ISO de una fecha: 1 = lunes … 7 = domingo. */
export function isoWeekday(date: string): number {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return d === 0 ? 7 : d;
}

/** El instante que se guarda para el día de entrega: el mediodía de Argentina (así cae el mismo día en UTC). */
export const deliveryInstant = (date: string) => new Date(`${date}T12:00:00-03:00`);

/** Pasa un instante guardado (mediodía de Argentina) otra vez a "YYYY-MM-DD". */
export const dateFromInstant = (instant: Date) => arDate(instant);

/** Hasta cuándo se puede pedir para un día de reparto: la hora límite del día anterior (hora de Argentina). */
export function orderDeadline(date: string, cutoffHour: number): Date {
  return new Date(Date.parse(`${date}T00:00:00-03:00`) - (24 - cutoffHour) * 3_600_000);
}

/** "jueves 11/12" */
export function formatDeliveryDate(date: string): string {
  const [, m, d] = date.split("-");
  return `${WEEKDAY_NAMES[isoWeekday(date)]} ${d}/${m}`;
}

/** "Hoy", "Mañana" o "jueves 11/12". */
export function relativeDeliveryDate(date: string, now: Date | number = Date.now()): string {
  const today = arDate(now);
  if (date === today) return "Hoy";
  if (date === addDays(today, 1)) return "Mañana";
  return formatDeliveryDate(date);
}

/** ¿El día cae dentro de una pausa de la tienda? Entonces no se reparte (vacaciones, feriados cargados como pausa). */
function blockedByPause(date: string, s: Pick<Settings, "storeOpen" | "pausedUntil" | "pauses">): boolean {
  const noon = deliveryInstant(date).getTime();
  if ((s.pauses ?? []).some((p) => Date.parse(p.start) <= noon && noon < Date.parse(p.end))) return true;
  return s.storeOpen !== true && s.pausedUntil !== null && noon < Date.parse(s.pausedUntil);
}

/**
 * Las próximas fechas de reparto de una zona (hasta `count`): días de la zona, que todavía se puedan pedir
 * (antes de la hora límite) y que no caigan en una pausa de la tienda.
 * Con `ignoreCutoff` (el panel, para mover un pedido) se permite cualquier día de la zona desde hoy.
 */
export function nextDeliveryDates(
  zone: Pick<DeliveryZone, "days">,
  s: ScheduleSettings,
  now: Date | number = Date.now(),
  count = 3,
  ignoreCutoff = false,
): string[] {
  const t = typeof now === "number" ? now : now.getTime();
  const today = arDate(t);
  const dates: string[] = [];
  for (let k = 0; k <= SEARCH_DAYS && dates.length < count; k++) {
    const date = addDays(today, k);
    if (!zone.days.includes(isoWeekday(date))) continue;
    if (!ignoreCutoff && t >= orderDeadline(date, s.orderCutoffHour).getTime()) continue;
    if (blockedByPause(date, s)) continue;
    dates.push(date);
  }
  return dates;
}

// ---------- Lo que elige el cliente y lo que cuesta ----------

export type DeliveryChoice = { zoneId: string; locality: string; deliveryDate: string | null };

export type ResolvedDelivery = {
  /** Costo del envío en pesos (0 = gratis o a coordinar: ver `toCoordinate`). */
  cost: number;
  /** true = el costo y el día se arreglan por WhatsApp ("Otra localidad" en modo "a coordinar"). */
  toCoordinate: boolean;
  /** Datos para guardar en el pedido (vacío si la tienda no usa zonas). */
  fields: Pick<Order, "zoneId" | "zoneName" | "locality" | "deliveryDate" | "deliveryHours">;
};

/**
 * Valida lo que eligió el cliente (zona, localidad y fecha) y calcula el envío.
 * Sin zonas cargadas, devuelve el envío fijo de Ajustes (como siempre).
 * `admin: true` (pedidos particulares) no exige la hora límite ni que la fecha sea un día de reparto.
 */
export function resolveDelivery(
  s: ScheduleSettings & Pick<Settings, "deliveryCost" | "freeDeliveryFrom">,
  choice: Partial<DeliveryChoice>,
  subtotal: number,
  now: Date | number = Date.now(),
  admin = false,
): ResolvedDelivery | { error: string } {
  if (!zonesEnabled(s)) {
    const free = s.freeDeliveryFrom > 0 && subtotal >= s.freeDeliveryFrom;
    return { cost: free ? 0 : s.deliveryCost, toCoordinate: false, fields: {} };
  }

  const locality = (choice.locality ?? "").trim();
  if (choice.zoneId === OTHER_ZONE_ID) {
    if (locality.length < 2) return { error: "Escribí tu localidad." };
    const fixed = s.otherLocalityMode === "fijo";
    return {
      cost: fixed ? s.otherLocalityCost : 0,
      toCoordinate: !fixed,
      fields: { zoneId: OTHER_ZONE_ID, zoneName: "Otra localidad", locality: locality.slice(0, 80), deliveryDate: null, deliveryHours: "" },
    };
  }

  const zone = findZone(s, choice.zoneId);
  if (!zone) return { error: "Elegí tu localidad para calcular el envío." };
  if (!zone.localities.includes(locality)) return { error: "Elegí tu localidad para calcular el envío." };
  const date = choice.deliveryDate ?? "";
  if (admin) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Elegí el día de entrega." };
  } else if (!nextDeliveryDates(zone, s, now, 8).includes(date)) {
    return { error: "Esa fecha de entrega ya no está disponible. Elegí otra." };
  }
  const free = zone.freeFrom > 0 && subtotal >= zone.freeFrom;
  return {
    cost: free ? 0 : zone.cost,
    toCoordinate: false,
    fields: { zoneId: zone.id, zoneName: zone.name, locality, deliveryDate: date, deliveryHours: zone.hours },
  };
}

/** El envío escrito para las pantallas y el WhatsApp: "$ 6.500", "gratis" o "a coordinar". */
export function shippingText(order: Pick<Order, "deliveryCost" | "zoneId">, s: Pick<Settings, "deliveryCost" | "otherLocalityMode">): string {
  if (order.deliveryCost > 0) return formatARS(order.deliveryCost);
  if (order.zoneId === OTHER_ZONE_ID) return s.otherLocalityMode === "fijo" ? "gratis" : "a coordinar";
  if (order.zoneId) return "gratis";
  return s.deliveryCost > 0 ? "gratis" : "a coordinar"; // pedidos de antes de las zonas
}

/** La dirección completa de un pedido, para mostrar y para Google Maps: "Calle 123, Bernal". */
export function orderAddress(order: Pick<Order, "address" | "locality">): string {
  const address = order.address.trim();
  const locality = (order.locality ?? "").trim();
  if (!address) return "";
  return locality && !address.toLowerCase().includes(locality.toLowerCase()) ? `${address}, ${locality}` : address;
}

/** "Te lo llevamos el jueves 11/12, de 14 a 20 h" */
export function deliveryPromise(order: Pick<Order, "deliveryDate" | "deliveryHours">): string | null {
  if (!order.deliveryDate) return null;
  return `${formatDeliveryDate(order.deliveryDate)}${order.deliveryHours ? `, ${order.deliveryHours}` : ""}`;
}

/** Valida las zonas antes de guardarlas en Ajustes. Devuelve un mensaje de error o null si están bien. */
export function validateZones(s: ZoneSettings): string | null {
  const zones = s.deliveryZones;
  if (zones.length > MAX_ZONES) return `Podés tener hasta ${MAX_ZONES} zonas.`;
  const names = new Set<string>();
  for (const z of zones) {
    const name = z.name.trim();
    if (name.length < 2) return "Cada zona necesita un nombre.";
    if (names.has(name.toLowerCase())) return `Hay dos zonas llamadas "${name}".`;
    names.add(name.toLowerCase());
    if (z.localities.length === 0) return `"${name}": agregá al menos una localidad.`;
    if (new Set(z.localities.map((l) => l.toLowerCase())).size !== z.localities.length) return `"${name}": hay una localidad repetida.`;
    if (z.days.length === 0) return `"${name}": elegí al menos un día de reparto.`;
    if (!Number.isInteger(z.cost) || z.cost < 0) return `"${name}": el costo de envío tiene que ser un monto en pesos (0 = gratis).`;
    if (!Number.isInteger(z.freeFrom) || z.freeFrom < 0) return `"${name}": "gratis desde" tiene que ser un monto en pesos (0 = nunca).`;
  }
  const everyLocality = zones.filter((z) => z.active).flatMap((z) => z.localities.map((l) => l.toLowerCase()));
  if (new Set(everyLocality).size !== everyLocality.length) return "Una localidad no puede estar en dos zonas a la vez.";
  if (!Number.isInteger(s.orderCutoffHour) || s.orderCutoffHour < 0 || s.orderCutoffHour > 23) return "La hora límite tiene que estar entre 0 y 23.";
  if (!Number.isInteger(s.otherLocalityCost) || s.otherLocalityCost < 0) return 'El costo de "Otra localidad" tiene que ser un monto en pesos.';
  return null;
}

// ---------- Panel: vista REPARTOS ----------

export type DeliveryGroup = {
  key: string;
  /** "Hoy · Zona Sur", "Miércoles 10/12 · Capital Federal", "Retiro", "A coordinar". */
  title: string;
  kind: "fecha" | "retiro" | "coordinar";
  date: string | null;
  zoneId: string | null;
  orders: Order[];
  /** Total que falta cobrar en el grupo (pedidos sin cobrar y no cancelados). */
  toCollect: number;
  /** Fecha anterior a hoy con pedidos sin entregar. */
  late: boolean;
};

const pendingStatus = (o: Pick<Order, "status">) => o.status === "nuevo" || o.status === "confirmado" || o.status === "preparado";

/**
 * Agrupa los pedidos para repartir: por fecha de entrega y zona; los de retiro y los "a coordinar" (envío sin fecha)
 * van en grupos aparte. Entran los pedidos pendientes y los ya entregados de hoy en adelante (para ver lo tildado).
 */
export function groupDeliveries(orders: Order[], now: Date | number = Date.now()): DeliveryGroup[] {
  const today = arDate(now);
  const relevant = orders.filter((o) => {
    if (o.status === "cancelado") return false;
    if (pendingStatus(o)) return true;
    return o.status === "entregado" && Boolean(o.deliveryDate) && o.deliveryDate! >= today;
  });

  const groups = new Map<string, DeliveryGroup>();
  const add = (key: string, make: () => Omit<DeliveryGroup, "orders" | "toCollect" | "key">, o: Order) => {
    let g = groups.get(key);
    if (!g) {
      g = { key, ...make(), orders: [], toCollect: 0 };
      groups.set(key, g);
    }
    g.orders.push(o);
    if (!o.paid) g.toCollect += o.total;
  };

  for (const o of relevant) {
    if (o.delivery === "retiro") {
      add("retiro", () => ({ title: "Retiro en el local", kind: "retiro", date: null, zoneId: null, late: false }), o);
    } else if (!o.deliveryDate) {
      add("coordinar", () => ({ title: "A coordinar", kind: "coordinar", date: null, zoneId: null, late: false }), o);
    } else {
      const zone = o.zoneName ?? "Envío";
      add(
        `${o.deliveryDate}|${o.zoneId ?? ""}`,
        () => ({
          title: `${relativeDeliveryDate(o.deliveryDate!, now)} · ${zone}`,
          kind: "fecha",
          date: o.deliveryDate!,
          zoneId: o.zoneId ?? null,
          late: o.deliveryDate! < today,
        }),
        o,
      );
    }
  }

  const rank = (g: DeliveryGroup) => (g.kind === "fecha" ? 0 : g.kind === "coordinar" ? 1 : 2);
  return [...groups.values()]
    .map((g) => ({ ...g, orders: [...g.orders].sort((a, b) => a.number - b.number) }))
    .sort((a, b) => rank(a) - rank(b) || (a.date ?? "").localeCompare(b.date ?? "") || a.title.localeCompare(b.title));
}
