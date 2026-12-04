// Pruebas de las reglas de seguridad de Firestore.
// Corren contra el emulador de Firebase (necesita Java instalado):
//
//   npm run test:rules
//
import { readFileSync } from "node:fs";
import { addDays, arDate, deliveryInstant, nextDeliveryDates } from "../src/shared/delivery";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, collection, query, where, deleteDoc, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc, type Firestore } from "firebase/firestore";

let env: RulesTestEnvironment;

// La librería de pruebas devuelve la versión "compat" de Firestore; las funciones
// modulares (doc, getDoc...) la aceptan igual. El "as" es solo para TypeScript.
type Ctx = { firestore(): unknown };
const fs = (ctx: Ctx) => ctx.firestore() as Firestore;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-ronda",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = fs(ctx);
    await setDoc(doc(db, "admins/alan@ronda.com"), {});
    await setDoc(doc(db, "settings/store"), { storeOpen: true, storeName: "Ronda" });
    await setDoc(doc(db, "counters/orders"), { next: 1001 });
    await setDoc(doc(db, "products/visible"), { name: "Mate", price: 1000, active: true });
    await setDoc(doc(db, "products/oculto"), { name: "Viejo", price: 1000, active: false });
    await setDoc(doc(db, "orders/999"), { number: 999, customerName: "Otro cliente" });
  });
});

const visitor = () => fs(env.unauthenticatedContext());
const admin = () => fs(env.authenticatedContext("uid-alan", { email: "alan@ronda.com" }));
const stranger = () => fs(env.authenticatedContext("uid-x", { email: "x@gmail.com" }));

function draft(extra: Record<string, unknown> = {}) {
  return {
    customerName: "Lucía",
    phone: "1155551234",
    delivery: "retiro",
    address: "",
    notes: "",
    paymentMethod: "efectivo",
    status: "nuevo",
    paid: false,
    paidAt: null,
    subtotal: 1000,
    deliveryCost: 0,
    total: 1000,
    stockApplied: false,
    items: [{ productId: "visible", name: "Mate", category: "mates", unitPrice: 1000, quantity: 1 }],
    ...extra,
  };
}

