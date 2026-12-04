// Pruebas de las reglas del negocio. Correlas con: npm test
import { describe, expect, it } from "vitest";
import { launchChecklist, isSampleProduct } from "./launch-check";
import { cleanGaId, cleanPixelId, gaEvent, metaEvent } from "./analytics";
import {
  hasPriceToConfirm,
  destinationText,
  directionsUrl,
  isPendingDelivery,
  MAX_ROUTE_STOPS,
  routeUrl,
  matchesOrderSearch,
  neededByProduct,
  needsWhatsappNudge,
  formatArPhone,
  normalizeArPhone,
  parseArPhone,
  PHONE_ERROR,
  ORDER_FILTERS,
  prepareOrder,
  prepareParticularOrder,
  repriceOrder,
  stockLineDeltas,
  stockDirection,
  stockShortage,
  takesStock,
  whatsappOrderText,
  whatsappToCustomer,
  whatsappUrl,
} from "./order-logic";
import { formatPrice } from "./format";
import { seedProducts, seedSettings } from "./seed";
import type { Order, Product } from "./types";
import { adjustStock, isSoldOut, priceFrom, totalStock, unitPriceOf } from "./variants";
import { discountAmount, discountPercentFor, offerOf } from "./offers";

// Sin zonas (envío fijo de Ajustes): así funcionaba la tienda antes de las zonas de reparto.
const settings = { ...seedSettings, deliveryZones: [], deliveryCost: 6500, freeDeliveryFrom: 60000 };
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
    expect(stockDirection(true, "nuevo")).toBe(0); // "por confirmar" ya retiene el stock
  });

  it("todo pedido no cancelado retiene stock; los viejos sin descontar se descuentan al confirmar", () => {
    expect(takesStock("nuevo")).toBe(true);
    expect(takesStock("entregado")).toBe(true);
    expect(takesStock("cancelado")).toBe(false);
    expect(stockDirection(false, "nuevo")).toBe(-1); // pedido anterior a la reserva, reabierto
    expect(stockDirection(false, "confirmado")).toBe(-1);
    expect(stockDirection(true, "confirmado")).toBe(0);
  });

  it("los pedidos nuevos (catálogo y particular) salen marcados como con stock reservado", () => {
    const a = prepareOrder({ ...base, cart: [{ productId: yerba.id, quantity: 1 }] }, seedProducts, settings);
    const b = prepareParticularOrder({ ...base, cart: [{ productId: yerba.id, quantity: 1 }] }, seedProducts, settings);
    if ("error" in a || "error" in b) throw new Error("no debería fallar");
    expect(a.draft.stockApplied).toBe(true);
    expect(b.draft.stockApplied).toBe(true);
  });

  it("neededByProduct suma líneas repetidas y stockShortage da mensajes claros", () => {
    expect(neededByProduct([{ productId: "a", quantity: 2 }, { productId: "b", quantity: 1 }, { productId: "a", quantity: 3 }]).get("a")).toBe(5);
    expect(stockShortage("Mate", null, 99)).toBeNull(); // no se controla stock
    expect(stockShortage("Mate", 5, 5)).toBeNull();
    expect(stockShortage("Mate", 2, 3)).toMatch(/Solo quedan 2 de "Mate"/);
    expect(stockShortage("Mate", 0, 1)).toMatch(/sin stock/);
  });

  it("al editar cantidades se ajusta solo la diferencia", () => {
    const items = [{ productId: "a", quantity: 2 }, { productId: "b", quantity: 1 }, { productId: "c", quantity: 4 }];
    expect(stockLineDeltas(items, [5, 1, 3])).toEqual([
      { productId: "a", lines: [{ variantId: "", delta: 3 }] },
      { productId: "c", lines: [{ variantId: "", delta: -1 }] },
    ]);
    expect(stockLineDeltas(items, [2, 1, 4])).toEqual([]);
  });

  it("al editar cantidades de un pedido con variantes, el ajuste es por variante", () => {
    const items = [
      { productId: "a", variantId: "negro", quantity: 2 },
      { productId: "a", variantId: "marron", quantity: 1 },
    ];
    expect(stockLineDeltas(items, [3, 1])).toEqual([{ productId: "a", lines: [{ variantId: "negro", delta: 1 }] }]);
  });

  it("repriceOrder cambia cantidades y recalcula el total; rechaza cantidades inválidas", () => {
    const r = repriceOrder(aOrder(), [15800, 3250], 6500, [2, 4]);
    if ("error" in r) throw new Error(r.error);
    expect(r.items.map((i) => i.quantity)).toEqual([2, 4]);
    expect(r.subtotal).toBe(15800 * 2 + 3250 * 4);
    expect(repriceOrder(aOrder(), [1, 1], 0, [0, 1])).toHaveProperty("error");
    expect(repriceOrder(aOrder(), [1, 1], 0, [1.5, 1])).toHaveProperty("error");
    expect(repriceOrder(aOrder(), [1, 1], 0, [1])).toHaveProperty("error");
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

// ---------- Pedidos del panel: particulares, filtros, avisos y precios ----------

const hours = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();

function aOrder(extra: Partial<Order> = {}): Order {
  return {
    id: "1001", number: 1001, createdAt: hours(1), updatedAt: hours(1), customerName: "Lucía Fernández",
    phone: "11 5555-1234", delivery: "envio", address: "Calle 123, Quilmes", notes: "", paymentMethod: "efectivo",
    source: "catalogo", status: "nuevo", paid: false, paidAt: null, subtotal: 22300, deliveryCost: 6500, total: 28800,
    stockApplied: false,
    items: [
      { productId: "a", name: "Mate camionero", category: "mates", unitPrice: 15800, quantity: 1 },
      { productId: "b", name: "Yerba", category: "yerbas", unitPrice: 3250, quantity: 2 },
    ],
    ...extra,
  };
}

describe("prepareParticularOrder", () => {
  const input = { ...base, cart: [{ productId: yerba.id, quantity: 2 }] };

  it("marca el origen como particular y no depende de que la tienda esté abierta", () => {
    const r = prepareParticularOrder(input, seedProducts, { ...settings, storeOpen: false });
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.source).toBe("particular");
    expect(r.draft.status).toBe("nuevo");
    expect(r.draft.total).toBe(22300); // 2 × $7.900 + $6.500 de envío
  });

  it("el pedido de catálogo sigue marcándose como catálogo", () => {
    const r = prepareOrder({ ...base, cart: [{ productId: yerba.id, quantity: 1 }] }, seedProducts, settings);
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.source).toBe("catalogo");
  });

  it("acepta precio y envío acordados", () => {
    const r = prepareParticularOrder(
      { ...base, cart: [{ productId: yerba.id, quantity: 2, unitPrice: 7000 }], deliveryCost: 3000 },
      seedProducts,
      settings,
    );
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.subtotal).toBe(14000);
    expect(r.draft.deliveryCost).toBe(3000);
    expect(r.draft.total).toBe(17000);
  });

  it("retiro: sin envío ni dirección", () => {
    const r = prepareParticularOrder({ ...input, delivery: "retiro", deliveryCost: 9999 }, seedProducts, settings);
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.deliveryCost).toBe(0);
    expect(r.draft.address).toBe("");
  });

  it("valida cliente, productos, stock y precios", () => {
    expect(prepareParticularOrder({ ...input, customerName: " " }, seedProducts, settings)).toHaveProperty("error");
    expect(prepareParticularOrder({ ...input, phone: "123" }, seedProducts, settings)).toHaveProperty("error");
    expect(prepareParticularOrder({ ...input, address: "" }, seedProducts, settings)).toHaveProperty("error");
    expect(prepareParticularOrder({ ...input, cart: [] }, seedProducts, settings)).toHaveProperty("error");
    expect(prepareParticularOrder({ ...input, cart: [{ productId: mate.id, quantity: 11 }] }, seedProducts, settings)).toHaveProperty("error");
    expect(prepareParticularOrder({ ...input, cart: [{ productId: "no-existe", quantity: 1 }] }, seedProducts, settings)).toHaveProperty("error");
    expect(prepareParticularOrder({ ...input, cart: [{ productId: yerba.id, quantity: 1, unitPrice: -5 }] }, seedProducts, settings)).toHaveProperty("error");
    expect(prepareParticularOrder({ ...input, cart: [{ productId: yerba.id, quantity: 1, unitPrice: 10.5 }] }, seedProducts, settings)).toHaveProperty("error");
  });
});

