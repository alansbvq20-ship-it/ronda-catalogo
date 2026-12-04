// Ofertas (precio anterior tachado) y descuentos por forma de pago: funciones puras.

import type { PaymentMethod, Product, Settings } from "./types";

/** Descuento máximo que se puede cargar por forma de pago (%). */
export const MAX_DISCOUNT = 50;

/**
 * Oferta de un producto: tiene "precio anterior" más alto que el precio que se muestra.
 * Devuelve el precio anterior y el porcentaje de rebaja (redondeado, mínimo 1%), o null si no está en oferta.
 */
export function offerOf(product: Pick<Product, "oldPrice">, price: number | null): { oldPrice: number; percent: number } | null {
  const old = product.oldPrice;
  if (old === null || old === undefined || price === null || price <= 0 || old <= price) return null;
  return { oldPrice: old, percent: Math.max(1, Math.round((1 - price / old) * 100)) };
}

/** Porcentaje de descuento según cómo paga el cliente (Mercado Pago no tiene descuento). */
export function discountPercentFor(settings: Pick<Settings, "cashDiscount" | "transferDiscount">, method: PaymentMethod): number {
  if (method === "efectivo") return settings.cashDiscount ?? 0;
  if (method === "transferencia") return settings.transferDiscount ?? 0;
  return 0;
}

/** Monto del descuento en pesos enteros (se redondea para abajo; firestore.rules hace la misma cuenta con math.floor). Solo sobre los productos, no sobre el envío. */
export const discountAmount = (subtotal: number, percent: number) => Math.floor((subtotal * percent) / 100);

/** "Descuento por pago en efectivo (10%)" */
export function discountLabel(method: PaymentMethod, percent: number) {
  return `Descuento por pago ${method === "efectivo" ? "en efectivo" : method === "transferencia" ? "por transferencia" : "con Mercado Pago"} (${percent}%)`;
}
