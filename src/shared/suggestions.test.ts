// Pruebas de las sugerencias (Completá tu ronda y ¿Le sumás una bombilla?). Correlas con: npm test
import { describe, expect, it } from "vitest";
import { seedCategories, seedProducts } from "./seed";
import { completeYourRound, kindOf, suggestBombilla } from "./suggestions";
import type { Product } from "./types";

const bySlug = (slug: string) => seedProducts.find((p) => p.slug === slug)!;
const mate = seedProducts.find((p) => p.category === "mates")!;

describe("kindOf", () => {
  it("reconoce el rubro por el link o el nombre, sin tildes ni mayúsculas", () => {
    expect(kindOf({ slug: "mates", name: "Mates" })).toBe("mate");
    expect(kindOf({ slug: "bombillas", name: "Bombillas" })).toBe("bombilla");
    expect(kindOf({ slug: "yerbas", name: "Yerbas" })).toBe("yerba");
    expect(kindOf({ slug: "termos", name: "Termos y botellas" })).toBe("termo");
    expect(kindOf({ slug: "yerba-mate", name: "Yerba mate" })).toBe("yerba"); // no es un mate
    expect(kindOf({ slug: "x", name: "BÓMBILLAS de alpaca" })).toBe("bombilla"); // se prueba también el nombre
    expect(kindOf({ slug: "accesorios", name: "Accesorios" })).toBeNull();
    expect(kindOf(undefined)).toBeNull();
  });
});

describe("Completá tu ronda", () => {
  it("para un mate sugiere bombillas, yerbas y termos (uno de cada rubro primero)", () => {
    const r = completeYourRound(mate, seedProducts, seedCategories);
    expect(r.length).toBeLessThanOrEqual(4);
    expect(r.length).toBeGreaterThanOrEqual(3);
    expect(r.some((p) => p.category === "mates")).toBe(false); // nunca del mismo rubro
    expect(r.map((p) => p.category).slice(0, 3)).toEqual(["bombillas", "yerbas", "termos"]);
    expect(new Set(r.map((p) => p.id)).size).toBe(r.length); // sin repetidos
  });

  it("prioriza destacados y deja afuera los agotados, los ocultos y el mismo producto", () => {
    const bombillas = seedProducts.filter((p) => p.category === "bombillas");
    const destacada = { ...bombillas[0], id: "b-top", featured: true };
    const agotada: Product = { ...bombillas[0], id: "b-out", featured: true, stock: 0 };
    const oculta: Product = { ...bombillas[0], id: "b-hidden", featured: true, active: false };
    const normal: Product = { ...bombillas[0], id: "b-normal", featured: false, name: "Aaa primera" };
    const catalogo = [mate, destacada, agotada, oculta, normal];
    const r = completeYourRound(mate, catalogo, seedCategories);
    expect(r.map((p) => p.id)).toEqual(["b-top", "b-normal"]);
  });

  it("para un rubro no reconocido (accesorios) sugiere destacados de otros rubros", () => {
    const accesorio = seedProducts.find((p) => p.category === "accesorios")!;
    const r = completeYourRound(accesorio, seedProducts, seedCategories);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((p) => p.category !== "accesorios")).toBe(true);
  });

  it("respeta el límite", () => {
    expect(completeYourRound(mate, seedProducts, seedCategories, 2)).toHaveLength(2);
  });
});

describe("¿Le sumás una bombilla?", () => {
  const enCarrito = (p: Product) => ({ productId: p.id, category: p.category });

  it("con un mate y sin bombilla en el carrito, sugiere una bombilla con stock", () => {
    const s = suggestBombilla([enCarrito(mate)], seedProducts, seedCategories);
    expect(s?.category).toBe("bombillas");
    expect(s?.stock === 0).toBe(false);
  });

  it("no sugiere si ya hay una bombilla, si no hay mate, o si no quedan bombillas", () => {
    const bombilla = seedProducts.find((p) => p.category === "bombillas")!;
    expect(suggestBombilla([enCarrito(mate), enCarrito(bombilla)], seedProducts, seedCategories)).toBeNull();
    expect(suggestBombilla([enCarrito(bySlug("yerba-tradicional-1kg"))], seedProducts, seedCategories)).toBeNull();
    expect(suggestBombilla([enCarrito(mate)], seedProducts.filter((p) => p.category !== "bombillas"), seedCategories)).toBeNull();
  });

  it("prefiere una que se pueda agregar directo (sin variantes)", () => {
    const bombillas = seedProducts.filter((p) => p.category === "bombillas");
    const conVariantes: Product = { ...bombillas[0], id: "b-var", featured: true, variants: [{ id: "a", name: "A", price: null, stock: 3, photo: null }] };
    const simple: Product = { ...bombillas[0], id: "b-simple", featured: false };
    expect(suggestBombilla([enCarrito(mate)], [mate, conVariantes, simple], seedCategories)?.id).toBe("b-simple");
  });
});