describe("repriceOrder", () => {
  it("corrige precios y envío y recalcula el total", () => {
    const r = repriceOrder(aOrder(), [15000, 3000], 5000);
    if ("error" in r) throw new Error(r.error);
    expect(r.items.map((i) => i.unitPrice)).toEqual([15000, 3000]);
    expect(r.subtotal).toBe(21000); // 15.000 + 2 × 3.000
    expect(r.deliveryCost).toBe(5000);
    expect(r.total).toBe(26000);
  });

  it("no toca las cantidades (así el stock no cambia)", () => {
    const r = repriceOrder(aOrder(), [1, 1], 0);
    if ("error" in r) throw new Error(r.error);
    expect(r.items.map((i) => i.quantity)).toEqual([1, 2]);
  });

  it("un retiro nunca lleva envío", () => {
    const r = repriceOrder(aOrder({ delivery: "retiro" }), [15800, 3250], 6500);
    if ("error" in r) throw new Error(r.error);
    expect(r.deliveryCost).toBe(0);
    expect(r.total).toBe(r.subtotal);
  });

  it("rechaza precios inválidos o incompletos", () => {
    expect(repriceOrder(aOrder(), [1], 0)).toHaveProperty("error");
    expect(repriceOrder(aOrder(), [-1, 5], 0)).toHaveProperty("error");
    expect(repriceOrder(aOrder(), [10.5, 5], 0)).toHaveProperty("error");
    expect(repriceOrder(aOrder(), [10, 5], -1)).toHaveProperty("error");
  });
});