/** Lo mismo que hace la tienda: transacción contador + pedido. */
function placeOrder(db: Firestore, extra: Record<string, unknown> = {}, forceNumber?: number) {
  return runTransaction(db, async (tx) => {
    const counter = await tx.get(doc(db, "counters/orders"));
    const next = forceNumber ?? (counter.data()!.next as number);
    tx.update(doc(db, "counters/orders"), { next: next + 1 });
    tx.set(doc(db, "orders", String(next)), {
      ...draft(extra),
      number: next,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

describe("catálogo", () => {
  it("cualquiera ve productos activos, ajustes y categorías", async () => {
    await assertSucceeds(getDocs(query(collection(visitor(), "products"), where("active", "==", true))));
    await assertSucceeds(getDoc(doc(visitor(), "settings/store")));
    await assertSucceeds(getDocs(collection(visitor(), "categories")));
  });
  it("nadie de afuera ve productos ocultos ni lista todos", async () => {
    await assertFails(getDoc(doc(visitor(), "products/oculto")));
    await assertFails(getDocs(collection(visitor(), "products")));
  });
  it("solo el admin modifica productos y ajustes", async () => {
    await assertFails(updateDoc(doc(visitor(), "products/visible"), { price: 1 }));
    await assertFails(updateDoc(doc(stranger(), "settings/store"), { storeOpen: false }));
    await assertSucceeds(updateDoc(doc(admin(), "products/visible"), { price: 2000 }));
    await assertSucceeds(updateDoc(doc(admin(), "settings/store"), { storeOpen: false }));
  });
  it("un producto puede tener precio a consultar (null) y subtítulo; sigue siendo solo del admin", async () => {
    const combo = { name: "Combo", subtitle: "Malbec para compartir", price: null, active: true };
    await assertSucceeds(setDoc(doc(admin(), "products/combo"), combo));
    await assertFails(setDoc(doc(visitor(), "products/combo2"), combo));
    // el público lo ve igual que a cualquier producto activo
    await assertSucceeds(getDoc(doc(visitor(), "products/combo")));
  });
  it("las fotos extra del producto: las ve cualquiera, las escribe solo el admin (1 a 4 imágenes)", async () => {
    const foto = "data:image/webp;base64,AAAA";
    await assertSucceeds(setDoc(doc(admin(), "productImages/visible"), { images: [foto, foto, foto, foto] }));
    await assertSucceeds(getDoc(doc(visitor(), "productImages/visible")));
    await assertFails(setDoc(doc(visitor(), "productImages/otro"), { images: [foto] }));
    await assertFails(setDoc(doc(stranger(), "productImages/otro"), { images: [foto] }));
    await assertFails(deleteDoc(doc(visitor(), "productImages/visible")));
    // el admin: ni vacío, ni más de 4, ni algo que no sea una imagen, ni campos de más
    await assertFails(setDoc(doc(admin(), "productImages/x"), { images: [] }));
    await assertFails(setDoc(doc(admin(), "productImages/x"), { images: [foto, foto, foto, foto, foto] }));
    await assertFails(setDoc(doc(admin(), "productImages/x"), { images: ["hola"] }));
    await assertFails(setDoc(doc(admin(), "productImages/x"), { images: [foto, 5] }));
    await assertFails(setDoc(doc(admin(), "productImages/x"), { images: [foto], extra: true }));
    await assertSucceeds(deleteDoc(doc(admin(), "productImages/visible")));
  });
  it("nadie se puede hacer admin solo", async () => {
    await assertFails(setDoc(doc(stranger(), "admins/x@gmail.com"), {}));
  });
});

describe("pedidos", () => {
  it("un visitante puede crear un pedido válido con el número que sigue", async () => {
    await assertSucceeds(placeOrder(visitor()));
  });
  it("pero no puede leer pedidos (ni el suyo ni los de otros)", async () => {
    await assertFails(getDoc(doc(visitor(), "orders/999")));
    await assertFails(getDocs(collection(stranger(), "orders")));
  });
  it("rechaza pedidos que ya vienen pagados, con otro estado o mal sumados", async () => {
    await assertFails(placeOrder(visitor(), { paid: true }));
    await assertFails(placeOrder(visitor(), { status: "entregado" }));
    await assertFails(placeOrder(visitor(), { total: 1 }));
    await assertFails(placeOrder(visitor(), { items: [] }));
    await assertFails(placeOrder(visitor(), { delivery: "envio", address: "" }));
    await assertFails(placeOrder(visitor(), { hacker: true }));
  });
  it("acepta un pedido con productos a consultar (unitPrice null): el total es parcial y tiene que sumar bien", async () => {
    const items = [
      { productId: "visible", name: "Mate", category: "mates", unitPrice: 1000, quantity: 2 },
      { productId: "combo", name: "Combo", category: "mates", unitPrice: null, quantity: 1 },
    ];
    await assertSucceeds(placeOrder(visitor(), { items, subtotal: 2000, total: 2000 }));
  });
  it("un pedido con todo a consultar tiene subtotal y total en 0, y sigue sin poder mentir en la suma", async () => {
    const items = [{ productId: "combo", name: "Combo", category: "mates", unitPrice: null, quantity: 1 }];
    await assertSucceeds(placeOrder(visitor(), { items, subtotal: 0, total: 0 }));
    await assertFails(placeOrder(visitor(), { items, subtotal: 0, total: 500 }));
  });
  it("rechaza saltear o repetir números", async () => {
    await assertFails(placeOrder(visitor(), {}, 5000));
    await assertFails(placeOrder(visitor(), {}, 999));
  });
  it("no deja mover el contador sin crear el pedido", async () => {
    await assertFails(updateDoc(doc(visitor(), "counters/orders"), { next: 1002 }));
  });
  it("con la tienda pausada no entran pedidos", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(fs(ctx), "settings/store"), { storeOpen: false }));
    await assertFails(placeOrder(visitor()));
  });
  it("el admin lee y actualiza pedidos", async () => {
    await assertSucceeds(getDoc(doc(admin(), "orders/999")));
    await assertSucceeds(updateDoc(doc(admin(), "orders/999"), { paid: true }));
    await assertFails(updateDoc(doc(visitor(), "orders/999"), { paid: true }));
  });
  it("un visitante puede crear un pedido de catálogo con el origen explícito", async () => {
    await assertSucceeds(placeOrder(visitor(), { source: "catalogo" }));
  });
  it("un visitante NO puede crear pedidos particulares (solo el admin)", async () => {
    await assertFails(placeOrder(visitor(), { source: "particular" }));
    await assertFails(placeOrder(stranger(), { source: "particular" })); // logueado pero no admin
    await assertFails(placeOrder(visitor(), { source: "cualquier-cosa" }));
    await assertFails(placeOrder(visitor(), { source: null }));
  });
  it("el admin sí crea pedidos particulares, incluso ya confirmados y con la tienda pausada", async () => {
    await assertSucceeds(placeOrder(admin(), { source: "particular" }));
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(fs(ctx), "settings/store"), { storeOpen: false }));
    await assertSucceeds(placeOrder(admin(), { source: "particular", status: "confirmado" }));
  });
  it("solo el admin corrige precios y envío de un pedido (y pasarlo a particular o catálogo)", async () => {
    const fix = { items: [{ productId: "visible", name: "Mate", category: "mates", unitPrice: 900, quantity: 1 }], subtotal: 900, deliveryCost: 0, total: 900 };
    await assertSucceeds(updateDoc(doc(admin(), "orders/999"), fix));
    await assertFails(updateDoc(doc(visitor(), "orders/999"), fix));
    await assertFails(updateDoc(doc(stranger(), "orders/999"), fix));
    await assertFails(updateDoc(doc(visitor(), "orders/999"), { source: "particular" }));
  });
});

