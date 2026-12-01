// ¿La tienda está abierta ahora? Funciones puras, sin base de datos ni React.
//
// Como no hay servidor, la cuenta la hace el navegador con la hora actual y los datos de
// Ajustes. Las reglas de Firestore (firestore.rules) hacen LA MISMA cuenta con la hora del
// servidor para bloquear pedidos de verdad: si cambiás algo acá, cambialo también allá.
//
// La tienda está PAUSADA si pasa cualquiera de estas dos cosas:
//   1) Pausa manual: storeOpen es false y todavía no llegó "Se reabre el" (pausedUntil).
//      Sin fecha de reapertura, sigue pausada hasta que la reabras a mano.
//   2) Pausa programada: la hora actual está dentro de alguna de las pausas (inicio incluido, fin excluido).

import type { Settings, StorePause } from "./types";

export const MAX_PAUSES = 5;

type Hours = Pick<Settings, "storeOpen" | "pausedUntil" | "pauses">;

export type StoreStatus = {
  open: boolean;
  /** Por qué está pausada (null si está abierta). */
  reason: "manual" | "programada" | null;
  /** Cuándo se reabre (fecha ISO). null con open=false: no hay fecha, hay que reabrirla a mano. */
  reopensAt: string | null;
};

const time = (iso: string) => Date.parse(iso);
const toMs = (now: Date | number) => (typeof now === "number" ? now : now.getTime());

export function storeStatus(settings: Hours, now: Date | number = Date.now()): StoreStatus {
  const t = toMs(now);
  const until = settings.pausedUntil ? time(settings.pausedUntil) : null;
  // Un "se reabre el" ilegible se trata como pausa sin fecha (ante la duda, cerrada).
  const manual = settings.storeOpen !== true && (until === null || Number.isNaN(until) || t < until);
  const active = (settings.pauses ?? []).filter((p) => time(p.start) <= t && t < time(p.end));

  if (!manual && active.length === 0) return { open: true, reason: null, reopensAt: null };

  const indefinite = manual && (until === null || Number.isNaN(until));
  const ends = [...(manual && until !== null && !Number.isNaN(until) ? [until] : []), ...active.map((p) => time(p.end))];
  return {
    open: false,
    reason: manual ? "manual" : "programada",
    reopensAt: indefinite || ends.length === 0 ? null : new Date(Math.max(...ends)).toISOString(),
  };
}

/** La próxima pausa programada que todavía no empezó (para avisar "Próxima pausa: ..."). */
export function nextPause(settings: Pick<Settings, "pauses">, now: Date | number = Date.now()): StorePause | null {
  const t = toMs(now);
  const future = (settings.pauses ?? []).filter((p) => time(p.start) > t).sort((a, b) => time(a.start) - time(b.start));
  return future[0] ?? null;
}

// ---------- Fechas en hora de Argentina (UTC-3 todo el año, sin horario de verano) ----------

/** "2026-12-05T18:00" (hora de Argentina, como lo da <input type="datetime-local">) → fecha ISO. */
export function argentinaToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const date = new Date(`${local}:00-03:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Fecha ISO → "2026-12-05T18:00" en hora de Argentina, para un <input type="datetime-local">. */
export function isoToArgentinaInput(iso: string | null): string {
  if (!iso || Number.isNaN(time(iso))) return "";
  return new Date(time(iso) - 3 * 3_600_000).toISOString().slice(0, 16);
}

const display = new Intl.DateTimeFormat("es-AR", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "America/Argentina/Buenos_Aires",
});

/** "vie 05/12, 18:00" */
export function formatArgentina(iso: string) {
  return display.format(new Date(iso));
}

/** Devuelve un mensaje de error si las pausas no son válidas; null si están bien. */
export function validatePauses(pauses: StorePause[]): string | null {
  if (pauses.length > MAX_PAUSES) return `Podés tener hasta ${MAX_PAUSES} pausas programadas.`;
  for (const [n, p] of pauses.entries()) {
    if (Number.isNaN(time(p.start)) || Number.isNaN(time(p.end))) return `Completá el inicio y el fin de la pausa ${n + 1}.`;
    if (time(p.end) <= time(p.start)) return `En la pausa ${n + 1}, el fin tiene que ser después del inicio.`;
  }
  return null;
}