describe("aviso de WhatsApp", () => {
  it("avisa solo si es de catálogo, sigue por confirmar y pasaron más de 2 horas", () => {
    expect(needsWhatsappNudge(aOrder({ createdAt: hours(3) }))).toBe(true);
    expect(needsWhatsappNudge(aOrder({ createdAt: hours(1.9) }))).toBe(false);
    expect(needsWhatsappNudge(aOrder({ createdAt: hours(3), status: "confirmado" }))).toBe(false);
    expect(needsWhatsappNudge(aOrder({ createdAt: hours(3), status: "cancelado" }))).toBe(false);
    expect(needsWhatsappNudge(aOrder({ createdAt: hours(30), source: "particular" }))).toBe(false);
  });
});

describe("filtros y buscador de pedidos", () => {
  it("'Confirmados' incluye los preparados; 'Por confirmar' es el estado nuevo", () => {
    const match = (key: string, status: Order["status"]) => ORDER_FILTERS.find((f) => f.key === key)!.match({ status });
    expect(match("por-confirmar", "nuevo")).toBe(true);
    expect(match("por-confirmar", "confirmado")).toBe(false);
    expect(match("confirmados", "confirmado")).toBe(true);
    expect(match("confirmados", "preparado")).toBe(true);
    expect(match("entregados", "entregado")).toBe(true);
    expect(match("cancelados", "cancelado")).toBe(true);
    expect(match("cancelados", "nuevo")).toBe(false);
  });

  it("busca por número, nombre o celular", () => {
    const o = aOrder();
    expect(matchesOrderSearch(o, "")).toBe(true);
    expect(matchesOrderSearch(o, "1001")).toBe(true);
    expect(matchesOrderSearch(o, "#1001")).toBe(true);
    expect(matchesOrderSearch(o, "lucía")).toBe(true);
    expect(matchesOrderSearch(o, "fernandez")).toBe(false);
    expect(matchesOrderSearch(o, "5555-12")).toBe(true); // celular escrito con guion
    expect(matchesOrderSearch(o, "11 5555")).toBe(true);
    expect(matchesOrderSearch(o, "9999")).toBe(false);
    expect(matchesOrderSearch(o, "ma")).toBe(false);
  });
});