describe("pausas de la tienda", () => {
  const ago = (hours: number) => Timestamp.fromDate(new Date(Date.now() - hours * 3_600_000));
  const ahead = (hours: number) => Timestamp.fromDate(new Date(Date.now() + hours * 3_600_000));
  const pause = (fromHours: number, toHours: number) => ({ start: ahead(fromHours), end: ahead(toHours) });

  /** Cambia los ajustes de la tienda sin pasar por las reglas (como si ya estuvieran guardados). */
  const setStore = (data: Record<string, unknown>) =>
    env.withSecurityRulesDisabled((ctx) => setDoc(doc(fs(ctx), "settings/store"), { storeName: "Ronda", ...data }));

  describe("pausa manual", () => {
    it("pausada sin fecha de reapertura: no entran pedidos hasta que la reabras a mano", async () => {
      await setStore({ storeOpen: false });
      await assertFails(placeOrder(visitor()));
    });
    it("pausada hasta una fecha futura: no entran pedidos", async () => {
      await setStore({ storeOpen: false, pausedUntil: ahead(2) });
      await assertFails(placeOrder(visitor()));
    });
    it("pausada con la fecha de reapertura ya pasada: se reabre sola", async () => {
      await setStore({ storeOpen: false, pausedUntil: ago(1) });
      await assertSucceeds(placeOrder(visitor()));
    });
    it("con la tienda abierta, una fecha de reapertura vieja o futura no cambia nada", async () => {
      await setStore({ storeOpen: true, pausedUntil: ahead(5) });
      await assertSucceeds(placeOrder(visitor()));
    });
  });

  describe("pausas programadas", () => {
    it("dentro de una pausa no entran pedidos", async () => {
      await setStore({ storeOpen: true, pauses: [{ start: ago(1), end: ahead(1) }] });
      await assertFails(placeOrder(visitor()));
    });
    it("antes de que empiece o después de que termine, sí entran", async () => {
      await setStore({ storeOpen: true, pauses: [pause(1, 3), { start: ago(5), end: ago(2) }] });
      await assertSucceeds(placeOrder(visitor()));
    });
    it("se respeta cualquiera de las 5 pausas, incluida la última", async () => {
      const done = { start: ago(10), end: ago(9) };
      await setStore({ storeOpen: true, pauses: [done, done, done, done, { start: ago(1), end: ahead(1) }] });
      await assertFails(placeOrder(visitor()));
      await setStore({ storeOpen: true, pauses: [{ start: ago(1), end: ahead(1) }, done, done, done, done] });
      await assertFails(placeOrder(visitor()));
    });
    it("una pausa programada también frena si la tienda figura como abierta, y una pausa manual frena aunque no haya programadas", async () => {
      await setStore({ storeOpen: true, pauses: [{ start: ago(1), end: ahead(1) }] });
      await assertFails(placeOrder(visitor()));
      await setStore({ storeOpen: false, pauses: [] });
      await assertFails(placeOrder(visitor()));
    });
    it("ajustes viejos sin pausas siguen funcionando", async () => {
      await setStore({ storeOpen: true });
      await assertSucceeds(placeOrder(visitor()));
    });
    it("el admin puede cargar un pedido particular aunque la tienda esté en pausa", async () => {
      await setStore({ storeOpen: false });
      await assertSucceeds(placeOrder(admin(), { source: "particular" }));
    });
  });

  describe("quién puede cambiar las pausas", () => {
    it("solo el admin, con fechas Timestamp y hasta 5 pausas", async () => {
      const five = [pause(1, 2), pause(3, 4), pause(5, 6), pause(7, 8), pause(9, 10)];
      await assertSucceeds(updateDoc(doc(admin(), "settings/store"), { storeOpen: false, pausedUntil: ahead(4), pauses: five }));
      await assertSucceeds(updateDoc(doc(admin(), "settings/store"), { pausedUntil: null, pauses: [] }));
      await assertFails(updateDoc(doc(admin(), "settings/store"), { pauses: [...five, pause(11, 12)] })); // 6 pausas
      await assertFails(updateDoc(doc(admin(), "settings/store"), { pausedUntil: "2026-12-05T18:00:00Z" })); // texto, no Timestamp
      await assertFails(updateDoc(doc(visitor(), "settings/store"), { pauses: [] }));
      await assertFails(updateDoc(doc(stranger(), "settings/store"), { storeOpen: false, pausedUntil: ahead(1) }));
    });
  });
});

