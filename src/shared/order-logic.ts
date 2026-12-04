// Reglas del negocio, sin base de datos ni React: funciones puras.
// Las usan la tienda y el panel, y se prueban fácil (npm test).

import { formatARS } from "./format";
import {
  PAYMENT_LABEL,
  type Delivery,
  type Order,
  type OrderItem,
  type OrderStatus,
  type Product,
  type Settings,
} from "./types";
import type { NewOrderInput, OrderDraft } from "./repo/types";
import { storeStatus } from "./store-hours";
import { deliveryPromise, resolveDelivery, shippingText, zonesEnabled } from "./delivery";
import { discountAmount, discountLabel, discountPercentFor } from "./offers";
import { adjustStock, findVariant, hasVariants, itemLabel, stockLinesByProduct, unitPriceOf, type StockLine } from "./variants";

export { stockShortage } from "./variants";

export function deliveryCost(settings: Settings, delivery: Delivery, subtotal: number) {
  if (delivery === "retiro") return 0;
  if (settings.freeDeliveryFrom > 0 && subtotal >= settings.freeDeliveryFrom) return 0;
  return settings.deliveryCost;
}

export const MAX_QTY = 20;
/** Máximo de productos distintos en un pedido de catálogo (lo exigen las reglas de Firestore: no tienen bucles). */
export const MAX_LINES = 20;

/** Lo que se escribe en el pedido y en WhatsApp cuando un producto no tiene precio todavía. */
export const PRICE_ON_REQUEST = "a consultar";

/** Importe de una línea. Con precio "a consultar" no suma nada (0) hasta que se complete. */
export const lineTotal = (item: Pick<OrderItem, "unitPrice" | "quantity">) => (item.unitPrice ?? 0) * item.quantity;

/** Suma de las líneas que sí tienen precio. */
export const sumLines = (items: Pick<OrderItem, "unitPrice" | "quantity">[]) => items.reduce((n, i) => n + lineTotal(i), 0);

/** ¿Alguna línea está "a consultar"? Entonces el total es parcial. */
export const hasPriceToConfirm = (items: Pick<OrderItem, "unitPrice">[]) => items.some((i) => i.unitPrice === null);

/**
 * Arma las líneas del pedido con los productos REALES (precio y stock de la base).
 * Devuelve un error legible si algo no cierra.
 */
export function buildOrderItems(
  cart: { productId: string; variantId?: string; quantity: number }[],
  products: Product[],
): { items: OrderItem[] } | { error: string } {
  if (cart.length === 0) return { error: "Tu carrito está vacío." };
  if (cart.length > MAX_LINES) return { error: `El pedido puede tener hasta ${MAX_LINES} productos distintos.` };

  const items: OrderItem[] = [];
  for (const line of cart) {
    const product = products.find((p) => p.id === line.productId);
    const quantity = Math.floor(Number(line.quantity));
    if (!product || !product.active) {
      return { error: "Un producto del carrito ya no está disponible. Revisá el carrito." };
    }
    if (!(quantity > 0) || quantity > MAX_QTY) return { error: "Hay una cantidad inválida en el carrito." };
    const variantId = line.variantId ?? "";
    const variant = findVariant(product, variantId);
    if (hasVariants(product) && !variant) {
      return { error: `Elegí una opción de "${product.name}" (o una que siga disponible). Revisá el carrito.` };
    }
    if (!hasVariants(product) && variantId) return { error: "Un producto del carrito cambió. Revisá el carrito." };
    items.push({
      productId: product.id,
      name: product.name,
      category: product.category,
      unitPrice: unitPriceOf(product, variantId),
      quantity,
      ...(variant ? { variantId: variant.id, variant: variant.name } : {}),
    });
  }

  // Stock: se comprueba por producto con todas sus líneas juntas (las variantes tienen cada una su stock).
  for (const [productId, lines] of stockLinesByProduct(items)) {
    const product = products.find((p) => p.id === productId)!;
    const result = adjustStock(product, lines);
    if ("error" in result) return result;
  }
  return { items };
}

