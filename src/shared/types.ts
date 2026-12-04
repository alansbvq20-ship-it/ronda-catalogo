// Tipos compartidos por toda la app (catálogo y panel).

export type Category = {
  slug: string; // "mates" (va en la URL)
  name: string; // "Mates"
  sort: number; // orden en el que se muestran
};

/** Una opción de un producto (ej. "Negro"). Cada una puede tener precio, stock y foto propios. */
export type Variant = {
  id: string; // estable: los pedidos lo guardan (no cambia si renombrás la opción)
  name: string; // "Negro", "500 g"
  price: number | null; // null = usa el precio del producto
  stock: number | null; // null = no controlo el stock de esta opción
  photo: number | null; // posición de la foto del producto (0 = principal); null = sin foto propia
};

export type Product = {
  id: string;
  slug: string; // /productos/mate-imperial
  name: string;
  subtitle: string; // opcional, va debajo del nombre (ej. combos: "Malbec para compartir"); "" = sin subtítulo
  description: string;
  price: number | null; // en pesos, sin centavos; null = "a consultar" (se completa después en el pedido)
  oldPrice: number | null; // "precio anterior" (tachado): si es mayor que el precio, el producto está en oferta
  category: string; // slug de la categoría
  image: string | null; // foto comprimida (data URL) o null = se dibuja una ilustración
  stock: number | null; // null = no controlo stock
  featured: boolean; // aparece primero
  active: boolean; // false = oculto en el catálogo
  variantLabel: string; // "Color", "Tamaño": cómo se llama la elección (solo si hay variantes)
  variants: Variant[]; // [] = producto sin variantes. Con variantes, el stock y (si lo tienen) el precio son de cada una
};

/** Fotos por producto: la 1ª (principal) va en el producto; las otras, en productImages/{id}. */
export const MAX_PRODUCT_PHOTOS = 5;

/**
 * Una zona de reparto: localidades que se visitan ciertos días de la semana, con su costo de envío.
 * Los días son ISO: 1 = lunes … 7 = domingo.
 */
export type DeliveryZone = {
  id: string; // estable: los pedidos lo guardan
  name: string; // "Zona Sur"
  localities: string[]; // ["Quilmes", "Bernal", ...]
  days: number[]; // días de reparto (1 a 7)
  cost: number; // envío en pesos; 0 = gratis
  freeFrom: number; // gratis desde este monto; 0 = nunca
  hours: string; // horario aproximado, texto libre: "de 14 a 20 h"
  active: boolean;
};

/** Una pausa programada: la tienda se pausa sola en `start` y se reabre sola en `end` (fechas ISO). */
export type StorePause = { start: string; end: string };

export type Settings = {
  storeName: string;
  storeOpen: boolean; // false = pausada ahora (ver store-hours.ts: storeStatus decide si está abierta de verdad)
  pausedUntil: string | null; // "se reabre el" de la pausa manual (fecha ISO); null = hasta que la reabras a mano
  pauses: StorePause[]; // pausas programadas (hasta 5)
  closedMessage: string; // mensaje para el cliente mientras está pausada
  whatsappNumber: string; // con código de país, sin + ni espacios: 5491123456789
  deliveryCost: number; // 0 = gratis o a coordinar
  freeDeliveryFrom: number; // 0 = nunca
  pickupInfo: string; // "Retiro en Quilmes centro, de 10 a 18 h"
  // ---- Zonas de reparto (Tienda > Zonas de reparto). Sin zonas guardadas, el envío es el fijo de arriba ----
  cashDiscount: number; // % de descuento por pagar en efectivo (0 = ninguno)
  transferDiscount: number; // % de descuento por pagar por transferencia (0 = ninguno)
  deliveryZones: DeliveryZone[]; // hasta 6
  orderCutoffHour: number; // pedidos hasta esta hora (0 a 23) del día anterior al reparto
  otherLocalityMode: "coordinar" | "fijo"; // "Otra localidad": a coordinar por WhatsApp o costo fijo
  otherLocalityCost: number; // el costo fijo (solo con modo "fijo")
  defaultLocality: string; // "Quilmes, Buenos Aires": se agrega a las direcciones de los pedidos para "Cómo llegar"
  // ---- Portada (se edita en Ajustes > Portada) ----
  announcement: string; // barra de arriba: "Envío gratis desde $60.000"
  heroTitle: string;
  heroSubtitle: string;
  heroImage: string | null; // foto de portada (data URL) o null = ilustración
  logo: string | null; // logo cuadrado (data URL) o null = nombre en texto
  instagram: string; // usuario, sin @
  // ---- Confianza (se edita en Ajustes > Cómo comprar y preguntas) ----
  howToBuy: string[]; // pasos de "Cómo comprar" (hasta 5)
  faqs: Faq[]; // preguntas frecuentes (hasta 10)
  // ---- Modo "Próximamente" (Tienda > Próximamente): la tienda muestra solo un formulario para avisar cuando abra ----
  comingSoon: boolean;
  // ---- Medición (Ajustes > Medición): vacío = no se carga nada ----
  metaPixelId: string; // ID de Meta Pixel (solo dígitos)
  googleAnalyticsId: string; // ID de Google Analytics 4 ("G-XXXXXXXXXX")
  comingSoonText: string;
};