describe("links del pedido", () => {
  it("Cómo llegar abre Google Maps con la dirección codificada", () => {
    expect(directionsUrl(" Calle 123, Quilmes ", "Quilmes, Buenos Aires")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=Calle%20123%2C%20Quilmes%2C%20Argentina&travelmode=driving",
    );
  });

  it("el destino es dirección + localidad + Argentina, sin repetir lo que ya está", () => {
    expect(destinationText("Mitre 500", "Quilmes, Buenos Aires")).toBe("Mitre 500, Quilmes, Buenos Aires, Argentina");
    expect(destinationText("Mitre 500, Quilmes", "Quilmes, Buenos Aires")).toBe("Mitre 500, Quilmes, Argentina");
    expect(destinationText("Mitre 500 QUILMES", "Quilmes, Buenos Aires")).toBe("Mitre 500 QUILMES, Argentina");
    expect(destinationText("Mitre 500, Bernal, Argentina", "Quilmes, Buenos Aires")).toBe("Mitre 500, Bernal, Argentina, Quilmes, Buenos Aires");
    expect(destinationText("  Mitre   500 ", "")).toBe("Mitre 500, Argentina");
    expect(destinationText("Av. Belgrano 100, Córdoba", "Cordoba, Córdoba")).toBe("Av. Belgrano 100, Córdoba, Argentina"); // sin tildes
  });

  it("el link usa navegación en auto (dir), no búsqueda", () => {
    const url = directionsUrl("Mitre 500", "Quilmes, Buenos Aires");
    expect(url).toContain("/maps/dir/?api=1&destination=");
    expect(url).toContain("&travelmode=driving");
    expect(url).not.toContain("search");
    expect(url).not.toContain("origin"); // sin origen: sale de la ubicación actual
  });

  it("la ruta del día: la última es el destino y las otras son waypoints separados con |", () => {
    const r = routeUrl(["Mitre 500", "Belgrano 10, Bernal", "Sarmiento 3"], "Quilmes, Buenos Aires")!;
    expect(r.stops).toBe(3);
    expect(r.skipped).toBe(0);
    expect(r.url).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=Sarmiento%203%2C%20Quilmes%2C%20Buenos%20Aires%2C%20Argentina" +
        "&waypoints=Mitre%20500%2C%20Quilmes%2C%20Buenos%20Aires%2C%20Argentina%7CBelgrano%2010%2C%20Bernal%2C%20Quilmes%2C%20Buenos%20Aires%2C%20Argentina&travelmode=driving",
    );
  });

  it("una sola entrega no lleva waypoints; sin entregas no hay ruta", () => {
    expect(routeUrl(["Mitre 500"], "Quilmes")!.url).not.toContain("waypoints");
    expect(routeUrl([], "Quilmes")).toBeNull();
    expect(routeUrl(["  ", ""], "Quilmes")).toBeNull();
  });

  it("con más de 10 paradas arma la ruta con las primeras 10 y cuenta las que quedaron afuera", () => {
    const addresses = Array.from({ length: 13 }, (_, i) => `Calle ${i + 1}`);
    const r = routeUrl(addresses, "Quilmes")!;
    expect(MAX_ROUTE_STOPS).toBe(10);
    expect(r.stops).toBe(10);
    expect(r.skipped).toBe(3);
    expect(r.url).toContain("destination=Calle%2010%2C");
    expect(r.url).not.toContain("Calle%2011");
    expect(r.url.split("%7C")).toHaveLength(9); // 9 paradas intermedias
  });

  it("entregas pendientes: solo envío, confirmado o preparado, con dirección", () => {
    const o = (extra: Partial<Order>) => aOrder({ delivery: "envio", status: "confirmado", ...extra });
    expect(isPendingDelivery(o({}))).toBe(true);
    expect(isPendingDelivery(o({ status: "preparado" }))).toBe(true);
    expect(isPendingDelivery(o({ status: "nuevo" }))).toBe(false);
    expect(isPendingDelivery(o({ status: "entregado" }))).toBe(false);
    expect(isPendingDelivery(o({ status: "cancelado" }))).toBe(false);
    expect(isPendingDelivery(o({ delivery: "retiro" }))).toBe(false);
    expect(isPendingDelivery(o({ address: "  " }))).toBe(false);
  });

  it("el mensaje para escribirle al cliente cambia según el estado", () => {
    expect(whatsappToCustomer(aOrder(), "Ronda")).toContain("¿Lo confirmamos?");
    expect(whatsappToCustomer(aOrder(), "Ronda")).toContain("2 × Yerba");
    expect(whatsappToCustomer(aOrder({ status: "confirmado" }), "Ronda")).toContain("Confirmamos tu pedido #1001");
    expect(whatsappToCustomer(aOrder({ status: "confirmado", delivery: "retiro" }), "Ronda")).toContain("retirar");
    expect(whatsappToCustomer(aOrder({ status: "entregado" }), "Ronda")).toContain("entregado");
    expect(whatsappToCustomer(aOrder({ status: "cancelado" }), "Ronda")).toContain("cancelado");
  });
});

// ---------- Precio a consultar ----------

