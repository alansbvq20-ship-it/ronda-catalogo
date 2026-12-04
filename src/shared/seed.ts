import type { Category, DeliveryZone, Product, Settings } from "./types";

// Datos de ejemplo. Se usan en MODO DEMO (sin Firebase configurado) y desde
// el panel podés cargarlos en Firebase con un botón (Ajustes > Cargar datos de ejemplo).

export const seedCategories: Category[] = [
  { slug: "mates", name: "Mates", sort: 1 },
  { slug: "yerbas", name: "Yerbas", sort: 2 },
  { slug: "bombillas", name: "Bombillas", sort: 3 },
  { slug: "termos", name: "Termos", sort: 4 },
  { slug: "accesorios", name: "Accesorios", sort: 5 },
];

export const seedProducts: Product[] = (
  [
  {
    slug: "mate-imperial-calabaza",
    name: "Mate imperial de calabaza",
    description:
      "Calabaza seleccionada forrada en cuero, con virola de alpaca cincelada a mano. El clásico para regalar o para darte el gusto.",
    price: 68000,
    category: "mates",
    image: null,
    stock: 6,
    featured: true,
  },
  {
    slug: "mate-camionero",
    name: "Mate camionero",
    description:
      "Boca ancha y virola lisa de acero. Ideal para la ronda larga: entra más yerba y se ceba cómodo.",
    price: 45000,
    category: "mates",
    image: null,
    stock: 10,
    featured: true,
  },
  {
    slug: "mate-torpedo",
    name: "Mate torpedo",
    description: "Forma alargada, base de cuero cosida y virola de acero. Liviano y fácil de llevar.",
    price: 32000,
    category: "mates",
    image: null,
    stock: 12,
    featured: false,
  },
  {
    slug: "mate-algarrobo",
    name: "Mate de algarrobo",
    description: "Tallado en madera de algarrobo. Hay que curarlo antes del primer uso.",
    price: 18500,
    category: "mates",
    image: null,
    stock: 15,
    featured: false,
  },
  {
    slug: "yerba-tradicional-1kg",
    name: "Yerba tradicional 1 kg",
    description: "Con palo, estacionamiento natural de 12 meses. Sabor intenso y duradero.",
    price: 7900,
    category: "yerbas",
    image: null,
    stock: 40,
    featured: true,
  },
  {
    slug: "yerba-suave-500g",
    name: "Yerba suave 500 g",
    description: "Molienda equilibrada y baja en polvo. Para los que recién arrancan.",
    price: 4300,
    category: "yerbas",
    image: null,
    stock: 30,
    featured: false,
  },
  {
    slug: "yerba-barbacua-500g",
    name: "Yerba barbacuá 500 g",
    description: "Secada con humo de leña. Sabor ahumado, profundo.",
    price: 6200,
    category: "yerbas",
    image: null,
    stock: 18,
    featured: false,
  },
  {
    slug: "yerba-serrana-500g",
    name: "Yerba con hierbas serranas 500 g",
    description: "Con peperina, menta y burrito. Fresca y aromática.",
    price: 5400,
    category: "yerbas",
    image: null,
    stock: 0, // sin stock, para ver cómo se muestra
    featured: false,
  },
  {
    slug: "bombilla-pico-de-loro-alpaca",
    name: "Bombilla pico de loro de alpaca",
    description: "Alpaca con detalles cincelados. Filtro desmontable para limpiarla fácil.",
    price: 28000,
    category: "bombillas",
    image: null,
    stock: 8,
    featured: true,
  },
  {
    slug: "bombilla-acero-resorte",
    name: "Bombilla de acero con resorte",
    description: "Acero inoxidable, filtro de resorte que no se tapa. Indestructible.",
    price: 9500,
    category: "bombillas",
    image: null,
    stock: 25,
    featured: false,
  },
  {
    slug: "termo-acero-1l",
    name: "Termo de acero 1 L",
    description: "Doble pared al vacío y pico cebador. Mantiene el agua caliente hasta 24 h.",
    price: 52000,
    category: "termos",
    image: null,
    stock: 7,
    featured: true,
  },
  {
    slug: "matera-cuero",
    name: "Matera de cuero",
    description: "Cuero vacuno con compartimentos para termo, mate y yerbera. Correa regulable.",
    price: 39000,
    category: "accesorios",
    image: null,
    stock: 5,
    featured: false,
  },
  {
    slug: "yerbera-azucarera",
    name: "Set yerbera y azucarera",
    description: "Latas con tapa hermética y pico vertedor.",
    price: 14000,
    category: "accesorios",
    image: null,
    stock: 14,
    featured: false,
  },
  {
    slug: "combo-regalo-ronda",
    name: "Combo regalo Ronda",
    subtitle: "Mate, bombilla, yerba y matera",
    description:
      "Mate imperial, bombilla de alpaca, yerba tradicional 1 kg y matera. Listo para regalar, con tarjeta.",
    price: 135000,
    category: "accesorios",
    image: null,
    stock: 3,
    featured: true,
  },
] as (Omit<Product, "id" | "active" | "subtitle" | "variantLabel" | "variants" | "oldPrice"> & { subtitle?: string })[]
).map((p) => ({ subtitle: "", variantLabel: "", variants: [], oldPrice: null, ...p, id: p.slug, active: true }));

