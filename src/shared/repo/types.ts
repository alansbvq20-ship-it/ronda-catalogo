import type { Category, Delivery, Interested, Order, OrderStatus, PaymentMethod, Product, Settings } from "../types";

// "Repo" = repositorio: el único lugar que sabe DÓNDE están los datos.
// Hay dos implementaciones con la misma forma:
//   - firebase.ts: Firestore + Firebase Auth (producción)
//   - demo.ts:     localStorage del navegador (modo demo, sin configurar nada)
// El resto de la app no sabe cuál está usando.

export type NewOrderInput = {
  customerName: string;
  phone: string;
  delivery: Delivery;
  address: string;
  notes: string;
  paymentMethod: PaymentMethod;
  // Envío por zonas (solo con delivery "envio" y la tienda con zonas cargadas)
  zoneId?: string;
  locality?: string;
  deliveryDate?: string | null; // "2026-12-11"
  cart: { productId: string; variantId?: string; quantity: number }[];
};

/** Los datos de un pedido listos para guardar (sin número ni fechas: los pone el repo). */
export type OrderDraft = Omit<Order, "id" | "number" | "createdAt" | "updatedAt">;

export type ProductInput = Omit<Product, "id">;

export type AdminUser = { email: string; name?: string };

export interface Repo {
  mode: "firebase" | "demo";

  // ---------- Catálogo (público) ----------
  getSettings(): Promise<Settings>;
  listCategories(): Promise<Category[]>;
  /** Productos activos. Con all: true, también los ocultos (solo admin). */
  listProducts(options?: { all?: boolean }): Promise<Product[]>;
  getProductsByIds(ids: string[]): Promise<Product[]>;
  /**
   * Fotos EXTRA de un producto (de la 2ª en adelante; la principal está en `Product.image`).
   * Viven aparte (productImages/{id}) para no pasar el límite de 1 MB por documento. La tienda las lee solo al abrir la ficha.
   */
  getProductImages(productId: string): Promise<string[]>;
  /**
   * Lo mismo, pero EN VIVO: avisa cada vez que algo cambia (stock, precios, productos ocultos, tienda pausada…).
   * Devuelven la función para dejar de escuchar. `watchProducts` trae solo los productos activos.
   */
  watchSettings(callback: (settings: Settings) => void, onError?: (error: Error) => void): () => void;
  watchCategories(callback: (categories: Category[]) => void, onError?: (error: Error) => void): () => void;
  watchProducts(callback: (products: Product[]) => void, onError?: (error: Error) => void): () => void;

  // ---------- "Próximamente" ----------
  /** Un visitante deja su nombre y WhatsApp (solo dígitos, con 549) para que le avisen cuando abra la tienda. */
  addInterested(name: string, phone: string): Promise<void>;
  /** Panel: la lista de interesados, la última primero, en vivo. */
  watchInterested(callback: (list: Interested[]) => void, onError?: (error: Error) => void): () => void;
  deleteInterested(id: string): Promise<void>;

  // ---------- Pedido (público) ----------
  /**
   * Guarda el pedido y le asigna el próximo número (#1001, #1002...).
   * Si el pedido trae `stockApplied: true`, en la MISMA transacción descuenta el stock de cada producto:
   * si no alcanza, falla (con un mensaje claro) y no se crea nada.
   */
  insertOrder(draft: OrderDraft): Promise<Order>;

  // ---------- Sesión del panel ----------
  onAdminChange(callback: (user: AdminUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Manda el mail para elegir una contraseña nueva. En modo demo no manda nada y avisa. */
  resetPassword(email: string): Promise<void>;

  // ---------- Panel: pedidos ----------
  /** Escucha los últimos pedidos en vivo. Devuelve la función para dejar de escuchar. */
  watchOrders(callback: (orders: Order[]) => void, onError?: (error: Error) => void): () => void;
  watchOrder(id: string, callback: (order: Order | null) => void): () => void;
  listOrdersSince(from: Date): Promise<Order[]>;
  /**
   * Lo que necesita la pestaña Ventas desde una fecha: los pedidos hechos desde entonces, los COBRADOS
   * desde entonces (aunque se hayan hecho antes) y todos los que siguen sin cobrar, de cualquier fecha.
   */
  listOrdersForReport(from: Date): Promise<Order[]>;
  /** Cambia el estado y ajusta el stock (descuenta al confirmar, devuelve al cancelar). */
  setOrderStatus(id: string, status: OrderStatus): Promise<void>;
  /** deliveryDate: mueve el pedido a otro día de reparto ("2026-12-11"). */
  updateOrder(id: string, changes: { paid?: boolean; paymentMethod?: PaymentMethod; deliveryDate?: string }): Promise<void>;
  /**
   * Corrige el precio de cada línea (en el mismo orden que los productos del pedido) y el envío; recalcula el total.
   * Con `quantities` también cambia las cantidades y ajusta el stock por la diferencia (si el pedido lo retiene).
   */
  repriceOrder(id: string, unitPrices: (number | null)[], deliveryCost: number, quantities?: number[]): Promise<void>;

  // ---------- Panel: productos, categorías y ajustes ----------
  saveProduct(input: ProductInput, id?: string): Promise<string>;
  /** Guarda las fotos extra del producto (hasta 4). Una lista vacía borra el documento. */
  saveProductImages(productId: string, images: string[]): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  saveCategory(category: Category): Promise<void>;
  deleteCategory(slug: string): Promise<void>;
  saveSettings(changes: Partial<Settings>): Promise<void>;
  /** Limpieza antes de abrir: borra los productos de ejemplo (los del seed, por su link). Devuelve cuántos borró. */
  deleteSampleProducts(): Promise<number>;
  /** Limpieza antes de abrir: borra TODOS los pedidos y vuelve el contador a #1001. Devuelve cuántos borró. No toca el stock (la pantalla devuelve antes el de los pedidos que lo retienen). */
  deleteAllOrders(): Promise<number>;
  /** ¿Ya existe la configuración inicial (ajustes y contador de pedidos)? */
  isInitialized(): Promise<boolean>;
  /** Crea la configuración inicial. Con withSamples, carga además productos de ejemplo. */
  initialize(withSamples: boolean): Promise<void>;
}