/** El texto que el cliente te manda por WhatsApp. */
export function whatsappOrderText(order: Order, settings: Settings) {
  const partial = hasPriceToConfirm(order.items);
  const lines = [
    `¡Hola ${settings.storeName}! Quiero hacer este pedido:`,
    ``,
    `*Pedido #${order.number}*`,
    ...order.items.map((i) => `• ${i.quantity} × ${itemLabel(i)} — ${i.unitPrice === null ? PRICE_ON_REQUEST : formatARS(lineTotal(i))}`),
    ``,
    `${partial ? "Subtotal parcial" : "Subtotal"}: ${formatARS(order.subtotal)}`,
    order.discount ? `${discountLabel(order.paymentMethod, order.discountPercent ?? 0)}: -${formatARS(order.discount)}` : null,
    order.delivery === "envio" ? `Envío: ${shippingText(order, settings)}` : `Retiro en el local`,
    `*${partial ? "Total parcial" : "Total"}: ${formatARS(order.total)}*`,
    partial ? `(Los productos "a consultar" se suman cuando te confirmemos el precio.)` : null,
    ``,
    `Nombre: ${order.customerName}`,
    order.delivery === "envio" ? `Dirección: ${order.address}${order.locality ? `, ${order.locality}` : ""}` : null,
    order.delivery === "envio" && order.zoneName ? `Zona: ${order.zoneName}` : null,
    order.delivery === "envio" && deliveryPromise(order) ? `Entrega: ${deliveryPromise(order)}` : null,
    order.delivery === "envio" && order.zoneId && !order.deliveryDate ? `Entrega: a coordinar con vos` : null,
    `Pago: ${PAYMENT_LABEL[order.paymentMethod]}`,
    order.notes ? `Notas: ${order.notes}` : null,
  ];
  return lines.filter((l) => l !== null).join("\n");
}

/** Link de WhatsApp (wa.me) con el texto ya escrito. */
export function whatsappUrl(number: string, text: string) {
  const digits = number.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export const PHONE_ERROR = "Revisá el número: tienen que ser 10 dígitos entre código de área y número (sin 0 ni 15).";

/**
 * Entiende un celular argentino escrito "como sea" y lo deja en 10 dígitos (código de área + número):
 * saca espacios, guiones y paréntesis; el 0 de adelante; el +54 / 54 / 549; y el 15 que va después del código de área.
 * Devuelve null si no son 10 dígitos o el código de área no existe.
 *   "011 15 2345-6789" -> { national: "1123456789", e164: "5491123456789" }
 */
export function parseArPhone(input: string): { national: string; e164: string } | null {
  let digits = input.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.startsWith("54")) digits = digits.slice(2).replace(/^9/, "").replace(/^0+/, ""); // +54, 54 o 549
  if (digits.length === 12) {
    // con el 15 después del código de área (de 2, 3 o 4 dígitos): 11 15 ..., 221 15 ..., 2966 15 ...
    const area = [2, 3, 4].find((n) => digits.slice(n, n + 2) === "15");
    if (area === undefined) return null;
    digits = digits.slice(0, area) + digits.slice(area + 2);
  }
  if (!/^\d{10}$/.test(digits)) return null;
  // Códigos de área argentinos: 11 (Buenos Aires) o 2xx / 3xx. No empiezan con 0, 15, 4... ni 9.
  if (!/^(11|[23])/.test(digits)) return null;
  return { national: digits, e164: `549${digits}` };
}

/**
 * Número lindo para mostrar: "+54 9 11 2345-6789". Con withPrefix: false queda "11 2345-6789" (para el campo).
 * Devuelve null si el número no es válido.
 */
export function formatArPhone(input: string, withPrefix = true) {
  const parsed = parseArPhone(input);
  if (!parsed) return null;
  const areaLength = parsed.national.startsWith("11") ? 2 : 3; // 11 tiene 2 dígitos; el resto, 3 (a veces 4: solo cambia el espaciado)
  const area = parsed.national.slice(0, areaLength);
  const rest = parsed.national.slice(areaLength);
  const number = `${rest.slice(0, -4)}-${rest.slice(-4)}`;
  return `${withPrefix ? "+54 9 " : ""}${area} ${number}`;
}

/**
 * Pasa un teléfono argentino escrito "como sea" al formato de WhatsApp.
 * "11 5555-1234" -> "5491155551234". "+54 9 11 ..." queda igual.
 */
