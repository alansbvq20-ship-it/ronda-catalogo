// Variantes de un producto ("Color: Negro / Marrón", "Tamaño: 500 g / 1 kg"): funciones puras.
// Cada variante puede tener precio propio (si no, usa el del producto), stock propio y una foto del producto.
// Un producto SIN variantes funciona como siempre (variantId = "").

import type { Product, Variant } from "./types";

/** Máximo de variantes por producto (lo exigen las reglas de Firestore: no tienen bucles). */
export const MAX_VARIANTS = 6;

type WithVariants = Pick<Product, "variants">;

export const hasVariants = (p: WithVariants) => p.variants.length > 0;

export function findVariant(p: WithVariants, variantId: string | null | undefined): Variant | undefined {
  return variantId ? p.variants.find((v) => v.id === variantId) : undefined;
}

/** Precio de lo que se compra: el de la variante si lo tiene, si no el del producto. null = a consultar. */
export function unitPriceOf(p: Pick<Product, "price" | "variants">, variantId?: string | null): number | null {
  return findVariant(p, variantId)?.price ?? p.price;
}

/** Stock de lo que se compra: el de la variante (o el del producto si no tiene). null = no se controla. */
export function stockOf(p: Pick<Product, "stock" | "variants">, variantId?: string | null): number | null {
  const v = findVariant(p, variantId);
  return v ? v.stock : p.stock;
}

/**
 * Stock total para mostrar: el del producto, o la suma de sus variantes.
 * Si alguna variante no controla stock, el total tampoco (null). 0 = agotado.
 */
export function totalStock(p: Pick<Product, "stock" | "variants">): number | null {
  if (!hasVariants(p)) return p.stock;
  if (p.variants.some((v) => v.stock === null)) return null;
  return p.variants.reduce((n, v) => n + (v.stock ?? 0), 0);
}

/** Con este stock o menos (y más de 0) se avisa "Últimas unidades" / "Quedan solo…". */
export const LOW_STOCK = 2;

export const isSoldOut = (p: Pick<Product, "stock" | "variants">) => totalStock(p) === 0;

/** Rango de precios para el catálogo: "Desde $X" cuando las variantes tienen precios distintos. */
export function priceFrom(p: Pick<Product, "price" | "variants">): { price: number | null; varies: boolean } {
  if (!hasVariants(p)) return { price: p.price, varies: false };
  const prices = p.variants.map((v) => v.price ?? p.price);
  const known = prices.filter((x): x is number => x !== null);
  if (known.length === 0) return { price: null, varies: false };
  const min = Math.min(...known);
  return { price: min, varies: prices.some((x) => x !== min) };
}

/** Texto de una línea de pedido: "Mate imperial (Negro)". */
export const itemLabel = (item: { name: string; variant?: string }) => (item.variant ? `${item.name} (${item.variant})` : item.name);

/** Mensaje claro si no alcanza el stock para reservar `quantity` unidades; null si alcanza (o no se controla stock). */
export function stockShortage(name: string, stock: number | null, quantity: number): string | null {
  if (stock === null || quantity <= stock) return null;
  return stock === 0
    ? `"${name}" se quedó sin stock. Sacalo del carrito para continuar.`
    : `Solo quedan ${stock} de "${name}". Ajustá la cantidad.`;
}

/** Lee las variantes que vienen de la base (productos viejos no las tienen) y deja una lista bien formada. */
export function normalizeVariants(raw: unknown): Variant[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v) => v && typeof v.id === "string" && typeof v.name === "string")
    .map((v) => ({
      id: v.id,
      name: v.name,
      price: typeof v.price === "number" ? v.price : null,
      stock: typeof v.stock === "number" ? v.stock : null,
      photo: typeof v.photo === "number" ? v.photo : null,
    }));
}

export type StockLine = { variantId: string; delta: number };

/**
 * Aplica cambios de stock a UN producto. delta > 0 reserva (error claro si no alcanza); delta < 0 devuelve.
 * Las líneas de la misma variante se suman. Lo que no controla stock (null) no se toca.
 * Devuelve lo que hay que guardar: `variants` si el producto tiene variantes, `stock` si no.
 */
export function adjustStock(
  product: Pick<Product, "name" | "stock" | "variants">,
  lines: StockLine[],
  options: { lenient?: boolean } = {}, // lenient: si no alcanza, deja en 0 en vez de dar error (volver a activar un pedido)
): { error: string } | { stock: number | null; variants: Variant[]; changed: boolean } {
  const byVariant = new Map<string, number>();
  for (const l of lines) byVariant.set(l.variantId, (byVariant.get(l.variantId) ?? 0) + l.delta);

  let stock = product.stock;
  const variants = product.variants.map((v) => ({ ...v }));
  let changed = false;

  for (const [variantId, delta] of byVariant) {
    if (delta === 0) continue;
    const variant = variantId ? variants.find((v) => v.id === variantId) : undefined;
    if (variantId && !variant) {
      if (delta > 0) return { error: `Una opción de "${product.name}" ya no está disponible. Revisá el carrito.` };
      continue; // devolver stock de una variante que ya no existe: no hay nada que devolver
    }
    const current = variant ? variant.stock : stock;
    if (current === null) continue;
    const label = variant ? `${product.name} (${variant.name})` : product.name;
    const shortage = delta > 0 && !options.lenient ? stockShortage(label, current, delta) : null;
    if (shortage) return { error: shortage };
    const next = Math.max(0, current - delta);
    if (variant) variant.stock = next;
    else stock = next;
    changed = true;
  }
  return { stock, variants, changed };
}

/** Qué se guarda en el producto después de ajustar el stock: solo el campo que cambió (así lo piden las reglas). */
export const stockUpdate = (product: Pick<Product, "variants">, result: { stock: number | null; variants: Variant[] }) =>
  hasVariants(product) ? { variants: result.variants } : { stock: result.stock };

/** Lo que pide cada pedido, agrupado por producto: productId -> [{ variantId, delta: cantidad }]. */
export function stockLinesByProduct(items: { productId: string; variantId?: string; quantity: number }[], sign: 1 | -1 = 1) {
  const map = new Map<string, StockLine[]>();
  for (const i of items) {
    const list = map.get(i.productId) ?? [];
    list.push({ variantId: i.variantId ?? "", delta: sign * i.quantity });
    map.set(i.productId, list);
  }
  return map;
}
