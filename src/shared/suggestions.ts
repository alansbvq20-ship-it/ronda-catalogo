// Sugerencias: "Completá tu ronda" en la ficha y "¿Le sumás una bombilla?" en el carrito. Funciones puras.

import type { Category, Product } from "./types";
import { hasVariants, isSoldOut } from "./variants";

/** Rubros que se reconocen para sugerir (por el link o el nombre del rubro, sin tildes ni mayúsculas). */
export type Kind = "mate" | "bombilla" | "yerba" | "termo";

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Qué rubro es una categoría: mates, bombillas, yerbas o termos. Otro rubro (accesorios…) = null. */
export function kindOf(category: Pick<Category, "slug" | "name"> | undefined): Kind | null {
  if (!category) return null;
  const text = normalize(`${category.slug} ${category.name}`);
  // El orden importa: "yerba mate" es yerba, no mate.
  if (text.includes("bombilla")) return "bombilla";
  if (text.includes("yerba")) return "yerba";
  if (text.includes("termo")) return "termo";
  if (text.includes("mate")) return "mate";
  return null;
}

/** Qué rubros se sugieren para cada uno, en orden de importancia. */
const COMPLEMENTS: Record<Kind, Kind[]> = {
  mate: ["bombilla", "yerba", "termo"],
  bombilla: ["mate", "yerba"],
  yerba: ["mate", "bombilla", "termo"],
  termo: ["mate", "yerba", "bombilla"],
};

export const MAX_ROUND_SUGGESTIONS = 4;

/** Mejor primero: destacados, y los que tienen stock antes que los agotados. */
const byPriority = (a: Product, b: Product) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name, "es");

/**
 * "Completá tu ronda": hasta 4 productos de OTROS rubros que van bien con éste (si es un mate: bombillas, yerbas y termos).
 * Se toma primero el mejor de cada rubro complementario y después se completa con los siguientes.
 * Solo productos activos y con stock. Si el rubro no se reconoce (accesorios…), se sugieren destacados de otros rubros.
 */
export function completeYourRound(product: Product, products: Product[], categories: Category[], limit = MAX_ROUND_SUGGESTIONS): Product[] {
  const kinds = new Map(categories.map((c) => [c.slug, kindOf(c)]));
  const mine = kinds.get(product.category) ?? null;
  const candidates = products.filter((p) => p.id !== product.id && p.active && p.category !== product.category && !isSoldOut(p));

  const wanted = mine ? COMPLEMENTS[mine] : [];
  const groups = wanted.map((k) => candidates.filter((p) => kinds.get(p.category) === k).sort(byPriority));
  const rest = candidates.filter((p) => !wanted.includes(kinds.get(p.category) as Kind)).sort(byPriority);

  const picked: Product[] = [];
  // 1) el mejor de cada rubro complementario, en orden de importancia
  for (const g of groups) if (g[0] && picked.length < limit) picked.push(g[0]);
  // 2) el resto de esos rubros
  for (const g of groups) for (const p of g.slice(1)) if (picked.length < limit) picked.push(p);
  // 3) si todavía falta, destacados de otros rubros
  for (const p of rest) if (picked.length < limit) picked.push(p);
  return picked;
}

/**
 * "¿Le sumás una bombilla?": si el carrito tiene un mate y ninguna bombilla, devuelve la bombilla a sugerir
 * (destacada y con stock; mejor una que se pueda agregar directo, sin elegir variante). Si no corresponde, null.
 */
export function suggestBombilla(
  cart: { productId: string; category: string }[],
  products: Product[],
  categories: Category[],
): Product | null {
  const kinds = new Map(categories.map((c) => [c.slug, kindOf(c)]));
  const kindsInCart = cart.map((i) => kinds.get(i.category) ?? null);
  if (!kindsInCart.includes("mate") || kindsInCart.includes("bombilla")) return null;
  const options = products.filter((p) => p.active && kinds.get(p.category) === "bombilla" && !isSoldOut(p));
  options.sort((a, b) => Number(hasVariants(a)) - Number(hasVariants(b)) || byPriority(a, b));
  return options[0] ?? null;
}
