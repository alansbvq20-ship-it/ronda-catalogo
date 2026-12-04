import { useState } from "react";
import { Link } from "react-router";
import { repo } from "../../shared/repo";
import {
  argentinaToIso,
  formatArgentina,
  isoToArgentinaInput,
  MAX_PAUSES,
  nextPause,
  storeStatus,
  validatePauses,
} from "../../shared/store-hours";
import type { Settings } from "../../shared/types";
import { useNow, useStoreStatus } from "../../shared/use-store-status";
import { useAdminData } from "../orders-context";
import { Card, PageTitle } from "../ui";
import { ZonesEditor } from "../zones-editor";
import { LaunchCard } from "../launch-card";

type Msg = { ok: boolean; text: string };
type DraftPause = { start: string; end: string }; // en el formato del campo: "2026-12-05T18:00" (hora de Argentina)

const labelText = "etiqueta text-crema/80";
const sectionTitle = "font-display text-2xl font-semibold text-oro";

export function StorePage() {
  const { settings, reloadSettings } = useAdminData();
  const [msg, setMsg] = useState<Msg | null>(null);
  const status = useStoreStatus(settings);
  const now = useNow();

  if (!settings || !status) return <p className="text-crema/70">Cargando…</p>;

  const upcoming = nextPause(settings);

  return (
    <>
      <PageTitle>Tienda</PageTitle>

      {msg && (
        <p
          role="status"
          className={`mb-4 border p-3 text-sm ${msg.ok ? "border-green-300/50 bg-green-400/10 text-green-200" : "border-red-400/60 bg-red-950/40 text-red-200"}`}
        >
          {msg.text}
        </p>
      )}

      {/* Estado actual, bien visible */}
      <Card className={`mb-4 grid gap-2 ${status.open ? "border-green-400/60" : "border-calabaza-400"}`}>
        <p className={`flex items-center gap-3 font-display text-3xl font-semibold leading-tight ${status.open ? "text-green-300" : "text-calabaza-400"}`}>
          <span className={`h-3 w-3 shrink-0 rounded-full ${status.open ? "bg-green-400" : "bg-calabaza-400"}`} />
          {status.open ? "Tienda abierta" : "Tienda pausada"}
        </p>
        {status.open ? (
          <>
            <p className="text-base">Los clientes pueden hacer pedidos.</p>
            {upcoming && (
              <p className="text-sm text-crema/70">
                Próxima pausa: {formatArgentina(upcoming.start)} → {formatArgentina(upcoming.end)}
              </p>
            )}
          </>
        ) : (
          <>
            <p className="text-base">
              {status.reason === "programada" ? "Pausa programada en curso. " : ""}
              {status.reopensAt ? `Se reabre sola el ${formatArgentina(status.reopensAt)}.` : "Sigue pausada hasta que la reabras a mano."}
            </p>
            <p className="text-sm text-crema/70">Los clientes pueden mirar el catálogo, pero no enviar pedidos.</p>
          </>
        )}
        <p className="text-xs text-crema/60">Horario de Argentina. La tienda lo calcula con la hora actual; no hace falta tocar nada para que se reabra.</p>
      </Card>

      <LaunchCard settings={settings} onMessage={setMsg} />

      <ComingSoonCard key={JSON.stringify([settings.comingSoon, settings.comingSoonText])} settings={settings} onMessage={setMsg} onSaved={reloadSettings} />

      {/* Se vuelve a armar (con sus campos al día) cada vez que se guardan ajustes nuevos */}
      <PauseNow
        key={JSON.stringify([settings.storeOpen, settings.pausedUntil, settings.closedMessage])}
        settings={settings}
        onMessage={setMsg}
        onSaved={reloadSettings}
      />
      <ScheduledPauses
        key={JSON.stringify(settings.pauses)}
        settings={settings}
        now={now}
        onMessage={setMsg}
        onSaved={reloadSettings}
      />

      <ZonesEditor
        key={JSON.stringify([settings.deliveryZones, settings.orderCutoffHour, settings.otherLocalityMode, settings.otherLocalityCost])}
        settings={settings}
        onMessage={setMsg}
        onSaved={reloadSettings}
      />

      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={sectionTitle}>Ajustes de la tienda</h2>
          <p className="text-sm text-crema/70">Nombre, WhatsApp, envío, portada, logo y categorías.</p>
        </div>
        <Link to="/admin/ajustes" className="btn-oro">
          Ir a Ajustes
        </Link>
      </Card>
    </>
  );
}

