// MODO DEMO: guarda todo en el localStorage de tu navegador.
// Sirve para probar la tienda y el panel sin configurar Firebase.
// Como la tienda y el panel comparten el navegador, un pedido que hacés en la
// tienda aparece en el panel (abrilos en dos pestañas).

import { seedCategories, seedProducts, seedSettings } from "../seed";
import { repriceOrder, stockDirection, stockLineDeltas } from "../order-logic";
import { adjustStock, normalizeVariants, stockLinesByProduct } from "../variants";
import { storeStatus } from "../store-hours";
import { isSampleProduct } from "../launch-check";
import type { Category, Interested, Order, Product, Settings } from "../types";
import type { AdminUser, Repo } from "./types";

const KEY = "ronda-demo-db";
const SESSION_KEY = "ronda-demo-admin";
export const DEMO_PASSWORD = "demo";

type Db = {
  settings: Settings;
  categories: Category[];
  products: Product[];
  orders: Order[];
  nextNumber: number;
  interested?: Interested[]; // los que dejaron su WhatsApp en "Próximamente"
  productImages?: Record<string, string[]>; // fotos extra por producto (en Firestore: productImages/{id})
};

function fresh(): Db {
  return {
    settings: { ...seedSettings },
    categories: [...seedCategories],
    products: seedProducts.map((p) => ({ ...p })),
    orders: [],
    nextNumber: 1001,
  };
}

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const db = JSON.parse(raw) as Db;
      db.settings = { ...seedSettings, ...db.settings }; // completa campos nuevos
      db.orders = db.orders.map((o) => ({ ...o, source: o.source ?? "catalogo" })); // pedidos viejos
      db.products = db.products.map((p) => ({ ...p, oldPrice: p.oldPrice ?? null, variantLabel: p.variantLabel ?? "", variants: normalizeVariants(p.variants) })); // productos viejos
      return db;
    }
  } catch {
    // datos corruptos: empezamos de nuevo
  }
  const db = fresh();
  save(db);
  return db;
}

function save(db: Db) {
  localStorage.setItem(KEY, JSON.stringify(db));
  window.dispatchEvent(new Event("ronda-demo-change")); // avisa a esta pestaña
}

/** Escucha cambios en esta pestaña y en otras (evento "storage"). */
function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener("ronda-demo-change", listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("ronda-demo-change", listener);
    window.removeEventListener("storage", onStorage);
  };
}

const now = () => new Date().toISOString();
const newest = (a: Order, b: Order) => b.number - a.number;
const pause = () => new Promise((r) => setTimeout(r, 120)); // simula la red

