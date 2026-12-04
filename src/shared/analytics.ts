// Medición para publicidad: Meta Pixel y Google Analytics. Funciones puras (el código que carga los scripts está en src/tienda/analytics.ts).

/** Eventos que registra la tienda. */
export type TrackEvent =
  | { type: "view_product"; id: string; name: string; price: number | null; category: string }
  | { type: "add_to_cart"; id: string; name: string; price: number | null; quantity: number }
  | { type: "order_sent"; number: number; total: number }
  | { type: "lead" }; // dejó su WhatsApp en "Próximamente"

/** ID de Meta Pixel: solo dígitos (15 o 16 normalmente). Devuelve "" si no es válido o está vacío. */
export function cleanPixelId(text: string | undefined | null): string {
  const id = (text ?? "").trim();
  return /^\d{8,20}$/.test(id) ? id : "";
}

/** ID de Google Analytics 4: "G-XXXXXXXXXX". Devuelve "" si no es válido o está vacío. */
export function cleanGaId(text: string | undefined | null): string {
  const id = (text ?? "").trim().toUpperCase();
  return /^G-[A-Z0-9]{4,15}$/.test(id) ? id : "";
}

/** Cómo se llama cada evento en Meta Pixel y qué datos lleva (fbq("track", nombre, datos)). */
export function metaEvent(e: TrackEvent): { name: string; data: Record<string, unknown> } {
  switch (e.type) {
    case "view_product":
      return { name: "ViewContent", data: { content_ids: [e.id], content_name: e.name, content_category: e.category, content_type: "product", ...money(e.price) } };
    case "add_to_cart":
      return { name: "AddToCart", data: { content_ids: [e.id], content_name: e.name, content_type: "product", ...money(e.price === null ? null : e.price * e.quantity) } };
    case "order_sent":
      // Pedido enviado = "Purchase" para que Meta pueda optimizar los anuncios hacia pedidos (el cobro se coordina por WhatsApp).
      return { name: "Purchase", data: { value: e.total, currency: "ARS", order_id: String(e.number) } };
    case "lead":
      return { name: "Lead", data: {} };
  }
}

/** Lo mismo para Google Analytics 4 (gtag("event", nombre, datos)). */
export function gaEvent(e: TrackEvent): { name: string; data: Record<string, unknown> } {
  switch (e.type) {
    case "view_product":
      return { name: "view_item", data: { currency: "ARS", ...money(e.price), items: [{ item_id: e.id, item_name: e.name, item_category: e.category, price: e.price ?? 0 }] } };
    case "add_to_cart":
      return {
        name: "add_to_cart",
        data: { currency: "ARS", ...money(e.price === null ? null : e.price * e.quantity), items: [{ item_id: e.id, item_name: e.name, price: e.price ?? 0, quantity: e.quantity }] },
      };
    case "order_sent":
      return { name: "purchase", data: { transaction_id: String(e.number), value: e.total, currency: "ARS" } };
    case "lead":
      return { name: "generate_lead", data: {} };
  }
}

/** Con precio "a consultar" (null) no se manda importe. */
function money(value: number | null): { value?: number; currency?: string } {
  return value === null ? {} : { value, currency: "ARS" };
}
