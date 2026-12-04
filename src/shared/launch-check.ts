// "Antes de abrir": revisa que no queden datos de ejemplo ni textos inventados. Funciones puras.

import { seedProducts, seedSettings } from "./seed";
import type { Product, Settings } from "./types";

/** Los links (slug) de los productos de ejemplo. */
export const SAMPLE_SLUGS: ReadonlySet<string> = new Set(seedProducts.map((p) => p.slug));

/** Número de WhatsApp de relleno que trae la tienda al empezar. */
export const PLACEHOLDER_WHATSAPP = seedSettings.whatsappNumber;

export const isSampleProduct = (p: Pick<Product, "slug">) => SAMPLE_SLUGS.has(p.slug);

export type CheckItem = { id: string; ok: boolean; text: string };

/** La lista de pendientes antes de abrir la tienda (ok = ya está resuelto). */
export function launchChecklist(input: { settings: Settings; products: Pick<Product, "slug">[]; orderCount: number }): CheckItem[] {
  const { settings, products, orderCount } = input;
  const samples = products.filter(isSampleProduct).length;
  return [
    {
      id: "whatsapp",
      ok: settings.whatsappNumber.length >= 10 && settings.whatsappNumber !== PLACEHOLDER_WHATSAPP,
      text: "Cargá tu número de WhatsApp real (Ajustes > Datos de la tienda).",
    },
    {
      id: "textos",
      ok: settings.announcement !== seedSettings.announcement && settings.pickupInfo !== seedSettings.pickupInfo,
      text: "Revisá el aviso de arriba y la info de retiro: todavía tienen el texto de ejemplo (Ajustes).",
    },
    { id: "instagram", ok: settings.instagram.trim() !== "", text: "Cargá tu Instagram para que aparezca en la tienda (Ajustes)." },
    { id: "zonas", ok: settings.deliveryZones.length > 0, text: "Guardá tus zonas de reparto con sus costos (Tienda > Zonas de reparto)." },
    { id: "productos", ok: samples === 0, text: samples === 0 ? "No quedan productos de ejemplo." : `Hay ${samples} productos de ejemplo para borrar.` },
    { id: "pedidos", ok: orderCount === 0, text: orderCount === 0 ? "No hay pedidos de prueba." : `Hay ${orderCount} pedidos cargados: si son de prueba, borralos.` },
  ];
}