describe("precio a consultar", () => {
  const combo = { ...yerba, id: "combo", slug: "combo", name: "Combo vino", price: null as number | null };
  const catalog = [...seedProducts, combo];

  it("en un pedido de catálogo la línea queda con unitPrice null y no suma al total", () => {
    const r = prepareOrder(
      { ...base, delivery: "retiro", cart: [{ productId: yerba.id, quantity: 2 }, { productId: combo.id, quantity: 1 }] },
      catalog,
      settings,
    );
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.items[1].unitPrice).toBeNull();
    expect(r.draft.subtotal).toBe(2 * yerba.price!);
    expect(r.draft.total).toBe(2 * yerba.price!);
    expect(hasPriceToConfirm(r.draft.items)).toBe(true);
  });

  it("el WhatsApp dice \"a consultar\" y marca el total como parcial", () => {
    const r = prepareOrder(
      { ...base, delivery: "retiro", cart: [{ productId: yerba.id, quantity: 1 }, { productId: combo.id, quantity: 1 }] },
      catalog,
      settings,
    );
    if ("error" in r) throw new Error(r.error);
    const text = whatsappOrderText({ ...aOrder(), ...r.draft, id: "1", number: 1001, createdAt: "", updatedAt: "" }, settings);
    expect(text).toContain("Combo vino — a consultar");
    expect(text).toContain("Subtotal parcial");
    expect(text).toContain("Total parcial");
  });

  it("un pedido con todos los precios no dice parcial", () => {
    const text = whatsappOrderText(aOrder(), settings);
    expect(text).not.toContain("parcial");
    expect(text).toContain("*Total: ");
    expect(hasPriceToConfirm(aOrder().items)).toBe(false);
  });

  it("el pedido particular acepta null como precio a consultar y respeta el precio del catálogo si no se indica", () => {
    const input = { ...base, delivery: "retiro" as const };
    const r = prepareParticularOrder({ ...input, cart: [{ productId: combo.id, quantity: 1, unitPrice: null }, { productId: yerba.id, quantity: 1 }] }, catalog, settings);
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.items.map((i) => i.unitPrice)).toEqual([null, yerba.price!]);
    expect(r.draft.total).toBe(yerba.price!);
    const r2 = prepareParticularOrder({ ...input, cart: [{ productId: combo.id, quantity: 1 }] }, catalog, settings);
    if ("error" in r2) throw new Error(r2.error);
    expect(r2.draft.items[0].unitPrice).toBeNull(); // sin unitPrice usa el del catálogo (que es null)
  });

  it("EDITAR PRECIOS completa el precio, y recalcula el total", () => {
    const pending = aOrder({
      delivery: "retiro", deliveryCost: 0, subtotal: 15800, total: 15800,
      items: [
        { productId: "a", name: "Mate camionero", category: "mates", unitPrice: 15800, quantity: 1 },
        { productId: "c", name: "Combo", category: "mates", unitPrice: null, quantity: 2 },
      ],
    });
    const r = repriceOrder(pending, [15800, 9000], 0);
    if ("error" in r) throw new Error(r.error);
    expect(r.subtotal).toBe(15800 + 18000);
    expect(r.total).toBe(33800);
    expect(hasPriceToConfirm(r.items)).toBe(false);
    // dejar la línea a consultar también es válido (sigue parcial)
    const still = repriceOrder(pending, [15800, null], 0);
    if ("error" in still) throw new Error(still.error);
    expect(still.total).toBe(15800);
    expect(hasPriceToConfirm(still.items)).toBe(true);
  });

  it("formatPrice muestra Consultar cuando no hay precio", () => {
    expect(formatPrice(null)).toBe("Consultar");
    expect(formatPrice(null, "a consultar")).toBe("a consultar");
    expect(formatPrice(1500)).toMatch(/1.500/);
  });
});

// ---------- Celular argentino ----------