export function normalizeArPhone(phone: string) {
  const parsed = parseArPhone(phone);
  if (parsed) return parsed.e164;
  // Teléfonos viejos o raros que no cierran en 10 dígitos: se arreglan "lo mejor posible" como antes.
  let digits = phone.replace(/\D/g, "").replace(/^0/, "");
  if (digits.startsWith("54")) return digits;
  digits = digits.replace(/^(\d{2,4})15/, "$1"); // saca el "15" de los celulares viejos
  return `549${digits}`;
}

/**
 * Estados en los que el pedido "retiene" el stock. El stock se reserva cuando el cliente ENVÍA el pedido
 * (no cuando lo confirmás): todo pedido retiene stock salvo el cancelado, que lo devuelve.
 */
export function takesStock(status: OrderStatus) {
  return status !== "cancelado";
}

/** Cantidad total pedida de cada producto (si un producto aparece en dos líneas, se suman). */
export function neededByProduct(items: Pick<OrderItem, "productId" | "quantity">[]) {
  const needs = new Map<string, number>();
  for (const i of items) needs.set(i.productId, (needs.get(i.productId) ?? 0) + i.quantity);
  return needs;
}

/**
 * Qué cambia en el stock al editar las cantidades de un pedido que ya retiene stock, producto por producto
 * (y variante por variante): delta positivo = hay que descontar más; negativo = se devuelve.
 * Solo devuelve los productos que cambian.
 */
export function stockLineDeltas(
  items: Pick<OrderItem, "productId" | "variantId" | "quantity">[],
  newQuantities: number[],
): { productId: string; lines: StockLine[] }[] {
  const lines = new Map<string, Map<string, number>>(); // productId -> variantId -> delta
  items.forEach((i, n) => {
    const perVariant = lines.get(i.productId) ?? new Map<string, number>();
    const key = i.variantId ?? "";
    perVariant.set(key, (perVariant.get(key) ?? 0) + (newQuantities[n] - i.quantity));
    lines.set(i.productId, perVariant);
  });
  const result: { productId: string; lines: StockLine[] }[] = [];
  for (const [productId, perVariant] of lines) {
    const changed = [...perVariant].filter(([, delta]) => delta !== 0).map(([variantId, delta]) => ({ variantId, delta }));
    if (changed.length) result.push({ productId, lines: changed });
  }
  return result;
}

/**
 * Cuánto cambia el stock al pasar un pedido a otro estado:
 * -1 = descontar, +1 = devolver, 0 = no tocar.
 */
export function stockDirection(stockApplied: boolean, next: OrderStatus): -1 | 0 | 1 {
  if (takesStock(next) && !stockApplied) return -1;
  if (!takesStock(next) && stockApplied) return 1;
  return 0;
}

/**
 * Prepara un pedido nuevo a partir de lo que mandó el cliente:
 * valida los datos, usa los precios REALES de los productos y calcula el envío.
 */
export function prepareOrder(
  input: NewOrderInput,
  products: Product[],
  settings: Settings,
  now: Date | number = Date.now(),
): { draft: OrderDraft } | { error: string } {
  if (!storeStatus(settings, now).open) return { error: settings.closedMessage || "La tienda no está tomando pedidos en este momento." };

  const customerName = input.customerName.trim();
  const parsedPhone = parseArPhone(input.phone);
  const address = input.delivery === "envio" ? input.address.trim() : "";
  if (customerName.length < 2) return { error: "Escribí tu nombre." };
  if (!parsedPhone) return { error: PHONE_ERROR };
  if (input.delivery === "envio" && address.length < 5) return { error: "Escribí la dirección de envío." };

  const result = buildOrderItems(input.cart, products);
  if ("error" in result) return result;

  const subtotal = sumLines(result.items);
  // Con zonas: el costo y la fecha salen de la zona y la localidad que eligió el cliente.
  let shipping = 0;
  let zoneFields = {};
  if (input.delivery === "envio") {
    const delivery = resolveDelivery(
      settings,
      { zoneId: input.zoneId, locality: input.locality, deliveryDate: input.deliveryDate ?? null },
      subtotal,
      now,
    );
    if ("error" in delivery) return delivery;
    shipping = delivery.cost;
    zoneFields = delivery.fields;
  }

  // Descuento por forma de pago (efectivo / transferencia), sobre los productos y sin tocar el envío
  const discountPercent = discountPercentFor(settings, input.paymentMethod);
  const discount = discountAmount(subtotal, discountPercent);

  return {
    draft: {
      customerName: customerName.slice(0, 80),
      phone: parsedPhone.e164, // ya normalizado (549 + 10 dígitos): "Escribirle" siempre funciona
      delivery: input.delivery,
      address: address.slice(0, 200),
      notes: input.notes.trim().slice(0, 500),
      paymentMethod: input.paymentMethod,
      ...zoneFields,
      source: "catalogo",
      status: "nuevo",
      paid: false,
      paidAt: null,
      subtotal,
      discount,
      discountPercent,
      deliveryCost: shipping,
      total: subtotal - discount + shipping,
      stockApplied: true, // el repo descuenta el stock en la misma transacción que crea el pedido
      items: result.items,
    },
  };
}

