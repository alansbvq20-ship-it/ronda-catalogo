import { useEffect, useMemo, useState } from "react";
import { storeStatus, type StoreStatus } from "./store-hours";
import type { Settings } from "./types";

/** La hora actual, actualizada cada 30 segundos (para que la pantalla se ponga al día sola). */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/**
 * Si la tienda está abierta ahora. Se vuelve a calcular cada 30 segundos, así una pausa
 * (o su fin) se nota sin que el cliente tenga que recargar la página.
 */
export function useStoreStatus(settings: Settings): StoreStatus;
export function useStoreStatus(settings: Settings | null): StoreStatus | null;
export function useStoreStatus(settings: Settings | null): StoreStatus | null {
  const now = useNow();
  return useMemo(() => (settings ? storeStatus(settings, now) : null), [settings, now]);
}
