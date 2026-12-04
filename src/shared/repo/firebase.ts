// Implementación con Firebase: Firestore (datos) + Firebase Auth (login del panel).
// Todo corre en el navegador; lo que se puede y no se puede hacer lo deciden
// las reglas de firestore.rules.

import { initializeApp, type FirebaseOptions } from "firebase/app";
import { getAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentSnapshot,
} from "firebase/firestore";
import { repriceOrder, stockDirection, stockLineDeltas } from "../order-logic";
import { dateFromInstant, deliveryInstant } from "../delivery";
import { adjustStock, normalizeVariants, stockLinesByProduct, stockUpdate, type StockLine } from "../variants";
import { seedCategories, seedProducts, seedSettings } from "../seed";
import { isSampleProduct } from "../launch-check";
import type { Category, Interested, Order, Product, Settings } from "../types";
import type { AdminUser, Repo } from "./types";

const DEFAULT_SETTINGS: Settings = { ...seedSettings, whatsappNumber: "" };

/** Pasa las fechas de la pausa (Timestamp de Firestore) a fechas ISO para el resto de la app. */
function settingsFromFirestore(data: Record<string, unknown> | undefined): Settings {
  const stamp = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : null);
  const pauses = Array.isArray(data?.pauses) ? (data.pauses as { start?: unknown; end?: unknown }[]) : [];
  return {
    ...DEFAULT_SETTINGS,
    ...(data as Partial<Settings> | undefined),
    // Sin zonas guardadas, la tienda cobra el envío fijo (las reglas tampoco exigen zona hasta que las guardes).
    deliveryZones: Array.isArray(data?.deliveryZones) ? (data.deliveryZones as Settings["deliveryZones"]) : [],
    pausedUntil: stamp(data?.pausedUntil),
    pauses: pauses.flatMap((p) => {
      const start = stamp(p.start);
      const end = stamp(p.end);
      return start && end ? [{ start, end }] : [];
    }),
  };
}

/** Al guardar, las fechas ISO vuelven a ser Timestamp: así las reglas pueden compararlas con request.time. */
function settingsToFirestore(changes: Partial<Settings>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...changes };
  if ("pausedUntil" in changes) out.pausedUntil = changes.pausedUntil ? Timestamp.fromDate(new Date(changes.pausedUntil)) : null;
  if ("pauses" in changes) {
    out.pauses = (changes.pauses ?? []).map((p) => ({
      start: Timestamp.fromDate(new Date(p.start)),
      end: Timestamp.fromDate(new Date(p.end)),
    }));
  }
  return out;
}

function toIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  return new Date().toISOString(); // fecha todavía no confirmada por el servidor
}

function toOrder(snap: DocumentSnapshot): Order {
  // "estimate": mientras el servidor no confirma la fecha, usamos la hora local
  const d = snap.data({ serverTimestamps: "estimate" })!;
  return {
    ...(d as Omit<Order, "id" | "createdAt" | "updatedAt" | "paidAt" | "source">),
    id: snap.id,
    source: d.source === "particular" ? "particular" : "catalogo",
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
    paidAt: d.paidAt ? toIso(d.paidAt) : null,
    // El día de entrega se guarda como Timestamp (mediodía de Argentina) para que las reglas calculen el día de la semana
    ...(d.deliveryDate !== undefined ? { deliveryDate: d.deliveryDate instanceof Timestamp ? dateFromInstant(d.deliveryDate.toDate()) : null } : {}),
  };
}

function toProduct(snap: DocumentSnapshot): Product {
  const d = snap.data()!;
  return {
    id: snap.id,
    slug: d.slug,
    name: d.name,
    subtitle: d.subtitle ?? "",
    description: d.description ?? "",
    price: d.price ?? null,
    oldPrice: d.oldPrice ?? null,
    category: d.category,
    image: d.image ?? null,
    stock: d.stock ?? null,
    featured: Boolean(d.featured),
    active: Boolean(d.active),
    variantLabel: d.variantLabel ?? "",
    variants: normalizeVariants(d.variants),
  };
}