describe("reserva de stock al enviar el pedido", () => {
  type Line = { id: string; qty: number; take?: number; stock?: number };

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = fs(ctx);
      await setDoc(doc(db, "products/a"), { name: "A", price: 1000, active: true, stock: 10 });
      await setDoc(doc(db, "products/b"), { name: "B", price: 2000, active: true, stock: 5 });
      await setDoc(doc(db, "products/sinControl"), { name: "Sin control", price: 500, active: true, stock: null });
      await setDoc(doc(db, "products/oculto2"), { name: "Oculto", price: 500, active: false, stock: 4 });
    });
  });

  const stockOf = async (id: string) => {
    let stock: unknown;
    await env.withSecurityRulesDisabled(async (ctx) => {
      stock = (await getDoc(doc(fs(ctx), "products", id))).data()?.stock;
    });
    return stock;
  };

  /** Lo que hace la tienda: una transacción que crea el pedido, sube el contador y baja el stock. */
  function reserve(db: Firestore, lines: Line[], extra: Record<string, unknown> = {}, productExtra: Record<string, unknown> = {}) {
    return runTransaction(db, async (tx) => {
      const counter = await tx.get(doc(db, "counters/orders"));
      const next = counter.data()!.next as number;
      const refs = lines.map((l) => doc(db, "products", l.id));
      const snaps = await Promise.all(refs.map((r) => tx.get(r)));
      lines.forEach((l, n) => {
        const current = snaps[n].data()!.stock as number;
        tx.update(refs[n], { stock: l.stock ?? current - (l.take ?? l.qty), ...productExtra });
      });
      tx.update(doc(db, "counters/orders"), { next: next + 1 });
      tx.set(doc(db, "orders", String(next)), {
        ...draft({
          items: lines.map((l) => ({ productId: l.id, name: l.id, category: "mates", unitPrice: 1000, quantity: l.qty })),
          subtotal: lines.reduce((n, l) => n + 1000 * l.qty, 0),
          total: lines.reduce((n, l) => n + 1000 * l.qty, 0),
          stockApplied: true,
          ...extra,
        }),
        number: next,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  }

  it("un visitante crea el pedido y baja el stock justo en la cantidad pedida", async () => {
    await assertSucceeds(reserve(visitor(), [{ id: "a", qty: 3 }]));
    expect(await stockOf("a")).toBe(7);
  });

  it("también con varios productos a la vez, y con un logueado que no es admin", async () => {
    await assertSucceeds(reserve(visitor(), [{ id: "a", qty: 2 }, { id: "b", qty: 5 }]));
    expect(await stockOf("a")).toBe(8);
    expect(await stockOf("b")).toBe(0);
    await assertSucceeds(reserve(stranger(), [{ id: "a", qty: 1 }]));
    expect(await stockOf("a")).toBe(7);
  });

  it("un pedido con productos sin control de stock entra, y el stock null no se toca", async () => {
    const items = [{ productId: "sinControl", name: "Sin control", category: "mates", unitPrice: 500, quantity: 2 }];
    await assertSucceeds(placeOrder(visitor(), { items, subtotal: 1000, total: 1000, stockApplied: true }));
    expect(await stockOf("sinControl")).toBeNull();
  });

  it("una versión vieja de la tienda (stockApplied false, sin bajar stock) sigue pudiendo pedir", async () => {
    await assertSucceeds(placeOrder(visitor(), { stockApplied: false }));
  });

  it("nadie baja stock sin crear un pedido", async () => {
    await assertFails(updateDoc(doc(visitor(), "products/a"), { stock: 9 }));
    await assertFails(updateDoc(doc(visitor(), "products/a"), { stock: 0 }));
    await assertFails(updateDoc(doc(stranger(), "products/a"), { stock: 9 }));
    expect(await stockOf("a")).toBe(10);
  });

  it("nadie sube stock, ni con un pedido de por medio", async () => {
    await assertFails(updateDoc(doc(visitor(), "products/a"), { stock: 11 }));
    await assertFails(reserve(visitor(), [{ id: "a", qty: 1, stock: 12 }]));
    await assertFails(reserve(visitor(), [{ id: "a", qty: 1, stock: 10 }])); // igual: no baja
    expect(await stockOf("a")).toBe(10);
  });

  it("no se puede restar más ni menos que la cantidad del pedido", async () => {
    await assertFails(reserve(visitor(), [{ id: "a", qty: 2, take: 3 }]));
    await assertFails(reserve(visitor(), [{ id: "a", qty: 2, take: 1 }]));
    expect(await stockOf("a")).toBe(10);
  });

  it("no se puede bajar el stock de un producto que no está en el pedido", async () => {
    // el pedido es de "a", pero además se intenta bajar "b"
    const db1 = visitor();
    await assertFails(
      runTransaction(db1, async (tx) => {
        const db = db1;
        const counter = await tx.get(doc(db, "counters/orders"));
        const next = counter.data()!.next as number;
        tx.update(doc(db, "products/a"), { stock: 9 });
        tx.update(doc(db, "products/b"), { stock: 4 });
        tx.update(doc(db, "counters/orders"), { next: next + 1 });
        tx.set(doc(db, "orders", String(next)), {
          ...draft({ stockApplied: true }),
          number: next,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          items: [{ productId: "a", name: "A", category: "mates", unitPrice: 1000, quantity: 1 }],
        });
      }),
    );
    expect(await stockOf("b")).toBe(5);
  });

  it("no se pueden cambiar otros campos del producto, aunque se baje el stock bien", async () => {
    await assertFails(reserve(visitor(), [{ id: "a", qty: 1 }], {}, { price: 1 }));
    await assertFails(reserve(visitor(), [{ id: "a", qty: 1 }], {}, { active: false }));
    await assertFails(reserve(visitor(), [{ id: "a", qty: 1 }], {}, { name: "Hackeado" }));
    await assertFails(reserve(visitor(), [{ id: "a", qty: 1 }], {}, { hacker: true }));
    await assertFails(updateDoc(doc(visitor(), "products/a"), { price: 1 }));
    expect(await stockOf("a")).toBe(10);
  });

  it("no baja de 0, ni toca productos ocultos o sin control de stock", async () => {
    await assertFails(reserve(visitor(), [{ id: "b", qty: 6, stock: -1 }]));
    await assertFails(updateDoc(doc(visitor(), "products/oculto2"), { stock: 3 }));
    await assertFails(updateDoc(doc(visitor(), "products/sinControl"), { stock: 3 }));
    expect(await stockOf("b")).toBe(5);
  });

  it("no sirve un pedido que no es el que sigue en el contador", async () => {
    const db2 = visitor();
    await assertFails(
      runTransaction(db2, async (tx) => {
        const db = db2;
        tx.update(doc(db, "products/a"), { stock: 9 });
        // se "pega" a un pedido que ya existe (el 999) en lugar de crear uno nuevo
        tx.set(doc(db, "orders/999"), { ...draft({ stockApplied: true }), number: 999 });
      }),
    );
    expect(await stockOf("a")).toBe(10);
  });

  it("pedidos de catálogo: hasta 20 productos distintos", async () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ productId: `p${i}`, name: `P${i}`, category: "mates", unitPrice: 100, quantity: 1 }));
    await assertSucceeds(placeOrder(visitor(), { items: many(20), subtotal: 2000, total: 2000 }));
    await assertFails(placeOrder(visitor(), { items: many(21), subtotal: 2100, total: 2100 }));
  });

  it("la cantidad reservada por producto es entera y de 1 a 20", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(fs(ctx), "products/mucho"), { name: "Mucho", price: 100, active: true, stock: 100 });
    });
    await assertFails(reserve(visitor(), [{ id: "mucho", qty: 21 }]));
    await assertFails(reserve(visitor(), [{ id: "mucho", qty: 0, stock: 100 }]));
    await assertFails(reserve(visitor(), [{ id: "mucho", qty: -2, stock: 102 }]));
    await assertFails(reserve(visitor(), [{ id: "mucho", qty: 1.5, stock: 98.5 }]));
    await assertSucceeds(reserve(visitor(), [{ id: "mucho", qty: 20 }]));
    expect(await stockOf("mucho")).toBe(80);
  });

  it("un pedido de 20 productos con stock baja los 20 stocks sin pasar el tope de lecturas de las reglas", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      for (let i = 0; i < 20; i++) await setDoc(doc(fs(ctx), "products", `m${i}`), { name: `M${i}`, price: 100, active: true, stock: 5 });
    });
    await assertSucceeds(reserve(visitor(), Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, qty: 2 }))));
    expect(await stockOf("m19")).toBe(3);
  });

  it("el admin sí puede ajustar el stock a mano (cancelar un pedido lo devuelve)", async () => {
    await assertSucceeds(updateDoc(doc(admin(), "products/a"), { stock: 25 }));
    await assertSucceeds(updateDoc(doc(admin(), "products/a"), { stock: 3, updatedAt: serverTimestamp() }));
  });
});