export function createDemoRepo(): Repo {
  const adminListeners = new Set<(u: AdminUser | null) => void>();
  const currentAdmin = (): AdminUser | null => {
    const email = sessionStorage.getItem(SESSION_KEY);
    return email ? { email } : null;
  };

  return {
    mode: "demo",

    async getSettings() {
      return load().settings;
    },
    async listCategories() {
      return [...load().categories].sort((a, b) => a.sort - b.sort);
    },
    async listProducts(options) {
      const products = load().products.filter((p) => options?.all || p.active);
      return products.sort((a, b) => a.name.localeCompare(b.name, "es"));
    },
    watchSettings(callback) {
      const emit = () => callback(load().settings);
      emit();
      return subscribe(emit);
    },
    watchCategories(callback) {
      const emit = () => callback([...load().categories].sort((a, b) => a.sort - b.sort));
      emit();
      return subscribe(emit);
    },
    watchProducts(callback) {
      const emit = () => callback(load().products.filter((p) => p.active).sort((a, b) => a.name.localeCompare(b.name, "es")));
      emit();
      return subscribe(emit);
    },
    async getProductsByIds(ids) {
      return load().products.filter((p) => ids.includes(p.id));
    },

    async addInterested(name, phone) {
      await pause();
      const db = load();
      db.interested = [...(db.interested ?? []), { id: crypto.randomUUID(), name, phone, createdAt: now() }];
      save(db);
    },
    watchInterested(callback) {
      const emit = () => callback([...(load().interested ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      emit();
      return subscribe(emit);
    },
    async deleteInterested(id) {
      const db = load();
      db.interested = (db.interested ?? []).filter((i) => i.id !== id);
      save(db);
    },

    async insertOrder(draft) {
      await pause();
      const db = load();
      // Los pedidos de catálogo respetan las pausas; los particulares los carga el admin y no.
      if (draft.source !== "particular" && !storeStatus(db.settings).open) throw new Error("La tienda no está tomando pedidos.");
      // Reserva de stock: se verifica todo antes de descontar, así que si falla no se toca nada.
      if (draft.stockApplied) {
        const results = [...stockLinesByProduct(draft.items)].map(([productId, lines]) => {
          const product = db.products.find((p) => p.id === productId);
          const name = draft.items.find((i) => i.productId === productId)?.name ?? "un producto";
          if (!product || (draft.source !== "particular" && !product.active)) {
            throw new Error(`"${name}" ya no está disponible. Sacalo del carrito para continuar.`);
          }
          const result = adjustStock(product, lines);
          if ("error" in result) throw new Error(result.error);
          return { product, result };
        });
        for (const { product, result } of results) {
          product.stock = result.stock;
          product.variants = result.variants;
        }
      }
      const order: Order = {
        ...draft,
        id: String(db.nextNumber),
        number: db.nextNumber,
        createdAt: now(),
        updatedAt: now(),
      };
      db.nextNumber += 1;
      db.orders.push(order);
      save(db);
      return order;
    },

    onAdminChange(callback) {
      adminListeners.add(callback);
      callback(currentAdmin());
      return () => adminListeners.delete(callback);
    },
    async signIn(email, password) {
      await pause();
      if (password !== DEMO_PASSWORD) throw new Error(`En modo demo la contraseña es "${DEMO_PASSWORD}".`);
      sessionStorage.setItem(SESSION_KEY, email.trim().toLowerCase() || "demo@ronda");
      adminListeners.forEach((l) => l(currentAdmin()));
    },
    async signOut() {
      sessionStorage.removeItem(SESSION_KEY);
      adminListeners.forEach((l) => l(null));
    },
    async resetPassword() {
      throw new Error(`En modo demo no se envían correos. La contraseña es "${DEMO_PASSWORD}".`);
    },

    watchOrders(callback) {
      const emit = () => callback([...load().orders].sort(newest).slice(0, 300));
      emit();
      return subscribe(emit);
    },
    watchOrder(id, callback) {
      const emit = () => callback(load().orders.find((o) => o.id === id) ?? null);
      emit();
      return subscribe(emit);
    },
    async listOrdersSince(from) {
      return load()
        .orders.filter((o) => new Date(o.createdAt) >= from)
        .sort(newest);
    },
    async listOrdersForReport(from) {
      return load()
        .orders.filter((o) => new Date(o.createdAt) >= from || (o.paidAt !== null && new Date(o.paidAt) >= from) || !o.paid)
        .sort(newest);
    },
    async setOrderStatus(id, status) {
      const db = load();
      const order = db.orders.find((o) => o.id === id);
      if (!order) throw new Error("Pedido inexistente");
      const dir = stockDirection(order.stockApplied, status);
      if (dir !== 0) {
        for (const [productId, lines] of stockLinesByProduct(order.items, dir === -1 ? 1 : -1)) {
          const product = db.products.find((p) => p.id === productId);
          const result = product && adjustStock(product, lines, { lenient: true });
          if (product && result && !("error" in result)) {
            product.stock = result.stock;
            product.variants = result.variants;
          }
        }
        order.stockApplied = dir === -1;
      }
      order.status = status;
      order.updatedAt = now();
      save(db);
    },
    async repriceOrder(id, unitPrices, shipping, quantities) {
      const db = load();
      const order = db.orders.find((o) => o.id === id);
      if (!order) throw new Error("Pedido inexistente");
      const result = repriceOrder(order, unitPrices, shipping, quantities);
      if ("error" in result) throw new Error(result.error);
      if (quantities && order.stockApplied) {
        const results = stockLineDeltas(order.items, quantities).flatMap(({ productId, lines }) => {
          const product = db.products.find((p) => p.id === productId);
          if (!product) return [];
          const result = adjustStock(product, lines);
          if ("error" in result) throw new Error(result.error);
          return [{ product, result }];
        });
        for (const { product, result } of results) {
          product.stock = result.stock;
          product.variants = result.variants;
        }
      }
      Object.assign(order, result, { updatedAt: now() });
      save(db);
    },
    async updateOrder(id, changes) {
      const db = load();
      const order = db.orders.find((o) => o.id === id);
      if (!order) throw new Error("Pedido inexistente");
      if (changes.paymentMethod) order.paymentMethod = changes.paymentMethod;
      if (changes.deliveryDate) order.deliveryDate = changes.deliveryDate;
      if (changes.paid !== undefined) {
        order.paid = changes.paid;
        order.paidAt = changes.paid ? (order.paidAt ?? now()) : null;
      }
      order.updatedAt = now();
      save(db);
    },

    async saveProduct(input, id) {
      await pause();
      const db = load();
      if (db.products.some((p) => p.slug === input.slug && p.id !== id)) {
        throw new Error("Ya existe otro producto con ese link (slug).");
      }
      const productId = id ?? crypto.randomUUID();
      const product: Product = { ...input, id: productId };
      const index = db.products.findIndex((p) => p.id === productId);
      if (index >= 0) db.products[index] = product;
      else db.products.push(product);
      save(db);
      return productId;
    },
    async getProductImages(productId) {
      return load().productImages?.[productId] ?? [];
    },
    async saveProductImages(productId, images) {
      const db = load();
      db.productImages = { ...db.productImages };
      if (images.length) db.productImages[productId] = images;
      else delete db.productImages[productId];
      save(db);
    },
    async deleteProduct(id) {
      const db = load();
      db.products = db.products.filter((p) => p.id !== id);
      if (db.productImages) delete db.productImages[id];
      save(db);
    },
    async saveCategory(category) {
      const db = load();
      const index = db.categories.findIndex((c) => c.slug === category.slug);
      if (index >= 0) db.categories[index] = category;
      else db.categories.push(category);
      save(db);
    },
    async deleteCategory(slug) {
      const db = load();
      if (db.products.some((p) => p.category === slug)) {
        throw new Error("No se puede borrar: hay productos en esta categoría.");
      }
      db.categories = db.categories.filter((c) => c.slug !== slug);
      save(db);
    },
    async saveSettings(changes) {
      const db = load();
      db.settings = { ...db.settings, ...changes };
      save(db);
    },
    async deleteSampleProducts() {
      const db = load();
      const samples = db.products.filter(isSampleProduct);
      db.products = db.products.filter((p) => !isSampleProduct(p));
      samples.forEach((p) => db.productImages && delete db.productImages[p.id]);
      save(db);
      return samples.length;
    },
    async deleteAllOrders() {
      const db = load();
      const count = db.orders.length;
      db.orders = [];
      db.nextNumber = 1001;
      save(db);
      return count;
    },
    async isInitialized() {
      return true;
    },
    async initialize(withSamples) {
      if (withSamples) save(fresh());
    },
  };
}