/** Modo "Próximamente": mientras está activado, la tienda muestra solo un formulario para avisar cuando abra. */
function ComingSoonCard({ settings, onMessage, onSaved }: { settings: Settings; onMessage: (m: Msg) => void; onSaved: () => Promise<void> }) {
  const [on, setOn] = useState(settings.comingSoon);
  const [text, setText] = useState(settings.comingSoonText);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await repo.saveSettings({ comingSoon: on, comingSoonText: text.trim() });
      await onSaved();
      onMessage({ ok: true, text: on ? "Listo: la tienda muestra “Muy pronto”." : "Listo: la tienda está visible para todos." });
    } catch (err) {
      onMessage({ ok: false, text: err instanceof Error ? err.message : "No se pudo guardar." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className={`mb-4 ${settings.comingSoon ? "border-calabaza-400" : ""}`}>
      <h2 className={sectionTitle}>Próximamente</h2>
      <p className="mt-1 text-sm text-crema/70">
        Activado, los clientes no ven el catálogo: solo “Muy pronto” y un formulario para que dejen su WhatsApp. Desactivalo cuando quieras abrir la tienda.
      </p>
      <form onSubmit={save} className="mt-3 grid gap-3">
        <label className="flex min-h-11 items-center gap-3 text-base font-semibold">
          <input type="checkbox" className="h-5 w-5 accent-[#C9A66B]" checked={on} onChange={(e) => setOn(e.target.checked)} />
          Modo “Próximamente” activado
        </label>
        <div className="grid gap-1.5">
          <label htmlFor="cs-text" className={labelText}>
            Frase para el cliente
          </label>
          <textarea id="cs-text" className="campo" rows={2} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={busy} className="btn-oro">
            {busy ? "Guardando…" : "Guardar"}
          </button>
          <Link to="/admin/interesados" className="btn-oro">
            Ver interesados
          </Link>
        </div>
      </form>
    </Card>
  );
}

/** "Pausar ahora": pausa manual, con fecha de reapertura opcional y el mensaje para el cliente. */
function PauseNow({ settings, onMessage, onSaved }: { settings: Settings; onMessage: (m: Msg) => void; onSaved: () => Promise<void> }) {
  // Si la fecha de reapertura ya pasó, la pausa terminó sola: el formulario arranca destildado.
  const active = settings.storeOpen !== true && !storeStatus({ ...settings, pauses: [] }).open;
  const [pause, setPause] = useState(active);
  const [until, setUntil] = useState(active ? isoToArgentinaInput(settings.pausedUntil) : "");
  const [message, setMessage] = useState(settings.closedMessage);
  const [busy, setBusy] = useState(false);

  async function save() {
    let pausedUntil: string | null = null;
    if (pause && until) {
      pausedUntil = argentinaToIso(until);
      if (!pausedUntil) return onMessage({ ok: false, text: "La fecha de reapertura no es válida." });
      if (Date.parse(pausedUntil) <= Date.now()) {
        return onMessage({ ok: false, text: "La fecha de reapertura ya pasó. Elegí una fecha futura o dejala vacía." });
      }
    }
    setBusy(true);
    try {
      await repo.saveSettings({ storeOpen: !pause, pausedUntil, closedMessage: message.trim() });
      await onSaved();
      onMessage({ ok: true, text: pause ? "Listo: la tienda quedó pausada." : "Listo: la tienda está abierta." });
    } catch (e) {
      onMessage({ ok: false, text: e instanceof Error ? e.message : "No se pudo guardar." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="grid gap-4"
      >
        <h2 className={sectionTitle}>Pausar ahora</h2>

        <label className="flex min-h-11 items-center gap-3 text-base font-medium">
          <input type="checkbox" checked={pause} onChange={(e) => setPause(e.target.checked)} className="h-5 w-5 accent-oro" />
          Pausar ahora
        </label>

        <label className="grid gap-1.5">
          <span className={labelText}>Se reabre el (opcional)</span>
          <input
            type="datetime-local"
            value={until}
            disabled={!pause}
            onChange={(e) => setUntil(e.target.value)}
            className="campo disabled:opacity-50"
          />
          <span className="text-xs text-crema/70">
            Hora de Argentina. Si lo dejás vacío, sigue pausada hasta que la reabras a mano.
          </span>
        </label>

        <label className="grid gap-1.5">
          <span className={labelText}>Mensaje para el cliente</span>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={2}
            maxLength={200}
            placeholder="Estamos tomando un descanso. Volvemos pronto."
            className="campo"
          />
          <span className="text-xs text-crema/70">Se muestra arriba de la tienda mientras esté pausada (manual o programada).</span>
        </label>

        <div>
          <button disabled={busy} className="btn-oro">
            {busy ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </Card>
  );
}

const toDraft = (settings: Settings): DraftPause[] =>
  settings.pauses.map((p) => ({ start: isoToArgentinaInput(p.start), end: isoToArgentinaInput(p.end) }));

/** Hora de Argentina de la próxima hora en punto, en el formato del campo. */
function nextFullHour(addHours = 0) {
  const t = Math.ceil(Date.now() / 3_600_000) * 3_600_000 + addHours * 3_600_000;
  return isoToArgentinaInput(new Date(t).toISOString());
}

/** "Pausas programadas": hasta 5. La tienda se pausa y se reabre sola. */
function ScheduledPauses({
  settings,
  now,
  onMessage,
  onSaved,
}: {
  settings: Settings;
  now: number;
  onMessage: (m: Msg) => void;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<DraftPause[]>(() => toDraft(settings));
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(settings));

  const patch = (index: number, change: Partial<DraftPause>) =>
    setDraft((all) => all.map((p, i) => (i === index ? { ...p, ...change } : p)));

  async function save() {
    const pauses = draft.map((p) => ({ start: argentinaToIso(p.start) ?? "", end: argentinaToIso(p.end) ?? "" }));
    const error = validatePauses(pauses);
    if (error) return onMessage({ ok: false, text: error });
    setBusy(true);
    try {
      await repo.saveSettings({ pauses });
      await onSaved();
      onMessage({ ok: true, text: pauses.length ? "Pausas guardadas." : "Se borraron todas las pausas." });
    } catch (e) {
      onMessage({ ok: false, text: e instanceof Error ? e.message : "No se pudo guardar." });
    } finally {
      setBusy(false);
    }
  }

  function stateOf(p: DraftPause) {
    const start = argentinaToIso(p.start);
    const end = argentinaToIso(p.end);
    if (!start || !end) return null;
    if (now >= Date.parse(end)) return { label: "Terminada", style: "border-crema/30 text-crema/70" };
    if (now >= Date.parse(start)) return { label: "En curso", style: "border-calabaza-400 text-calabaza-400" };
    return { label: "Programada", style: "border-oro/60 text-oro" };
  }

  return (
    <Card className="mt-4 grid gap-4">
      <div>
        <h2 className={sectionTitle}>Pausas programadas</h2>
        <p className="text-sm text-crema/70">
          La tienda se pausa y se reabre sola en estas fechas (por ejemplo, unas vacaciones). Hasta {MAX_PAUSES} pausas, en hora de Argentina.
        </p>
      </div>

      {draft.length === 0 ? (
        <p className="text-sm text-crema/70">No hay pausas programadas.</p>
      ) : (
        <ul className="grid gap-3">
          {draft.map((p, index) => {
            const state = stateOf(p);
            return (
              <li key={index} className="grid gap-3 border border-oro/25 p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="flex items-center gap-2 font-semibold">
                    Pausa {index + 1}
                    {state && <span className={`border px-2 py-0.5 text-xs font-medium uppercase tracking-[0.1em] ${state.style}`}>{state.label}</span>}
                  </p>
                  <button
                    type="button"
                    onClick={() => setDraft((all) => all.filter((_, i) => i !== index))}
                    className="btn-peligro min-h-11 px-3"
                    aria-label={`Borrar la pausa ${index + 1}`}
                  >
                    Borrar
                  </button>
                </div>
                <div className="grid gap-3 min-[460px]:grid-cols-2">
                  <label className="grid gap-1.5">
                    <span className={labelText}>Desde</span>
                    <input type="datetime-local" value={p.start} onChange={(e) => patch(index, { start: e.target.value })} className="campo" />
                  </label>
                  <label className="grid gap-1.5">
                    <span className={labelText}>Hasta</span>
                    <input type="datetime-local" value={p.end} onChange={(e) => patch(index, { end: e.target.value })} className="campo" />
                  </label>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={draft.length >= MAX_PAUSES}
          onClick={() => setDraft((all) => [...all, { start: nextFullHour(), end: nextFullHour(2) }])}
          className="btn-oro"
        >
          Agregar pausa
        </button>
        <button type="button" disabled={busy || !dirty} onClick={() => void save()} className="btn-oro bg-oro text-noche">
          {busy ? "Guardando…" : "Guardar pausas"}
        </button>
        {draft.length >= MAX_PAUSES && <span className="text-xs text-crema/70">Ya tenés las {MAX_PAUSES} pausas posibles.</span>}
      </div>
      {dirty && <p className="text-sm text-calabaza-400">Hay cambios sin guardar. Tocá "Guardar pausas" para aplicarlos.</p>}
    </Card>
  );
}
