import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { formatARS } from "../shared/format";
import { repo } from "../shared/repo";
import type { Order, Settings } from "../shared/types";

// Datos que comparte todo el panel:
// - los pedidos, escuchados EN VIVO (Firestore avisa apenas entra uno)
// - los ajustes de la tienda (para el interruptor abierta/pausada)
// Cuando entra un pedido nuevo: suena, aparece un aviso y, si diste permiso,
// una notificación del sistema (con el panel abierto o en segundo plano).

type AdminData = {
  orders: Order[];
  ordersError: string | null;
  loaded: boolean;
  settings: Settings | null;
  reloadSettings: () => Promise<void>;
  toast: Order | null;
  dismissToast: () => void;
};

const Ctx = createContext<AdminData | null>(null);

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.18].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.15, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.16);
    });
  } catch {
    // sin audio disponible
  }
}

async function systemNotification(order: Order) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const registration = await navigator.serviceWorker?.getRegistration("/admin");
  const title = `Pedido #${order.number} · ${formatARS(order.total)}`;
  const options = { body: `${order.customerName} · ${order.items.length} producto(s)`, tag: `pedido-${order.id}`, data: { url: `/admin/pedidos/${order.id}` }, icon: "/icons/icon-192.png" };
  if (registration) await registration.showNotification(title, options);
  else new Notification(title, options);
}

export function OrdersProvider({ children }: { children: React.ReactNode }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [toast, setToast] = useState<Order | null>(null);
  const lastNumber = useRef<number | null>(null);

  useEffect(
    () =>
      repo.watchOrders(
        (list) => {
          const max = list.reduce((n, o) => Math.max(n, o.number), 0);
          // La primera vez solo tomamos referencia; después, todo número mayor es nuevo
          if (lastNumber.current !== null && max > lastNumber.current) {
            const fresh = list.filter((o) => o.number > lastNumber.current! && o.status === "nuevo" && o.source === "catalogo"); // los particulares los cargo yo: no avisan
            if (fresh.length) {
              beep();
              setToast(fresh[0]);
              fresh.forEach((o) => void systemNotification(o));
            }
          }
          lastNumber.current = Math.max(lastNumber.current ?? 0, max);
          setOrders(list);
          setOrdersError(null);
          setLoaded(true);
        },
        (error) => setOrdersError(error.message),
      ),
    [],
  );

  // Numerito sobre el ícono de la app con los pedidos nuevos (Android/compu)
  useEffect(() => {
    const pending = orders.filter((o) => o.status === "nuevo").length;
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (pending) nav.setAppBadge?.(pending).catch(() => {});
    else nav.clearAppBadge?.().catch(() => {});
  }, [orders]);

  const reloadSettings = useCallback(async () => setSettings(await repo.getSettings()), []);
  useEffect(() => {
    void reloadSettings();
  }, [reloadSettings]);

  return (
    <Ctx.Provider
      value={{ orders, ordersError, loaded, settings, reloadSettings, toast, dismissToast: () => setToast(null) }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAdminData() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAdminData tiene que usarse dentro de <OrdersProvider>");
  return ctx;
}