/** Alguien que dejó su WhatsApp en la pantalla "Próximamente" (colección "interesados", solo la lee el admin). */
export type Interested = { id: string; name: string; phone: string; createdAt: string };

export type Faq = { q: string; a: string };

export type Delivery = "retiro" | "envio";
export type PaymentMethod = "efectivo" | "transferencia" | "mercadopago";
/** De dónde viene el pedido: del catálogo (lo hizo el cliente) o particular (lo cargó el dueño a mano). */
export type OrderSource = "catalogo" | "particular";
export type OrderStatus = "nuevo" | "confirmado" | "preparado" | "entregado" | "cancelado";

export const PAYMENT_METHODS: PaymentMethod[] = ["efectivo", "transferencia", "mercadopago"];
export const ORDER_STATUSES: OrderStatus[] = ["nuevo", "confirmado", "preparado", "entregado", "cancelado"];

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  mercadopago: "Mercado Pago",
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  nuevo: "Por confirmar",
  confirmado: "Confirmado",
  preparado: "Preparado",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

export type OrderItem = {
  productId: string;
  name: string; // copiamos nombre, categoría y precio del momento:
  category: string; // si después editás el producto, el pedido no cambia
  unitPrice: number | null; // null = precio a consultar (se completa con EDITAR PRECIOS)
  quantity: number;
  variantId?: string; // opción elegida (los pedidos viejos y los productos sin variantes no la tienen)
  variant?: string; // nombre de la opción en ese momento: "Negro"
};

export type Order = {
  id: string;
  number: number; // #1001, #1002...
  createdAt: string; // fecha ISO
  updatedAt: string;
  customerName: string;
  phone: string;
  delivery: Delivery;
  address: string;
  notes: string;
  paymentMethod: PaymentMethod;
  // Envío por zonas (los pedidos viejos, los de retiro y los de antes de las zonas no lo tienen)
  zoneId?: string; // id de la zona, o "otra" (otra localidad)
  zoneName?: string; // nombre de la zona en ese momento
  locality?: string; // "Bernal"
  deliveryDate?: string | null; // día de entrega "2026-12-11" (hora de Argentina); null/ausente = a coordinar
  deliveryHours?: string; // "de 14 a 20 h"
  source: OrderSource; // los pedidos viejos no lo tienen: se leen como "catalogo"
  status: OrderStatus;
  paid: boolean;
  paidAt: string | null;
  subtotal: number;
  discount?: number; // descuento por forma de pago, en pesos (los pedidos viejos no lo tienen = 0)
  discountPercent?: number; // el % con el que se calculó
  deliveryCost: number;
  total: number; // subtotal - descuento + envío
  stockApplied: boolean; // uso interno: ¿ya se descontó el stock?
  items: OrderItem[];
};

/** Lo que guarda el carrito en el navegador. */
export type CartItem = {
  productId: string;
  slug: string;
  name: string;
  price: number | null; // solo para mostrar (null = a consultar): el servidor recalcula siempre
  category: string;
  image: string | null;
  quantity: number;
  variantId: string; // "" = producto sin variantes
  variant: string; // nombre de la opción, para mostrar
};

/** Clave de una línea del carrito: el mismo producto en dos variantes son dos líneas. */
export const lineKey = (i: { productId: string; variantId?: string }) => `${i.productId}|${i.variantId ?? ""}`;