// ---------------------------------------------------------------------
// Panel: pedidos particulares, filtros, avisos y corrección de precios
// ---------------------------------------------------------------------

const isPrice = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100_000_000;

export type ParticularOrderInput = Omit<NewOrderInput, "cart"> & {
  /** Con unitPrice se usa ese precio (descuento, precio acordado; null = a consultar); sin él, el del catálogo. */
  cart: { productId: string; variantId?: string; quantity: number; unitPrice?: number | null }[];
  /** Con deliveryCost se usa ese envío; sin él, el que sale de Ajustes. */
  deliveryCost?: number;
};

/**
 * Arma un pedido que carga el dueño a mano (Instagram, en persona…).
 * A diferencia del de catálogo: no depende de que la tienda esté abierta, puede usar
 * productos ocultos y precios o envío acordados. El stock sí se respeta.
 */
export function prepareParticularOrder(
  input: ParticularOrderInput,
  products: Product[],
  settings: Settings,
): { draft: OrderDraft } | { error: string } {
  const customerName = input.customerName.trim();
  const parsedPhone = parseArPhone(input.phone);
  const address = input.delivery === "envio" ? input.address.trim() : "";
  if (customerName.length < 2) return { error: "Escribí el nombre del cliente." };
  if (!parsedPhone) return { error: PHONE_ERROR };
  if (input.delivery === "envio" && address.length < 5) return { error: "Escribí la dirección de envío." };
  if (input.cart.length === 0) return { error: "Agregá al menos un producto." };
  if (input.cart.length > 50) return { error: "El pedido tiene demasiados productos." };

  const items: OrderItem[] = [];
  for (const line of input.cart) {
    const product = products.find((p) => p.id === line.productId);
    const quantity = Math.floor(Number(line.quantity));
    if (!product) return { error: "Un producto ya no existe. Sacalo del pedido." };
    if (!(quantity > 0) || quantity > 99) return { error: `Cantidad inválida en "${product.name}".` };
    const variantId = line.variantId ?? "";
    const variant = findVariant(product, variantId);
    if (hasVariants(product) && !variant) return { error: `Elegí una opción de "${product.name}".` };
    const unitPrice = line.unitPrice === undefined ? unitPriceOf(product, variantId) : line.unitPrice;
    if (unitPrice !== null && !isPrice(unitPrice)) return { error: `Precio inválido en "${product.name}".` };
    items.push({
      productId: product.id,
      name: product.name,
      category: product.category,
      unitPrice,
      quantity,
      ...(variant ? { variantId: variant.id, variant: variant.name } : {}),
    });
  }
  for (const [productId, lines] of stockLinesByProduct(items)) {
    const result = adjustStock(products.find((p) => p.id === productId)!, lines);
    if ("error" in result) return result;
  }

  const subtotal = sumLines(items);
  // Si el dueño eligió zona y localidad, el pedido entra en el reparto de esa zona (y el envío sale de ahí, salvo que lo cambie a mano).
  let zoneFields = {};
  let zoneCost: number | null = null;
  if (input.delivery === "envio" && zonesEnabled(settings) && input.zoneId) {
    const delivery = resolveDelivery(
      settings,
      { zoneId: input.zoneId, locality: input.locality, deliveryDate: input.deliveryDate ?? null },
      subtotal,
      Date.now(),
      true,
    );
    if ("error" in delivery) return delivery;
    zoneFields = delivery.fields;
    zoneCost = delivery.cost;
  }
  const shipping = input.delivery === "retiro" ? 0 : (input.deliveryCost ?? zoneCost ?? deliveryCost(settings, input.delivery, subtotal));
  if (!isPrice(shipping)) return { error: "El envío tiene que ser un monto en pesos." };
  if (!isPrice(subtotal + shipping)) return { error: "El total es demasiado alto." };

  return {
    draft: {
      customerName: customerName.slice(0, 80),
      phone: parsedPhone.e164, // ya normalizado (549 + 10 dígitos): "Escribirle" siempre funciona
      delivery: input.delivery,
      address: address.slice(0, 200),
      notes: input.notes.trim().slice(0, 500),
      paymentMethod: input.paymentMethod,
      ...zoneFields,
      source: "particular",
      status: "nuevo",
      paid: false,
      paidAt: null,
      subtotal,
      deliveryCost: shipping,
      total: subtotal + shipping,
      stockApplied: true, // también reserva stock al crearse
      items,
    },
  };
}

