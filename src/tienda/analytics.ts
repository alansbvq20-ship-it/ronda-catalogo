// Carga Meta Pixel y Google Analytics SOLO si el dueño cargó los IDs en Ajustes. Sin IDs no se descarga ni se ejecuta nada.
import { cleanGaId, cleanPixelId, gaEvent, metaEvent, type TrackEvent } from "../shared/analytics";
import type { Settings } from "../shared/types";

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue: unknown[][]; loaded: boolean; version: string; push: unknown };
type W = Window & { fbq?: Fbq; _fbq?: Fbq; gtag?: (...args: unknown[]) => void; dataLayer?: unknown[] };

let pixelId = "";
let gaId = "";
// Los efectos de las páginas corren antes que el de initAnalytics: los eventos que llegan antes de activar se guardan acá.
const pending: TrackEvent[] = [];

function loadScript(src: string) {
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

/** Activa lo que corresponda según los ajustes. Se puede llamar muchas veces: cada servicio se carga una sola vez. */
export function initAnalytics(settings: Pick<Settings, "metaPixelId" | "googleAnalyticsId">) {
  const w = window as W;

  const pixel = cleanPixelId(settings.metaPixelId);
  if (pixel && !pixelId) {
    pixelId = pixel;
    // Snippet oficial de Meta, escrito legible
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    } as Fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    w.fbq = fbq;
    w._fbq = fbq;
    loadScript("https://connect.facebook.net/en_US/fbevents.js");
    fbq("init", pixel);
    fbq("track", "PageView");
  }

  const ga = cleanGaId(settings.googleAnalyticsId);
  if (ga && !gaId) {
    gaId = ga;
    w.dataLayer = w.dataLayer || [];
    w.gtag = function () {
      // gtag necesita recibir el objeto "arguments" tal cual
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    };
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${ga}`);
    w.gtag("js", new Date());
    w.gtag("config", ga);
  }

  if (pixelId || gaId) pending.splice(0).forEach(track);
}

/** Registra un evento en lo que esté activo. Si no hay nada cargado, no hace nada. */
export function track(event: TrackEvent) {
  const w = window as W;
  if (!pixelId && !gaId) {
    if (pending.length < 20) pending.push(event);
    return;
  }
  try {
    if (pixelId && w.fbq) {
      const { name, data } = metaEvent(event);
      w.fbq("track", name, data);
    }
    if (gaId && w.gtag) {
      const { name, data } = gaEvent(event);
      w.gtag("event", name, data);
    }
  } catch {
    // la medición nunca tiene que romper la tienda
  }
}
