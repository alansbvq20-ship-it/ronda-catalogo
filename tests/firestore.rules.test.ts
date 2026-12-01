// Pruebas de las reglas de seguridad de Firestore.
// Corren contra el emulador de Firebase (necesita Java instalado):
//
//   npm run test:rules
//
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, collection, query, where, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc, type Firestore } from "firebase/firestore";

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
