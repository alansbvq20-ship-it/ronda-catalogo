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

export function deliveryCost(settings: Settings, delivery: Delivery, subtotal: number) {
  if (delivery === "retiro") return 0;
  if (settings.freeDeliveryFrom > 0 && subtotal >= settings.freeDeliveryFrom) return 0;
  return settings.deliveryCost;
}

export const MAX_QTY = 20;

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
  cart: { productId: string; quantity: number }[],
  products: Product[],
): { items: OrderItem[] } | { error: string } {
  if (cart.length === 0) return { error: "Tu carrito está vacío." };
  if (cart.length > 50) return { error: "El pedido tiene demasiados productos." };

  const items: OrderItem[] = [];
  for (const line of cart) {
    const product = products.find((p) => p.id === line.productId);
    const quantity = Math.floor(Number(line.quantity));
    if (!product || !product.active) {
      return { error: "Un producto del carrito ya no está disponible. Revisá el carrito." };
    }
    if (!(quantity > 0) || quantity > MAX_QTY) return { error: "Hay una cantidad inválida en el carrito." };
    if (product.stock !== null && quantity > product.stock) {
      return product.stock === 0
        ? { error: `"${product.name}" se quedó sin stock. Sacalo del carrito para continuar.` }
        : { error: `Solo quedan ${product.stock} de "${product.name}". Ajustá la cantidad.` };
    }
    items.push({
      productId: product.id,
      name: product.name,
      category: product.category,
      unitPrice: product.price,
      quantity,
    });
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
    ...order.items.map((i) => `• ${i.quantity} × ${i.name} — ${i.unitPrice === null ? PRICE_ON_REQUEST : formatARS(lineTotal(i))}`),
    ``,
    `${partial ? "Subtotal parcial" : "Subtotal"}: ${formatARS(order.subtotal)}`,
    order.delivery === "envio"
      ? `Envío: ${order.deliveryCost > 0 ? formatARS(order.deliveryCost) : settings.deliveryCost > 0 ? "gratis" : "a coordinar"}`
      : `Retiro en el local`,
    `*${partial ? "Total parcial" : "Total"}: ${formatARS(order.total)}*`,
    partial ? `(Los productos "a consultar" se suman cuando te confirmemos el precio.)` : null,
    ``,
    `Nombre: ${order.customerName}`,
    order.delivery === "envio" ? `Dirección: ${order.address}` : null,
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

/**
 * Pasa un teléfono argentino escrito "como sea" al formato de WhatsApp.
 * "11 5555-1234" -> "5491155551234". "+54 9 11 ..." queda igual.
 */
export function normalizeArPhone(phone: string) {
  let digits = phone.replace(/\D/g, "").replace(/^0/, "");
  if (digits.startsWith("54")) return digits;
  digits = digits.replace(/^(\d{2,4})15/, "$1"); // saca el "15" de los celulares viejos
  return `549${digits}`;
}

/** Estados en los que el pedido "se lleva" el stock. */
export function takesStock(status: OrderStatus) {
  return status === "confirmado" || status === "preparado" || status === "entregado";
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
  const phone = input.phone.trim();
  const address = input.delivery === "envio" ? input.address.trim() : "";
  if (customerName.length < 2) return { error: "Escribí tu nombre." };
  if (phone.replace(/\D/g, "").length < 6) return { error: "Escribí un teléfono válido." };
  if (input.delivery === "envio" && address.length < 5) return { error: "Escribí la dirección de envío." };

  const result = buildOrderItems(input.cart, products);
  if ("error" in result) return result;

  const subtotal = sumLines(result.items);
  const shipping = deliveryCost(settings, input.delivery, subtotal);

  return {
    draft: {
      customerName: customerName.slice(0, 80),
      phone: phone.slice(0, 30),
      delivery: input.delivery,
      address: address.slice(0, 200),
      notes: input.notes.trim().slice(0, 500),
      paymentMethod: input.paymentMethod,
      source: "catalogo",
      status: "nuevo",
      paid: false,
      paidAt: null,
      subtotal,
      deliveryCost: shipping,
      total: subtotal + shipping,
      stockApplied: false,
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
  cart: { productId: string; quantity: number; unitPrice?: number | null }[];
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
  const phone = input.phone.trim();
  const address = input.delivery === "envio" ? input.address.trim() : "";
  if (customerName.length < 2) return { error: "Escribí el nombre del cliente." };
  if (phone.replace(/\D/g, "").length < 6) return { error: "Escribí un celular válido." };
  if (input.delivery === "envio" && address.length < 5) return { error: "Escribí la dirección de envío." };
  if (input.cart.length === 0) return { error: "Agregá al menos un producto." };
  if (input.cart.length > 50) return { error: "El pedido tiene demasiados productos." };

  const items: OrderItem[] = [];
  for (const line of input.cart) {
    const product = products.find((p) => p.id === line.productId);
    const quantity = Math.floor(Number(line.quantity));
    if (!product) return { error: "Un producto ya no existe. Sacalo del pedido." };
    if (!(quantity > 0) || quantity > 99) return { error: `Cantidad inválida en "${product.name}".` };
    if (product.stock !== null && quantity > product.stock) {
      return { error: `Solo quedan ${product.stock} de "${product.name}" en stock.` };
    }
    const unitPrice = line.unitPrice === undefined ? product.price : line.unitPrice;
    if (unitPrice !== null && !isPrice(unitPrice)) return { error: `Precio inválido en "${product.name}".` };
    items.push({ productId: product.id, name: product.name, category: product.category, unitPrice, quantity });
  }

  const subtotal = sumLines(items);
  const shipping = input.delivery === "retiro" ? 0 : (input.deliveryCost ?? deliveryCost(settings, input.delivery, subtotal));
  if (!isPrice(shipping)) return { error: "El envío tiene que ser un monto en pesos." };
  if (!isPrice(subtotal + shipping)) return { error: "El total es demasiado alto." };

  return {
    draft: {
      customerName: customerName.slice(0, 80),
      phone: phone.slice(0, 30),
      delivery: input.delivery,
      address: address.slice(0, 200),
      notes: input.notes.trim().slice(0, 500),
      paymentMethod: input.paymentMethod,
      source: "particular",
      status: "nuevo",
      paid: false,
      paidAt: null,
      subtotal,
      deliveryCost: shipping,
      total: subtotal + shipping,
      stockApplied: false,
      items,
    },
  };
}

/**
 * Corrige el precio de cada línea y el envío, y recalcula subtotal y total. El stock no cambia.
 * Un precio null deja la línea "a consultar" (el total queda parcial).
 */
export function repriceOrder(
  order: Pick<Order, "items" | "delivery">,
  unitPrices: (number | null)[],
  shipping: number,
): { items: OrderItem[]; subtotal: number; deliveryCost: number; total: number } | { error: string } {
  if (unitPrices.length !== order.items.length) return { error: "Falta el precio de algún producto." };
  if (!unitPrices.every((p) => p === null || isPrice(p))) return { error: "Los precios tienen que ser montos en pesos, sin centavos." };
  const shippingFinal = order.delivery === "envio" ? shipping : 0;
  if (!isPrice(shippingFinal)) return { error: "El envío tiene que ser un monto en pesos, sin centavos." };
  const items = order.items.map((item, n) => ({ ...item, unitPrice: unitPrices[n] }));
  const subtotal = sumLines(items);
  if (!isPrice(subtotal + shippingFinal)) return { error: "El total es demasiado alto." };
  return { items, subtotal, deliveryCost: shippingFinal, total: subtotal + shippingFinal };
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

/** Abre Google Maps con la dirección ya buscada. */
export function mapsUrl(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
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
        ...order.items.map((i) => `• ${i.quantity} × ${i.name}`),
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