describe("celular argentino", () => {
  const validos: [string, string][] = [
    ["011 15 2345-6789", "1123456789"],
    ["11 2345 6789", "1123456789"],
    ["+54 9 11 2345 6789", "1123456789"],
    ["+5491123456789", "1123456789"],
    ["54 11 2345-6789", "1123456789"],
    ["549 11 15 2345 6789", "1123456789"],
    ["2214567890", "2214567890"],
    ["0221 15 456-7890", "2214567890"],
    ["(0221) 15-456-7890", "2214567890"],
    ["1123456789", "1123456789"],
    ["  11-2345-6789  ", "1123456789"],
    ["0351 15 123 4567", "3511234567"],
  ];

  it.each(validos)("entiende %s", (escrito, national) => {
    const p = parseArPhone(escrito);
    expect(p?.national).toBe(national);
    expect(p?.e164).toBe("549" + national);
    expect(normalizeArPhone(escrito)).toBe("549" + national);
  });

  it.each([
    ["muy corto", "11 2345 67"],
    ["muy corto (área sola)", "221"],
    ["muy largo", "11 2345 6789 0"],
    ["muy largo con 15 de más", "011 15 15 2345 6789"],
    ["vacío", ""],
    ["solo letras", "hola"],
    ["empieza con 15 (sin código de área)", "15 2345 6789"],
    ["código de área inexistente", "4123456789"],
  ])("rechaza un número %s", (_nombre, escrito) => {
    expect(parseArPhone(escrito)).toBeNull();
    expect(formatArPhone(escrito)).toBeNull();
  });

  it("lo muestra lindo", () => {
    expect(formatArPhone("011 15 2345-6789")).toBe("+54 9 11 2345-6789");
    expect(formatArPhone("2214567890")).toBe("+54 9 221 456-7890");
    expect(formatArPhone("+54 9 11 2345 6789", false)).toBe("11 2345-6789");
  });

  it("el pedido guarda el número ya normalizado (549 + 10 dígitos)", () => {
    for (const phone of ["011 15 2345-6789", "11 2345 6789", "+54 9 11 2345 6789"]) {
      const a = prepareOrder({ ...base, phone, cart: [{ productId: yerba.id, quantity: 1 }] }, seedProducts, settings);
      const b = prepareParticularOrder({ ...base, phone, cart: [{ productId: yerba.id, quantity: 1 }] }, seedProducts, settings);
      if ("error" in a || "error" in b) throw new Error("no debería fallar con " + phone);
      expect(a.draft.phone).toBe("5491123456789");
      expect(b.draft.phone).toBe("5491123456789");
    }
  });

  it("no deja enviar el pedido con un número inválido", () => {
    for (const phone of ["11 2345 67", "11 2345 6789 0", ""]) {
      const a = prepareOrder({ ...base, phone, cart: [{ productId: yerba.id, quantity: 1 }] }, seedProducts, settings);
      const b = prepareParticularOrder({ ...base, phone, cart: [{ productId: yerba.id, quantity: 1 }] }, seedProducts, settings);
      expect(a).toEqual({ error: PHONE_ERROR });
      expect(b).toEqual({ error: PHONE_ERROR });
    }
    expect(PHONE_ERROR).toBe("Revisá el número: tienen que ser 10 dígitos entre código de área y número (sin 0 ni 15).");
  });

  it("los teléfonos viejos guardados con otro formato siguen sirviendo para escribirles", () => {
    expect(normalizeArPhone("11 5555-1234")).toBe("5491155551234");
    expect(normalizeArPhone("5491155551234")).toBe("5491155551234");
  });
});

// ---------- Variantes ----------

const remera: Product = {
  ...mate,
  id: "remera",
  slug: "remera",
  name: "Mate de cuero",
  price: 10000,
  stock: null,
  variantLabel: "Color",
  variants: [
    { id: "negro", name: "Negro", price: null, stock: 3, photo: null },
    { id: "marron", name: "Marrón", price: 12000, stock: 0, photo: 1 },
  ],
};
const catalogo = [...seedProducts, remera];

