import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { lineKey, type CartItem } from "../shared/types";
import { findVariant, hasVariants, stockOf, unitPriceOf } from "../shared/variants";
import { track } from "./analytics";
import { useCatalog } from "./catalog";

// El carrito vive en el navegador (localStorage). No necesita base de datos
// hasta que el cliente envía el pedido.
//
// Usamos useSyncExternalStore, la forma que recomienda React para leer datos
// que viven fuera de React (como localStorage). Bonus: si abrís la tienda en
// dos pestañas, el carrito se sincroniza entre ambas.

const STORAGE_KEY = "ronda-cart-v2";
const MAX_QTY = 20;
const EMPTY: CartItem[] = [];

// ---------- "Store" del carrito, fuera de React ----------
let current: CartItem[] | null = null;
const listeners = new Set<() => void>();

function read(): CartItem[] {
  if (current === null) {
    try {
      // Los carritos guardados antes de las variantes no tienen variantId: se leen como "sin variante".
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as CartItem[];
      current = saved.map((i) => ({ ...i, variantId: i.variantId ?? "", variant: i.variant ?? "" }));
    } catch {
      current = []; // modo incógnito o datos corruptos: arrancamos vacío
    }
  }
  return current ?? EMPTY;
}

function write(next: CartItem[]) {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      current = null; // otra pestaña cambió el carrito: releer
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const noop = () => () => {};

// ---------- Contexto de React ----------
type CartContextValue = {
  items: CartItem[]; // con precio y nombre al día (los del catálogo en vivo)
  /** Problemas de cada línea del carrito (clave = lineKey: producto + variante): "Este producto se agotó", etc. Vacío = todo bien. */
  issues: Record<string, string>;
  ready: boolean; // false durante el render del servidor (ahí no hay localStorage)
  count: number;
  subtotal: number; // suma de los productos con precio
  hasPriceToConfirm: boolean; // hay productos "a consultar": el total es parcial
  add: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const stored = useSyncExternalStore(subscribe, read, () => EMPTY);
  const { products } = useCatalog(); // catálogo en vivo
  const ready = useSyncExternalStore(noop, () => true, () => false);

  // El carrito guarda lo que había al agregar; lo que se muestra y se cobra es lo de ahora (precio, nombre) y se
  // avisa si el producto se agotó, se ocultó o ya no alcanza el stock para la cantidad pedida.
  const { items, issues } = useMemo(() => {
    const issues: Record<string, string> = {};
    const items = stored.map((i) => {
      const p = products.find((x) => x.id === i.productId);
      const key = lineKey(i);
      if (!p) issues[key] = "Este producto ya no está disponible.";
      else if (hasVariants(p) && !findVariant(p, i.variantId)) issues[key] = "Esta opción ya no está disponible.";
      else {
        const stock = stockOf(p, i.variantId);
        if (stock === 0) issues[key] = "Este producto se agotó.";
        else if (stock !== null && i.quantity > stock) issues[key] = `Solo quedan ${stock}. Bajá la cantidad.`;
      }
      const variant = p ? findVariant(p, i.variantId) : undefined;
      return p ? { ...i, price: unitPriceOf(p, i.variantId), name: p.name, slug: p.slug, variant: variant?.name ?? i.variant } : i;
    });
    return { items, issues };
  }, [stored, products]);

  const value = useMemo<CartContextValue>(() => {
    const clamp = (n: number) => Math.max(1, Math.min(MAX_QTY, Math.floor(n)));
    return {
      items,
      issues,
      ready,
      count: items.reduce((n, i) => n + i.quantity, 0),
      subtotal: items.reduce((n, i) => n + (i.price ?? 0) * i.quantity, 0),
      hasPriceToConfirm: items.some((i) => i.price === null),
      add: (item, quantity = 1) => {
        track({ type: "add_to_cart", id: item.productId, name: item.name, price: item.price, quantity });
        // Aviso para mostrar el cartelito "Agregaste…" (lo escucha el layout)
        window.dispatchEvent(new CustomEvent("ronda-added", { detail: item.name }));
        const prev = read();
        const found = prev.find((i) => lineKey(i) === lineKey(item));
        write(
          found
            ? prev.map((i) => (lineKey(i) === lineKey(item) ? { ...i, quantity: clamp(i.quantity + quantity) } : i))
            : [...prev, { ...item, quantity: clamp(quantity) }],
        );
      },
      setQuantity: (key, quantity) => write(read().map((i) => (lineKey(i) === key ? { ...i, quantity: clamp(quantity) } : i))),
      remove: (key) => write(read().filter((i) => lineKey(i) !== key)),
      clear: () => write([]),
    };
  }, [items, issues, ready]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart tiene que usarse dentro de <CartProvider>");
  return ctx;
}