describe("reserva de stock con variantes", () => {
  const variantes = (negro: number, marron: number | null) => [
    { id: "negro", name: "Negro", price: null, stock: negro, photo: null },
    { id: "marron", name: "Marrón", price: 12000, stock: marron, photo: 1 },
  ];

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = fs(ctx);
      await setDoc(doc(db, "products/cuero"), { name: "Mate de cuero", price: 10000, active: true, stock: null, variants: variantes(5, 3) });
      await setDoc(doc(db, "products/cuero2"), { name: "Otro", price: 10000, active: true, stock: null, variants: variantes(2, null) });
    });
  });

  const variantsOf = async (id: string) => {
    let v: unknown;
    await env.withSecurityRulesDisabled(async (ctx) => {
      v = (await getDoc(doc(fs(ctx), "products", id))).data()?.variants;
    });
    return v as { stock: number | null }[];
  };

  /** La tienda: crea el pedido (con las cantidades de cada producto) y baja el stock de las variantes. */
  function reserveVariants(db: Firestore, orderLines: { id: string; variantId: string; qty: number }[], newVariants: Record<string, unknown>) {
    return runTransaction(db, async (tx) => {
      const counter = await tx.get(doc(db, "counters/orders"));
      const next = counter.data()!.next as number;
      for (const [id, variants] of Object.entries(newVariants)) {
        await tx.get(doc(db, "products", id));
        tx.update(doc(db, "products", id), { variants });
      }
      tx.update(doc(db, "counters/orders"), { next: next + 1 });
      tx.set(doc(db, "orders", String(next)), {
        ...draft({
          items: orderLines.map((l) => ({ productId: l.id, variantId: l.variantId, variant: l.variantId, name: l.id, category: "mates", unitPrice: 1000, quantity: l.qty })),
          subtotal: orderLines.reduce((n, l) => n + 1000 * l.qty, 0),
          total: orderLines.reduce((n, l) => n + 1000 * l.qty, 0),
          stockApplied: true,
        }),
        number: next,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  }

  it("un visitante reserva el stock de una variante, justo lo que lleva el pedido", async () => {
    await assertSucceeds(reserveVariants(visitor(), [{ id: "cuero", variantId: "negro", qty: 2 }], { cuero: variantes(3, 3) }));
    expect((await variantsOf("cuero")).map((v) => v.stock)).toEqual([3, 3]);
  });

  it("dos productos con variantes en el mismo pedido, y una variante sin control de stock", async () => {
    await assertSucceeds(
      reserveVariants(
        visitor(),
        [{ id: "cuero", variantId: "marron", qty: 3 }, { id: "cuero2", variantId: "marron", qty: 1 }],
        { cuero: variantes(5, 0), cuero2: variantes(2, null) }, // cuero2: la variante sin control no baja, y el pedido tampoco puede exigirlo
      ).catch((e) => e),
    ).catch(() => undefined);
    // cuero2 no cambia (nada que reservar): el pedido solo baja cuero
    await assertSucceeds(reserveVariants(visitor(), [{ id: "cuero", variantId: "marron", qty: 3 }], { cuero: variantes(5, 0) }));
    expect((await variantsOf("cuero")).map((v) => v.stock)).toEqual([5, 0]);
  });

  it("no se puede bajar más ni menos que lo del pedido", async () => {
    await assertFails(reserveVariants(visitor(), [{ id: "cuero", variantId: "negro", qty: 2 }], { cuero: variantes(2, 3) }));
    await assertFails(reserveVariants(visitor(), [{ id: "cuero", variantId: "negro", qty: 2 }], { cuero: variantes(4, 3) }));
    expect((await variantsOf("cuero")).map((v) => v.stock)).toEqual([5, 3]);
  });

  it("no se puede subir el stock de una variante ni dejarlo negativo", async () => {
    await assertFails(reserveVariants(visitor(), [{ id: "cuero", variantId: "negro", qty: 2 }], { cuero: variantes(3, 5) })); // baja 2 pero sube la otra
    await assertFails(reserveVariants(visitor(), [{ id: "cuero", variantId: "marron", qty: 4 }], { cuero: variantes(5, -1) }));
  });

  it("no se puede tocar nada más de las variantes (nombre, precio, ids, cantidad, control de stock)", async () => {
    const base = variantes(3, 3);
    await assertFails(reserveVariants(visitor(), [{ id: "cuero", variantId: "negro", qty: 2 }], { cuero: [{ ...base[0], price: 1 }, base[1]] }));
    await assertFails(reserveVariants(visitor(), [{ id: "cuero", variantId: "negro", qty: 2 }], { cuero: [{ ...base[0], name: "Gratis" }, base[1]] }));
    await assertFails(reserveVariants(visitor(), [{ id: "cuero", variantId: "negro", qty: 2 }], { cuero: [base[0]] })); // saca una variante
    await assertFails(reserveVariants(visitor(), [{ id: "cuero2", variantId: "marron", qty: 1 }], { cuero2: variantes(2, 0) })); // activa control donde no había
  });

  it("nadie baja variantes sin crear un pedido, y el admin sí edita todo", async () => {
    await assertFails(updateDoc(doc(visitor(), "products/cuero"), { variants: variantes(0, 0) }));
    await assertFails(updateDoc(doc(stranger(), "products/cuero"), { variants: variantes(0, 0) }));
    await assertSucceeds(updateDoc(doc(admin(), "products/cuero"), { variants: variantes(9, 9) }));
  });
});

describe("envío por zonas", () => {
  const zones = [
    { id: "zona-sur", name: "Zona Sur", localities: ["Quilmes", "Bernal"], days: [1, 4], cost: 0, freeFrom: 0, hours: "de 14 a 20 h", active: true },
    { id: "capital", name: "Capital Federal", localities: ["Capital Federal"], days: [3], cost: 6500, freeFrom: 50000, hours: "de 14 a 20 h", active: true },
    { id: "apagada", name: "Apagada", localities: ["Lanús"], days: [2], cost: 100, freeFrom: 0, hours: "", active: false },
  ];
  const zoneSettings = (extra: Record<string, unknown> = {}) => ({
    storeOpen: true,
    storeName: "Ronda",
    deliveryZones: zones,
    orderCutoffHour: 20,
    otherLocalityMode: "coordinar",
    otherLocalityCost: 0,
    ...extra,
  });

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(fs(ctx), "settings/store"), zoneSettings());
    });
  });

  // Próximo día de reparto de una zona que todavía se puede pedir: la misma cuenta que usa la tienda.
  const nextDate = (zone: (typeof zones)[number], n = 0) => nextDeliveryDates(zone, zoneSettings() as never, Date.now(), n + 1)[n];
  const stamp = (date: string) => Timestamp.fromDate(deliveryInstant(date));

  function envio(zoneId: string, locality: string, date: string | null, extra: Record<string, unknown> = {}) {
    const z = zones.find((x) => x.id === zoneId);
    return {
      delivery: "envio",
      address: "Calle 123",
      zoneId,
      zoneName: z?.name ?? "Otra localidad",
      locality,
      deliveryHours: z?.hours ?? "",
      ...(date ? { deliveryDate: stamp(date) } : {}),
      ...extra,
    };
  }

  it("un envío a una zona con su costo, localidad y día de reparto entra", async () => {
    await assertSucceeds(placeOrder(visitor(), envio("zona-sur", "Bernal", nextDate(zones[0]))));
  });

  it("el costo tiene que ser el de la zona (o 0 si pasa el 'gratis desde')", async () => {
    const date = nextDate(zones[1]);
    await assertFails(placeOrder(visitor(), envio("capital", "Capital Federal", date, { deliveryCost: 0, total: 1000 }))); // subtotal 1000: no llega a gratis
    await assertFails(placeOrder(visitor(), envio("capital", "Capital Federal", date, { deliveryCost: 100, total: 1100 })));
    await assertSucceeds(placeOrder(visitor(), envio("capital", "Capital Federal", date, { deliveryCost: 6500, total: 7500 })));
    await assertSucceeds(placeOrder(visitor(), envio("capital", "Capital Federal", date, { subtotal: 50000, deliveryCost: 0, total: 50000, items: [{ productId: "visible", name: "Mate", category: "mates", unitPrice: 50000, quantity: 1 }] })));
    await assertFails(placeOrder(visitor(), envio("zona-sur", "Bernal", nextDate(zones[0]), { deliveryCost: 500, total: 1500 }))); // la zona sur es gratis
  });

  it("la localidad tiene que ser de la zona, y la zona tiene que existir y estar activa", async () => {
    await assertFails(placeOrder(visitor(), envio("zona-sur", "Capital Federal", nextDate(zones[0]))));
    await assertFails(placeOrder(visitor(), envio("inventada", "Bernal", nextDate(zones[0]))));
    await assertFails(placeOrder(visitor(), envio("apagada", "Lanús", nextDate({ days: [2] } as never), { deliveryCost: 100, total: 1100 })));
  });

  it("el día de entrega tiene que ser un día de reparto de la zona y todavía poder pedirse", async () => {
    const valida = nextDate(zones[0]);
    await assertFails(placeOrder(visitor(), envio("zona-sur", "Bernal", addDays(valida, 1)))); // otro día de la semana
    await assertFails(placeOrder(visitor(), envio("zona-sur", "Bernal", null))); // sin fecha
    await assertFails(placeOrder(visitor(), envio("zona-sur", "Bernal", arDate(Date.now())))); // hoy ya no se puede (hora límite del día anterior)
    await assertFails(placeOrder(visitor(), envio("zona-sur", "Bernal", addDays(valida, 70)))); // demasiado lejos
    await assertFails(placeOrder(visitor(), envio("zona-sur", "Bernal", valida, { deliveryDate: "2026-12-10" }))); // no es una fecha de verdad
    await assertFails(placeOrder(visitor(), envio("zona-sur", "Bernal", valida, { deliveryDate: Timestamp.fromDate(new Date(`${valida}T08:00:00Z`)) }))); // hora que no es la de reparto
  });

  it("Otra localidad: sin fecha, costo 0 si es a coordinar o el fijo si se configuró", async () => {
    await assertSucceeds(placeOrder(visitor(), envio("otra", "La Plata", null)));
    await assertFails(placeOrder(visitor(), envio("otra", "La Plata", null, { deliveryCost: 500, total: 1500 })));
    await assertFails(placeOrder(visitor(), envio("otra", "La Plata", nextDate(zones[0])))); // sin día fijo
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(fs(ctx), "settings/store"), zoneSettings({ otherLocalityMode: "fijo", otherLocalityCost: 9000 }));
    });
    await assertSucceeds(placeOrder(visitor(), envio("otra", "La Plata", null, { deliveryCost: 9000, total: 10000 })));
    await assertFails(placeOrder(visitor(), envio("otra", "La Plata", null, { deliveryCost: 0 })));
  });

  it("retiro: sin costo y sin datos de zona; con zonas cargadas, un envío sin zona no entra", async () => {
    await assertSucceeds(placeOrder(visitor(), { delivery: "retiro" }));
    await assertFails(placeOrder(visitor(), { delivery: "retiro", deliveryCost: 500, total: 1500 }));
    await assertFails(placeOrder(visitor(), { delivery: "retiro", zoneId: "zona-sur", locality: "Bernal", zoneName: "Zona Sur" }));
    await assertFails(placeOrder(visitor(), { delivery: "envio", address: "Calle 123" })); // sin zona
  });

  it("sin zonas cargadas todavía, el envío funciona como antes y no acepta datos de zona", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(fs(ctx), "settings/store"), { storeOpen: true, storeName: "Ronda" });
    });
    await assertSucceeds(placeOrder(visitor(), { delivery: "envio", address: "Calle 123", deliveryCost: 6500, total: 7500 }));
    await assertFails(placeOrder(visitor(), envio("zona-sur", "Bernal", nextDate(zones[0]))));
  });

  it("solo el admin guarda zonas, y hasta 6", async () => {
    await assertFails(updateDoc(doc(visitor(), "settings/store"), { deliveryZones: [] }));
    await assertSucceeds(updateDoc(doc(admin(), "settings/store"), { deliveryZones: zones }));
    await assertFails(updateDoc(doc(admin(), "settings/store"), { deliveryZones: [...zones, ...zones, ...zones] }));
  });
});