describe("variantes", () => {
  it("el precio es el de la variante si lo tiene, y si no el del producto", () => {
    expect(unitPriceOf(remera, "negro")).toBe(10000);
    expect(unitPriceOf(remera, "marron")).toBe(12000);
    expect(unitPriceOf(mate, "")).toBe(mate.price);
    expect(priceFrom(remera)).toEqual({ price: 10000, varies: true });
  });

  it("el stock total suma las variantes; agotado solo si todas están en 0", () => {
    expect(totalStock(remera)).toBe(3);
    expect(isSoldOut(remera)).toBe(false);
    expect(isSoldOut({ stock: null, variants: [{ ...remera.variants[1] }] })).toBe(true);
    expect(totalStock({ stock: null, variants: [{ ...remera.variants[0], stock: null }, remera.variants[1]] })).toBeNull();
  });

  it("el pedido guarda la variante, usa su precio y el WhatsApp la nombra", () => {
    const r = prepareOrder({ ...base, cart: [{ productId: "remera", variantId: "negro", quantity: 2 }] }, catalogo, settings);
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.items[0]).toMatchObject({ variantId: "negro", variant: "Negro", unitPrice: 10000, quantity: 2 });
    const order = { ...r.draft, id: "1", number: 1001, createdAt: "", updatedAt: "" };
    expect(whatsappOrderText(order, settings)).toContain("2 × Mate de cuero (Negro)");
  });

  it("exige elegir variante y respeta el stock de CADA variante", () => {
    expect(prepareOrder({ ...base, cart: [{ productId: "remera", quantity: 1 }] }, catalogo, settings)).toHaveProperty("error");
    expect(prepareOrder({ ...base, cart: [{ productId: "remera", variantId: "inexistente", quantity: 1 }] }, catalogo, settings)).toHaveProperty("error");
    expect(prepareOrder({ ...base, cart: [{ productId: "remera", variantId: "negro", quantity: 4 }] }, catalogo, settings)).toHaveProperty("error");
    const sin = prepareOrder({ ...base, cart: [{ productId: "remera", variantId: "marron", quantity: 1 }] }, catalogo, settings);
    expect(sin).toHaveProperty("error");
    expect("error" in sin && sin.error).toContain("Mate de cuero (Marrón)");
  });

  it("un producto sin variantes no acepta una variante inventada", () => {
    expect(prepareOrder({ ...base, cart: [{ productId: yerba.id, variantId: "x", quantity: 1 }] }, seedProducts, settings)).toHaveProperty("error");
  });

  it("adjustStock reserva y devuelve por variante, sin tocar las demás", () => {
    const r = adjustStock(remera, [{ variantId: "negro", delta: 2 }]);
    if ("error" in r) throw new Error(r.error);
    expect(r.variants.map((v) => v.stock)).toEqual([1, 0]);
    expect(adjustStock(remera, [{ variantId: "negro", delta: 4 }])).toHaveProperty("error");
    const back = adjustStock(remera, [{ variantId: "marron", delta: -2 }]);
    if ("error" in back) throw new Error(back.error);
    expect(back.variants.map((v) => v.stock)).toEqual([3, 2]);
    expect(remera.variants[0].stock).toBe(3); // no modifica el producto original
  });

  it("adjustStock en un producto sin variantes usa el stock del producto", () => {
    const r = adjustStock(mate, [{ variantId: "", delta: 3 }]);
    if ("error" in r) throw new Error(r.error);
    expect(r.stock).toBe((mate.stock ?? 0) - 3);
    expect(adjustStock({ ...mate, stock: null }, [{ variantId: "", delta: 99 }])).toMatchObject({ changed: false });
  });
});

// ---------- Ofertas y descuentos ----------

describe("ofertas", () => {
  it("con precio anterior más alto hay oferta, con su porcentaje redondeado", () => {
    expect(offerOf({ oldPrice: 40000 }, 30000)).toEqual({ oldPrice: 40000, percent: 25 });
    expect(offerOf({ oldPrice: 30000 }, 20000)).toEqual({ oldPrice: 30000, percent: 33 });
    expect(offerOf({ oldPrice: 10001 }, 10000)).toEqual({ oldPrice: 10001, percent: 1 }); // nunca "0%"
  });
  it("sin precio anterior, igual o más bajo que el precio, o precio a consultar: no hay oferta", () => {
    expect(offerOf({ oldPrice: null }, 30000)).toBeNull();
    expect(offerOf({ oldPrice: 30000 }, 30000)).toBeNull();
    expect(offerOf({ oldPrice: 20000 }, 30000)).toBeNull();
    expect(offerOf({ oldPrice: 40000 }, null)).toBeNull();
  });
});

describe("descuento por forma de pago", () => {
  const conDescuento = { ...settings, cashDiscount: 10, transferDiscount: 5 };
  const pedido = (paymentMethod: "efectivo" | "transferencia" | "mercadopago", cfg = conDescuento) => {
    const r = prepareOrder({ ...base, delivery: "retiro", paymentMethod, cart: [{ productId: mate.id, quantity: 1 }] }, seedProducts, cfg);
    if ("error" in r) throw new Error(r.error);
    return r.draft;
  };

  it("el descuento depende de cómo paga y se redondea para abajo", () => {
    expect(discountPercentFor(conDescuento, "efectivo")).toBe(10);
    expect(discountPercentFor(conDescuento, "transferencia")).toBe(5);
    expect(discountPercentFor(conDescuento, "mercadopago")).toBe(0);
    expect(discountAmount(45000, 10)).toBe(4500);
    expect(discountAmount(7900, 5)).toBe(395);
    expect(discountAmount(999, 10)).toBe(99); // 99,9 -> 99
  });

  it("el pedido guarda el descuento y el total cierra: subtotal - descuento + envío", () => {
    const efectivo = pedido("efectivo");
    expect(efectivo).toMatchObject({ subtotal: 45000, discount: 4500, discountPercent: 10, deliveryCost: 0, total: 40500 });
    const transf = pedido("transferencia");
    expect(transf).toMatchObject({ discount: 2250, total: 42750 });
    expect(pedido("mercadopago")).toMatchObject({ discount: 0, total: 45000 });
  });

  it("el descuento no toca el envío", () => {
    const r = prepareOrder({ ...base, paymentMethod: "efectivo", cart: [{ productId: yerba.id, quantity: 1 }] }, seedProducts, conDescuento);
    if ("error" in r) throw new Error(r.error);
    expect(r.draft.total).toBe(7900 - 790 + 6500);
  });

  it("el WhatsApp muestra el descuento", () => {
    const d = pedido("efectivo");
    const text = whatsappOrderText({ ...d, id: "1", number: 1001, createdAt: "", updatedAt: "" } as Order, conDescuento);
    expect(text).toContain("Descuento por pago en efectivo (10%): -$");
  });

  it("al editar precios, el descuento se recalcula con el mismo porcentaje", () => {
    const d = pedido("efectivo");
    const r = repriceOrder({ items: d.items, delivery: d.delivery, discountPercent: d.discountPercent }, [50000], 0);
    if ("error" in r) throw new Error(r.error);
    expect(r).toMatchObject({ subtotal: 50000, discount: 5000, total: 45000 });
  });

  it("sin descuento configurado (o pedidos viejos) todo queda como antes", () => {
    expect(pedido("efectivo", settings)).toMatchObject({ discount: 0, total: 45000 });
    const viejo = repriceOrder({ items: [{ productId: "a", name: "A", category: "c", unitPrice: 1000, quantity: 1 }], delivery: "retiro" }, [2000], 0);
    if ("error" in viejo) throw new Error(viejo.error);
    expect(viejo).toMatchObject({ discount: 0, total: 2000 });
  });
});