/** Traduce los errores de Firebase a algo entendible. */
function friendly(error: unknown): Error {
  const code = (error as { code?: string })?.code ?? "";
  const messages: Record<string, string> = {
    "auth/invalid-credential": "Email o contraseña incorrectos.",
    "auth/invalid-email": "El email no es válido.",
    "auth/missing-email": "Escribí tu correo para recuperar la contraseña.",
    "auth/too-many-requests": "Demasiados intentos. Esperá unos minutos.",
    "auth/network-request-failed": "Sin conexión. Revisá internet.",
    "permission-denied": "No tenés permiso para esta acción (revisá las reglas de Firestore).",
    unavailable: "Sin conexión con Firebase. Revisá internet.",
  };
  return new Error(messages[code] ?? (error instanceof Error ? error.message : "Ocurrió un error."));
}

export function createFirebaseRepo(config: FirebaseOptions): Repo {
  const app = initializeApp(config);
  const db = getFirestore(app);
  const auth = getAuth(app);

  const settingsRef = doc(db, "settings", "store");
  const counterRef = doc(db, "counters", "orders");
  const ordersCol = collection(db, "orders");
  const productsCol = collection(db, "products");

  async function isAdminEmail(email: string | null) {
    if (!email) return false;
    try {
      return (await getDoc(doc(db, "admins", email))).exists();
    } catch {
      return false;
    }
  }

  return {
    mode: "firebase",

    // ---------- Catálogo ----------

    async getSettings() {
      const snap = await getDoc(settingsRef);
      return settingsFromFirestore(snap.data());
    },

    async listCategories() {
      const snap = await getDocs(query(collection(db, "categories"), orderBy("sort")));
      return snap.docs.map((d) => ({ slug: d.id, name: d.data().name, sort: d.data().sort ?? 0 }));
    },

    async listProducts(options) {
      // Sin "all", la consulta tiene que pedir solo activos: así lo exigen las reglas.
      const q = options?.all ? productsCol : query(productsCol, where("active", "==", true));
      const snap = await getDocs(q);
      return snap.docs.map(toProduct).sort((a, b) => a.name.localeCompare(b.name, "es"));
    },

    watchSettings(callback, onError) {
      return onSnapshot(settingsRef, (snap) => callback(settingsFromFirestore(snap.data())), (e) => onError?.(friendly(e)));
    },

    watchCategories(callback, onError) {
      return onSnapshot(
        query(collection(db, "categories"), orderBy("sort")),
        (snap) => callback(snap.docs.map((d) => ({ slug: d.id, name: d.data().name, sort: d.data().sort ?? 0 }))),
        (e) => onError?.(friendly(e)),
      );
    },

    watchProducts(callback, onError) {
      // Solo activos: así lo exigen las reglas (y un producto que ocultás desaparece al instante).
      return onSnapshot(
        query(productsCol, where("active", "==", true)),
        (snap) => callback(snap.docs.map(toProduct).sort((a, b) => a.name.localeCompare(b.name, "es"))),
        (e) => onError?.(friendly(e)),
      );
    },

    async getProductsByIds(ids) {
      const snaps = await Promise.all(
        ids.map((id) => getDoc(doc(productsCol, id)).catch(() => null)), // oculto = sin permiso
      );
      return snaps.filter((s): s is DocumentSnapshot => Boolean(s?.exists())).map(toProduct);
    },

    // ---------- Pedido ----------

    async addInterested(name, phone) {
      await setDoc(doc(collection(db, "interesados")), { name, phone, createdAt: serverTimestamp() }).catch((e) => {
        throw friendly(e);
      });
    },

    watchInterested(callback, onError) {
      return onSnapshot(
        query(collection(db, "interesados"), orderBy("createdAt", "desc"), limit(500)),
        (snap) =>
          callback(
            snap.docs.map((d): Interested => {
              const data = d.data({ serverTimestamps: "estimate" });
              return { id: d.id, name: data.name ?? "", phone: data.phone ?? "", createdAt: (data.createdAt as Timestamp | undefined)?.toDate().toISOString() ?? "" };
            }),
          ),
        (e) => onError?.(friendly(e)),
      );
    },

    async deleteInterested(id) {
      await deleteDoc(doc(db, "interesados", id)).catch((e) => {
        throw friendly(e);
      });
    },

    async insertOrder(draft) {
      try {
        // Transacción: lee el contador y el stock, sube el contador en 1, descuenta el stock y crea el pedido
        // con ese número. Todo junto o nada: si no alcanza el stock, no se crea el pedido.
        // Si dos clientes piden al mismo tiempo, Firestore reintenta y no se repiten números ni se vende de más.
        const needs = draft.stockApplied ? stockLinesByProduct(draft.items) : new Map<string, StockLine[]>();
        const number = await runTransaction(db, async (tx) => {
          const counter = await tx.get(counterRef);
          if (!counter.exists()) throw new Error("La tienda todavía no está configurada.");
          const next = counter.data().next as number;

          // Primero todas las lecturas…
          const lines = await Promise.all(
            [...needs].map(async ([productId, stockLines]) => {
              const name = draft.items.find((i) => i.productId === productId)?.name ?? "un producto";
              const ref = doc(productsCol, productId);
              const snap = await tx.get(ref).catch(() => null); // oculto = el visitante no tiene permiso para leerlo
              if (!snap?.exists() || (draft.source === "catalogo" && snap.data().active !== true)) {
                throw new Error(`"${name}" ya no está disponible. Sacalo del carrito para continuar.`);
              }
              const product = toProduct(snap);
              const result = adjustStock(product, stockLines);
              if ("error" in result) throw new Error(result.error);
              return { ref, product, result };
            }),
          );

          // …y después las escrituras. Del producto solo se toca "stock" (o "variants" si tiene variantes):
          // las reglas no permiten otra cosa.
          for (const { ref, product, result } of lines) {
            if (result.changed) tx.update(ref, stockUpdate(product, result));
          }
          tx.update(counterRef, { next: next + 1 });
          tx.set(doc(ordersCol, String(next)), {
            ...draft,
            ...(draft.deliveryDate ? { deliveryDate: Timestamp.fromDate(deliveryInstant(draft.deliveryDate)) } : {}),
            number: next,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return next;
        });
        const created = new Date().toISOString();
        return { ...draft, id: String(number), number, createdAt: created, updatedAt: created };
      } catch (error) {
        if ((error as { code?: string }).code === "permission-denied") {
          throw new Error("No pudimos registrar el pedido. Puede que la tienda esté pausada o que el stock haya cambiado: revisá el carrito y probá de nuevo.");
        }
        throw friendly(error);
      }
    },

    // ---------- Sesión ----------

    onAdminChange(callback) {
      return onAuthStateChanged(auth, async (user) => {
        if (user && (await isAdminEmail(user.email))) callback({ email: user.email!, name: user.displayName ?? undefined } satisfies AdminUser);
        else callback(null);
      });
    },

    async signIn(email, password) {
      try {
        const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (!(await isAdminEmail(user.email))) {
          await signOut(auth);
          throw new Error("Este usuario no es administrador. Agregalo en la colección \"admins\" de Firestore.");
        }
      } catch (error) {
        throw friendly(error);
      }
    },

    async signOut() {
      await signOut(auth);
    },

    async resetPassword(email) {
      try {
        await sendPasswordResetEmail(auth, email.trim());
      } catch (error) {
        throw friendly(error);
      }
    },

    // ---------- Pedidos ----------

    watchOrders(callback, onError) {
      const q = query(ordersCol, orderBy("createdAt", "desc"), limit(300));
      return onSnapshot(
        q,
        (snap) => callback(snap.docs.map(toOrder)),
        (error) => onError?.(friendly(error)),
      );
    },

    watchOrder(id, callback) {
      return onSnapshot(doc(ordersCol, id), (snap) => callback(snap.exists() ? toOrder(snap) : null));
    },

    async listOrdersSince(from) {
      const q = query(ordersCol, where("createdAt", ">=", Timestamp.fromDate(from)), orderBy("createdAt", "desc"));
      return (await getDocs(q)).docs.map(toOrder);
    },

    async listOrdersForReport(from) {
      // Son tres consultas simples (cada una usa el índice automático de su campo, sin índices nuevos)
      const stamp = Timestamp.fromDate(from);
      try {
        const [created, paid, unpaid] = await Promise.all([
          getDocs(query(ordersCol, where("createdAt", ">=", stamp), orderBy("createdAt", "desc"))),
          getDocs(query(ordersCol, where("paidAt", ">=", stamp), orderBy("paidAt", "desc"))),
          getDocs(query(ordersCol, where("paid", "==", false))),
        ]);
        const byId = new Map<string, Order>();
        for (const snap of [...created.docs, ...paid.docs, ...unpaid.docs]) byId.set(snap.id, toOrder(snap));
        return [...byId.values()].sort((a, b) => b.number - a.number);
      } catch (error) {
        throw friendly(error);
      }
    },

    async setOrderStatus(id, status) {
      try {
        await runTransaction(db, async (tx) => {
          const orderRef = doc(ordersCol, id);
          const snap = await tx.get(orderRef);
          if (!snap.exists()) throw new Error("Pedido inexistente");
          const order = toOrder(snap);
          const dir = stockDirection(order.stockApplied, status);

          if (dir !== 0) {
            // En una transacción, primero todas las lecturas y después las escrituras.
            // dir -1 = reservar (sumar al pedido); +1 = devolver. Un producto con varias líneas se ajusta una sola vez.
            const groups = [...stockLinesByProduct(order.items, dir === -1 ? 1 : -1)];
            const snaps = await Promise.all(groups.map(([productId]) => tx.get(doc(productsCol, productId))));
            snaps.forEach((p, index) => {
              if (!p.exists()) return;
              const product = toProduct(p);
              const result = adjustStock(product, groups[index][1], { lenient: true });
              if ("error" in result || !result.changed) return;
              tx.update(p.ref, { ...stockUpdate(product, result), updatedAt: serverTimestamp() });
            });
          }

          tx.update(orderRef, {
            status,
            stockApplied: dir === 0 ? order.stockApplied : dir === -1,
            updatedAt: serverTimestamp(),
          });
        });
      } catch (error) {
        throw friendly(error);
      }
    },

    async updateOrder(id, changes) {
      const update: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (changes.paymentMethod) update.paymentMethod = changes.paymentMethod;
      if (changes.deliveryDate) update.deliveryDate = Timestamp.fromDate(deliveryInstant(changes.deliveryDate));
      if (changes.paid !== undefined) {
        update.paid = changes.paid;
        update.paidAt = changes.paid ? serverTimestamp() : null;
      }
      await updateDoc(doc(ordersCol, id), update).catch((e) => {
        throw friendly(e);
      });
    },

    async repriceOrder(id, unitPrices, shipping, quantities) {
      try {
        await runTransaction(db, async (tx) => {
          const orderRef = doc(ordersCol, id);
          const snap = await tx.get(orderRef);
          if (!snap.exists()) throw new Error("Pedido inexistente");
          const order = toOrder(snap);
          const result = repriceOrder(order, unitPrices, shipping, quantities);
          if ("error" in result) throw new Error(result.error);

          // Si cambian cantidades y el pedido retiene stock, se ajusta la diferencia (primero lecturas, después escrituras).
          const deltas = quantities && order.stockApplied ? stockLineDeltas(order.items, quantities) : [];
          const snaps = await Promise.all(deltas.map((d) => tx.get(doc(productsCol, d.productId))));
          const updates = deltas.flatMap((d, n) => {
            if (!snaps[n].exists()) return [];
            const product = toProduct(snaps[n]);
            const result = adjustStock(product, d.lines);
            if ("error" in result) throw new Error(result.error);
            return result.changed ? [{ ref: snaps[n].ref, data: stockUpdate(product, result) }] : [];
          });
          for (const u of updates) tx.update(u.ref, { ...u.data, updatedAt: serverTimestamp() });
          tx.update(orderRef, { ...result, updatedAt: serverTimestamp() });
        });
      } catch (error) {
        throw friendly(error);
      }
    },

    // ---------- Productos, categorías, ajustes ----------

    async saveProduct(input, id) {
      const same = await getDocs(query(productsCol, where("slug", "==", input.slug), limit(2)));
      if (same.docs.some((d) => d.id !== id)) throw new Error("Ya existe otro producto con ese link (slug).");

      const ref = id ? doc(productsCol, id) : doc(productsCol);
      await setDoc(
        ref,
        { ...input, updatedAt: serverTimestamp(), ...(id ? {} : { createdAt: serverTimestamp() }) },
        { merge: true },
      ).catch((e) => {
        throw friendly(e);
      });
      return ref.id;
    },

    async getProductImages(productId) {
      const snap = await getDoc(doc(db, "productImages", productId));
      const images = snap.exists() ? snap.data().images : [];
      return Array.isArray(images) ? images.filter((i): i is string => typeof i === "string") : [];
    },

    async saveProductImages(productId, images) {
      const ref = doc(db, "productImages", productId);
      await (images.length ? setDoc(ref, { images, updatedAt: serverTimestamp() }) : deleteDoc(ref)).catch((e) => {
        throw friendly(e);
      });
    },

    async deleteProduct(id) {
      await deleteDoc(doc(productsCol, id)).catch((e) => {
        throw friendly(e);
      });
      await deleteDoc(doc(db, "productImages", id)).catch(() => {}); // si no había fotos extra, no pasa nada
    },

    async saveCategory(category: Category) {
      await setDoc(doc(db, "categories", category.slug), { name: category.name, sort: category.sort });
    },

    async deleteCategory(slug) {
      const used = await getDocs(query(productsCol, where("category", "==", slug), limit(1)));
      if (!used.empty) throw new Error("No se puede borrar: hay productos en esta categoría.");
      await deleteDoc(doc(db, "categories", slug));
    },

    async saveSettings(changes) {
      await setDoc(settingsRef, settingsToFirestore(changes), { merge: true }).catch((e) => {
        throw friendly(e);
      });
    },

    async deleteSampleProducts() {
      const snap = await getDocs(productsCol).catch((e) => {
        throw friendly(e);
      });
      const samples = snap.docs.filter((d) => isSampleProduct({ slug: String(d.data().slug ?? "") }));
      for (let i = 0; i < samples.length; i += 200) {
        const batch = writeBatch(db);
        samples.slice(i, i + 200).forEach((d) => {
          batch.delete(d.ref);
          batch.delete(doc(db, "productImages", d.id)); // si no tenía fotos extra, no pasa nada
        });
        await batch.commit().catch((e) => {
          throw friendly(e);
        });
      }
      return samples.length;
    },

    async deleteAllOrders() {
      const snap = await getDocs(ordersCol).catch((e) => {
        throw friendly(e);
      });
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = writeBatch(db);
        snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit().catch((e) => {
          throw friendly(e);
        });
      }
      await setDoc(counterRef, { next: 1001 }).catch((e) => {
        throw friendly(e);
      });
      return snap.size;
    },

    async isInitialized() {
      const [settings, counter] = await Promise.all([getDoc(settingsRef), getDoc(counterRef)]);
      return settings.exists() && counter.exists();
    },

    async initialize(withSamples) {
      const [settings, counter, products] = await Promise.all([
        getDoc(settingsRef),
        getDoc(counterRef),
        getDocs(query(productsCol, limit(1))),
      ]);
      const batch = writeBatch(db);
      if (!settings.exists()) batch.set(settingsRef, DEFAULT_SETTINGS);
      if (!counter.exists()) batch.set(counterRef, { next: 1001 });
      if (withSamples && products.empty) {
        for (const c of seedCategories) batch.set(doc(db, "categories", c.slug), { name: c.name, sort: c.sort });
        for (const p of seedProducts) {
          const { id: _id, ...data } = p;
          void _id;
          batch.set(doc(productsCol), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
      }
      await batch.commit().catch((e) => {
        throw friendly(e);
      });
    },
  };
}