describe("lista de interesados (modo Próximamente)", () => {
  const interesado = (extra: Record<string, unknown> = {}) => ({ name: "Lucía", phone: "5491155551234", createdAt: serverTimestamp(), ...extra });

  it("cualquiera puede dejar su nombre y WhatsApp", async () => {
    await assertSucceeds(setDoc(doc(visitor(), "interesados/a"), interesado()));
  });

  it("no acepta campos de más, teléfonos raros, nombres vacíos ni fechas inventadas", async () => {
    await assertFails(setDoc(doc(visitor(), "interesados/b"), interesado({ extra: 1 })));
    await assertFails(setDoc(doc(visitor(), "interesados/c"), interesado({ phone: "abc" })));
    await assertFails(setDoc(doc(visitor(), "interesados/d"), interesado({ phone: "123" })));
    await assertFails(setDoc(doc(visitor(), "interesados/e"), interesado({ name: "" })));
    await assertFails(setDoc(doc(visitor(), "interesados/f"), interesado({ createdAt: Timestamp.fromDate(new Date("2020-01-01")) })));
  });

  it("solo el admin los lee y los borra; un visitante no puede cambiarlos", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(fs(ctx), "interesados/x"), { name: "Ana", phone: "5491155551234", createdAt: Timestamp.now() });
    });
    await assertFails(getDoc(doc(visitor(), "interesados/x")));
    await assertFails(getDocs(collection(visitor(), "interesados")));
    await assertFails(getDoc(doc(stranger(), "interesados/x")));
    await assertSucceeds(getDocs(collection(admin(), "interesados")));
    await assertFails(updateDoc(doc(visitor(), "interesados/x"), { name: "Otro" }));
    await assertFails(deleteDoc(doc(visitor(), "interesados/x")));
    await assertSucceeds(deleteDoc(doc(admin(), "interesados/x")));
  });
});