/** Zonas con las que arranca la tienda (se pueden cambiar todas desde Tienda > Zonas de reparto). */
export const seedZones: DeliveryZone[] = [
  {
    id: "zona-sur",
    name: "Zona Sur",
    localities: ["Quilmes", "Bernal", "Quilmes Oeste", "Ezpeleta", "Berazategui", "Wilde"],
    days: [1, 4], // lunes y jueves
    cost: 0,
    freeFrom: 0,
    hours: "de 14 a 20 h",
    active: true,
  },
  {
    id: "capital-federal",
    name: "Capital Federal",
    localities: ["Capital Federal"],
    days: [3], // miércoles
    cost: 6500, // a definir: cambialo en Tienda > Zonas de reparto
    freeFrom: 0,
    hours: "de 14 a 20 h",
    active: true,
  },
];

export const seedSettings: Settings = {
  storeName: "Ronda",
  storeOpen: true,
  pausedUntil: null,
  pauses: [],
  closedMessage: "Estamos tomando un descanso. Volvemos pronto.",
  whatsappNumber: "5491100000000",
  deliveryCost: 6500,
  freeDeliveryFrom: 60000,
  pickupInfo: "Retiro sin cargo en Quilmes. Coordinamos día y horario por WhatsApp.",
  cashDiscount: 0,
  transferDiscount: 0,
  deliveryZones: seedZones,
  orderCutoffHour: 20,
  otherLocalityMode: "coordinar",
  otherLocalityCost: 0,
  defaultLocality: "Quilmes, Buenos Aires",
  announcement: "Envío gratis desde $60.000 · Pedí por WhatsApp",
  heroTitle: "Todo para tu ronda de mate",
  heroSubtitle: "Mates curados a mano, yerbas elegidas y accesorios que duran.",
  heroImage: null,
  logo: null,
  instagram: "",
  howToBuy: ["Elegí tus productos y sumalos a tu pedido.", "Completá tus datos y elegí cómo recibirlo.", "Enviá el pedido por WhatsApp y lo confirmamos con vos."],
  metaPixelId: "",
  googleAnalyticsId: "",
  comingSoon: true, // arranca activado: la tienda muestra "Muy pronto" hasta que el dueño la abra
  comingSoonText: "Estamos preparando todo para abrir. Dejanos tu WhatsApp y te avisamos primero.",
  faqs: [
    { q: "¿Cómo hago mi pedido?", a: "Sumás los productos a tu pedido, completás tus datos y tocás enviar. Se abre WhatsApp con el detalle listo para mandar." },
    { q: "¿Cuándo queda confirmado?", a: "El pedido queda confirmado cuando te respondemos por WhatsApp. Ahí también coordinamos el pago y la entrega." },
  ],
};
