import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import type { CartItem } from "../shared/types";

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
      current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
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
  items: CartItem[];
  ready: boolean; // false durante el render del servidor (ahí no hay localStorage)
  count: number;
  subtotal: number; // suma de los productos con precio
  hasPriceToConfirm: boolean; // hay productos "a consultar": el total es parcial
  add: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);
  const ready = useSyncExternalStore(noop, () => true, () => false);

  const value = useMemo<CartContextValue>(() => {
    const clamp = (n: number) => Math.max(1, Math.min(MAX_QTY, Math.floor(n)));
    return {
      items,
      ready,
      count: items.reduce((n, i) => n + i.quantity, 0),
      subtotal: items.reduce((n, i) => n + (i.price ?? 0) * i.quantity, 0),
      hasPriceToConfirm: items.some((i) => i.price === null),
      add: (item, quantity = 1) => {
        // Aviso para mostrar el cartelito "Agregaste…" (lo escucha el layout)
        window.dispatchEvent(new CustomEvent("ronda-added", { detail: item.name }));
        const prev = read();
        const found = prev.find((i) => i.productId === item.productId);
        write(
          found
            ? prev.map((i) => (i.productId === item.productId ? { ...i, quantity: clamp(i.quantity + quantity) } : i))
            : [...prev, { ...item, quantity: clamp(quantity) }],
        );
      },
      setQuantity: (productId, quantity) =>
        write(read().map((i) => (i.productId === productId ? { ...i, quantity: clamp(quantity) } : i))),
      remove: (productId) => write(read().filter((i) => i.productId !== productId)),
      clear: () => write([]),
    };
  }, [items, ready]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart tiene que usarse dentro de <CartProvider>");
  return ctx;
}