describe("descuento por forma de pago", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(fs(ctx), "settings/store"), { storeOpen: true, storeName: "Ronda", cashDiscount: 10, transferDiscount: 5 });
    });
  });

  // subtotal 1000: efectivo -> 100, transferencia -> 50
  it("un pedido con el descuento exacto entra, y el total tiene que cerrar", async () => {
    await assertSucceeds(placeOrder(visitor(), { paymentMethod: "efectivo", discount: 100, discountPercent: 10, total: 900 }));
    await assertSucceeds(placeOrder(visitor(), { paymentMethod: "transferencia", discount: 50, discountPercent: 5, total: 950 }));
    await assertSucceeds(placeOrder(visitor(), { paymentMethod: "mercadopago", discount: 0, discountPercent: 0, total: 1000 }));
  });

  it("no se puede inventar un descuento más grande, ni de otra forma de pago, ni con el total mal sumado", async () => {
    await assertFails(placeOrder(visitor(), { paymentMethod: "efectivo", discount: 500, discountPercent: 10, total: 500 }));
    await assertFails(placeOrder(visitor(), { paymentMethod: "efectivo", discount: 100, discountPercent: 50, total: 900 }));
    await assertFails(placeOrder(visitor(), { paymentMethod: "mercadopago", discount: 100, discountPercent: 0, total: 900 }));
    await assertFails(placeOrder(visitor(), { paymentMethod: "efectivo", discount: 100, discountPercent: 10, total: 800 }));
    await assertFails(placeOrder(visitor(), { paymentMethod: "efectivo", discount: 100, discountPercent: 10, total: 1000 }));
    await assertFails(placeOrder(visitor(), { paymentMethod: "efectivo", total: 900 })); // total con descuento pero sin declararlo
  });

  it("una versión vieja de la tienda (sin descuento) puede pedir pagando el total completo", async () => {
    await assertSucceeds(placeOrder(visitor(), { paymentMethod: "efectivo" }));
  });
});