describe("medición (Meta Pixel y Google Analytics)", () => {
  it("valida los IDs y deja vacío lo que no sirve", () => {
    expect(cleanPixelId(" 123456789012345 ")).toBe("123456789012345");
    expect(cleanPixelId("abc")).toBe("");
    expect(cleanPixelId("<script>")).toBe("");
    expect(cleanPixelId("")).toBe("");
    expect(cleanGaId("g-abc123def4")).toBe("G-ABC123DEF4");
    expect(cleanGaId("UA-12345-1")).toBe("");
    expect(cleanGaId(undefined)).toBe("");
  });

  it("pedido enviado lleva el total en pesos", () => {
    expect(metaEvent({ type: "order_sent", number: 1005, total: 25000 })).toEqual({
      name: "Purchase",
      data: { value: 25000, currency: "ARS", order_id: "1005" },
    });
    expect(gaEvent({ type: "order_sent", number: 1005, total: 25000 }).data).toMatchObject({ transaction_id: "1005", value: 25000, currency: "ARS" });
  });

  it("agregar al pedido multiplica por la cantidad, y sin precio no manda importe", () => {
    expect(metaEvent({ type: "add_to_cart", id: "a", name: "Mate", price: 1000, quantity: 3 }).data).toMatchObject({ value: 3000, currency: "ARS" });
    expect(metaEvent({ type: "add_to_cart", id: "a", name: "Mate", price: null, quantity: 1 }).data).not.toHaveProperty("value");
    expect(metaEvent({ type: "view_product", id: "a", name: "Mate", price: 1000, category: "mates" }).name).toBe("ViewContent");
    expect(gaEvent({ type: "view_product", id: "a", name: "Mate", price: 1000, category: "mates" }).name).toBe("view_item");
  });
});

describe("antes de abrir (limpieza)", () => {
  const ok = { ...seedSettings, whatsappNumber: "5491155551234", announcement: "Envíos los jueves", pickupInfo: "Retiro en mi casa", instagram: "ronda", deliveryZones: seedSettings.deliveryZones };
  const estado = (items: ReturnType<typeof launchChecklist>) => Object.fromEntries(items.map((i) => [i.id, i.ok]));

  it("con los datos de relleno, marca todo lo pendiente", () => {
    const e = estado(launchChecklist({ settings: { ...seedSettings, deliveryZones: [] }, products: seedProducts, orderCount: 3 }));
    expect(e).toEqual({ whatsapp: false, textos: false, instagram: false, zonas: false, productos: false, pedidos: false });
  });

  it("con todo cargado y sin ejemplos, no queda nada pendiente", () => {
    const e = estado(launchChecklist({ settings: ok, products: [{ slug: "mi-mate" }], orderCount: 0 }));
    expect(Object.values(e).every(Boolean)).toBe(true);
  });

  it("reconoce los productos de ejemplo por su link y no toca los propios", () => {
    expect(isSampleProduct({ slug: "mate-camionero" })).toBe(true);
    expect(isSampleProduct({ slug: "mi-mate-propio" })).toBe(false);
  });
});
