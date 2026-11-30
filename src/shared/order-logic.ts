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

export function deliveryCost(settings: Settings, delivery: Delivery, subtotal: number) {
  if (delivery === "retiro") return 0;
  if (settings.freeDeliveryFrom > 0 && subtotal >= settings.freeDeliveryFrom) return 0;
  return settings.deliveryCost;
}

export const MAX_QTY = 20;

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
  const lines = [
    `¡Hola ${settings.storeName}! Quiero hacer este pedido:`,
    ``,
    `*Pedido #${order.number}*`,
    ...order.items.map((i) => `• ${i.quantity} × ${i.name} — ${formatARS(i.unitPrice * i.quantity)}`),
    ``,
    `Subtotal: ${formatARS(order.subtotal)}`,
    order.delivery === "envio"
      ? `Envío: ${order.deliveryCost > 0 ? formatARS(order.deliveryCost) : settings.deliveryCost > 0 ? "gratis" : "a coordinar"}`
      : `Retiro en el local`,
    `*Total: ${formatARS(order.total)}*`,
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
): { draft: OrderDraft } | { error: string } {
  if (!settings.storeOpen) return { error: settings.closedMessage || "La tienda no está tomando pedidos en este momento." };

  const customerName = input.customerName.trim();
  const phone = input.phone.trim();
  const address = input.delivery === "envio" ? input.address.trim() : "";
  if (customerName.length < 2) return { error: "Escribí tu nombre." };
  if (phone.replace(/\D/g, "").length < 6) return { error: "Escribí un teléfono válido." };
  if (input.delivery === "envio" && address.length < 5) return { error: "Escribí la dirección de envío." };

  const result = buildOrderItems(input.cart, products);
  if ("error" in result) return result;

  const subtotal = result.items.reduce((n, i) => n + i.unitPrice * i.quantity, 0);
  const shipping = deliveryCost(settings, input.delivery, subtotal);

  return {
    draft: {
      customerName: customerName.slice(0, 80),
      phone: phone.slice(0, 30),
      delivery: input.delivery,
      address: address.slice(0, 200),
      notes: input.notes.trim().slice(0, 500),
      paymentMethod: input.paymentMethod,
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