/**
 * Corrige el precio de cada línea (y, si se pasan, las cantidades) y el envío, y recalcula subtotal y total.
 * Un precio null deja la línea "a consultar" (el total queda parcial).
 * El ajuste del stock por cambio de cantidades lo hace el repo con stockDeltas().
 */
export function repriceOrder(
  order: Pick<Order, "items" | "delivery" | "discountPercent">,
  unitPrices: (number | null)[],
  shipping: number,
  quantities?: number[],
): { items: OrderItem[]; subtotal: number; discount: number; deliveryCost: number; total: number } | { error: string } {
  if (unitPrices.length !== order.items.length) return { error: "Falta el precio de algún producto." };
  if (!unitPrices.every((p) => p === null || isPrice(p))) return { error: "Los precios tienen que ser montos en pesos, sin centavos." };
  const shippingFinal = order.delivery === "envio" ? shipping : 0;
  if (!isPrice(shippingFinal)) return { error: "El envío tiene que ser un monto en pesos, sin centavos." };
  if (quantities) {
    if (quantities.length !== order.items.length) return { error: "Falta la cantidad de algún producto." };
    if (!quantities.every((q) => Number.isInteger(q) && q >= 1 && q <= 99)) return { error: "Las cantidades tienen que ser números enteros entre 1 y 99." };
  }
  const items = order.items.map((item, n) => ({ ...item, unitPrice: unitPrices[n], quantity: quantities ? quantities[n] : item.quantity }));
  const subtotal = sumLines(items);
  // El descuento por forma de pago se vuelve a calcular con el mismo % sobre los nuevos precios.
  const discount = discountAmount(subtotal, order.discountPercent ?? 0);
  if (!isPrice(subtotal + shippingFinal)) return { error: "El total es demasiado alto." };
  return { items, subtotal, discount, deliveryCost: shippingFinal, total: subtotal - discount + shippingFinal };
}

export const NUDGE_AFTER_HOURS = 2;
export const WHATSAPP_NUDGE_TEXT =
  "¿Sin mensaje de WhatsApp? Pasaron más de 2 horas y el pedido sigue sin confirmar. Puede que el cliente no haya enviado el mensaje.";

/** Un pedido de catálogo que lleva más de 2 horas "por confirmar": quizá el cliente nunca mandó el WhatsApp. */
export function needsWhatsappNudge(order: Pick<Order, "source" | "status" | "createdAt">, now = Date.now()) {
  return (
    order.source === "catalogo" &&
    order.status === "nuevo" &&
    now - new Date(order.createdAt).getTime() > NUDGE_AFTER_HOURS * 3_600_000
  );
}

// ---------- Cómo llegar y ruta del día (Google Maps) ----------

/** Google Maps permite hasta 9 paradas intermedias + el destino final: 10 paradas por recorrido. */
export const MAX_ROUTE_STOPS = 10;

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Lo que se le pasa a Google Maps para que encuentre bien la dirección:
 * dirección + localidad + "Argentina".
 * Los pedidos guardan la dirección en un solo campo ("Calle 123, Quilmes"). Si ya trae la localidad
 * (o la de Ajustes aparece en el texto) no se repite; si no, se agrega la "Localidad por defecto" de Ajustes.
 */
export function destinationText(address: string, defaultLocality = "") {
  const parts = [address.trim().replace(/\s+/g, " ")];
  const locality = defaultLocality.trim();
  const mainLocality = normalize(locality.split(",")[0]); // "Quilmes, Buenos Aires" -> "quilmes"
  if (locality && !(mainLocality && normalize(parts[0]).includes(mainLocality))) parts.push(locality);
  if (!/argentina/i.test(parts.join(" "))) parts.push("Argentina");
  return parts.join(", ");
}

/** "Cómo llegar": navegación en auto hasta la dirección, saliendo de la ubicación actual. */
export function directionsUrl(address: string, defaultLocality = "") {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destinationText(address, defaultLocality))}&travelmode=driving`;
}

/**
 * Un solo recorrido con varias entregas, en el orden dado: la última es el destino y las demás, paradas
 * intermedias (waypoints). Máximo 10 paradas; si hay más, usa las primeras 10 y avisa cuántas quedaron afuera.
 */
export function routeUrl(addresses: string[], defaultLocality = ""): { url: string; stops: number; skipped: number } | null {
  const all = addresses.map((a) => a.trim()).filter(Boolean);
  if (all.length === 0) return null;
  const used = all.slice(0, MAX_ROUTE_STOPS).map((a) => destinationText(a, defaultLocality));
  const destination = used[used.length - 1];
  const waypoints = used.slice(0, -1);
  const url =
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}` +
    (waypoints.length ? `&waypoints=${waypoints.map(encodeURIComponent).join("%7C")}` : "") +
    `&travelmode=driving`;
  return { url, stops: used.length, skipped: all.length - used.length };
}

/** Entregas pendientes para la ruta del día: pedidos con envío, confirmados o preparados. */
export function isPendingDelivery(order: Pick<Order, "delivery" | "status" | "address">) {
  return order.delivery === "envio" && (order.status === "confirmado" || order.status === "preparado") && order.address.trim() !== "";
}

/** Busca por número de pedido, nombre o celular (con o sin guiones y espacios). */
export function matchesOrderSearch(order: Pick<Order, "number" | "customerName" | "phone">, search: string) {
  const text = search.trim().toLowerCase().replace(/^#/, "");
  if (!text) return true;
  const digits = text.replace(/\D/g, "");
  return (
    order.customerName.toLowerCase().includes(text) ||
    (digits !== "" && String(order.number).includes(digits)) ||
    (digits.length >= 3 && order.phone.replace(/\D/g, "").includes(digits))
  );
}

/** Filtros de la pestaña Pedidos. "Confirmados" incluye los que ya están preparados. */
export const ORDER_FILTERS: { key: string; label: string; match: (o: Pick<Order, "status">) => boolean }[] = [
  { key: "por-confirmar", label: "Por confirmar", match: (o) => o.status === "nuevo" },
  { key: "confirmados", label: "Confirmados", match: (o) => o.status === "confirmado" || o.status === "preparado" },
  { key: "entregados", label: "Entregados", match: (o) => o.status === "entregado" },
  { key: "cancelados", label: "Cancelados", match: (o) => o.status === "cancelado" },
];

/** El mensaje de WhatsApp para escribirle al cliente, según cómo va su pedido. */
export function whatsappToCustomer(order: Order, storeName: string) {
  const first = order.customerName.trim().split(/\s+/)[0];
  const total = hasPriceToConfirm(order.items) ? `${formatARS(order.total)} (parcial: falta confirmar el precio de algún producto)` : formatARS(order.total);
  switch (order.status) {
    case "nuevo":
      return [
        `¡Hola ${first}! Te escribimos de ${storeName} por tu pedido #${order.number}:`,
        ...order.items.map((i) => `• ${i.quantity} × ${itemLabel(i)}`),
        `Total: ${total}. ¿Lo confirmamos?`,
      ].join("\n");
    case "confirmado":
    case "preparado":
      return `¡Hola ${first}! Confirmamos tu pedido #${order.number} por ${total}. ${
        order.delivery === "envio" ? "Te avisamos cuando salga." : "Te avisamos cuando esté listo para retirar."
      } ¡Gracias!`;
    case "entregado":
      return `¡Hola ${first}! Tu pedido #${order.number} ya fue entregado. ¡Gracias por elegirnos!`;
    case "cancelado":
      return `¡Hola ${first}! Tu pedido #${order.number} quedó cancelado. Si querés retomarlo, escribinos.`;
  }
}
