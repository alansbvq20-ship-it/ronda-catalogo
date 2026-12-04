import { useState } from "react";
import { MAX_ZONES, validateZones, WEEKDAY_SHORT } from "../shared/delivery";
import { repo } from "../shared/repo";
import { seedZones } from "../shared/seed";
import type { DeliveryZone, Settings } from "../shared/types";
import { Card } from "./ui";

type Msg = { ok: boolean; text: string };

/** Una zona mientras se edita: las localidades son un texto (una por línea o separadas por coma), y los montos, texto. */
type ZoneDraft = Omit<DeliveryZone, "localities" | "cost" | "freeFrom"> & { localities: string; cost: string; freeFrom: string };

const toDraft = (z: DeliveryZone): ZoneDraft => ({ ...z, localities: z.localities.join("\n"), cost: String(z.cost), freeFrom: String(z.freeFrom) });
const newZoneId = () => `z${Math.random().toString(36).slice(2, 8)}`;
const splitLocalities = (text: string) => [...new Set(text.split(/[\n,;]/).map((l) => l.trim()).filter(Boolean))];
const number = (text: string) => (text.trim() === "" ? 0 : Number(text));

const labelText = "etiqueta text-crema/80";

/**
 * Tienda > Zonas de reparto: qué localidades se visitan cada día de la semana, con su costo.
 * El cliente elige su localidad y ve el costo y la próxima fecha de entrega.
 */
export function ZonesEditor({ settings, onMessage, onSaved }: { settings: Settings; onMessage: (m: Msg) => void; onSaved: () => Promise<void> }) {
  const [zones, setZones] = useState<ZoneDraft[]>(() => settings.deliveryZones.map(toDraft));
  const [cutoff, setCutoff] = useState(String(settings.orderCutoffHour));
  const [otherMode, setOtherMode] = useState(settings.otherLocalityMode);
  const [otherCost, setOtherCost] = useState(String(settings.otherLocalityCost));
  const [busy, setBusy] = useState(false);

  const noneSaved = settings.deliveryZones.length === 0;
  const patch = (index: number, changes: Partial<ZoneDraft>) => setZones((all) => all.map((z, i) => (i === index ? { ...z, ...changes } : z)));

  async function save() {
    const changes = {
      deliveryZones: zones.map((z) => ({
        id: z.id,
        name: z.name.trim(),
        localities: splitLocalities(z.localities),
        days: [...z.days].sort(),
        cost: number(z.cost),
        freeFrom: number(z.freeFrom),
        hours: z.hours.trim().slice(0, 40),
        active: z.active,
      })),
      orderCutoffHour: number(cutoff),
      otherLocalityMode: otherMode,
      otherLocalityCost: otherMode === "fijo" ? number(otherCost) : 0,
    };
    const problem = validateZones(changes);
    if (problem) return onMessage({ ok: false, text: problem });
    setBusy(true);
    try {
      await repo.saveSettings(changes);
      await onSaved();
      onMessage({ ok: true, text: changes.deliveryZones.length ? "Listo: se guardaron las zonas de reparto." : "Listo: sin zonas, el envío vuelve a ser el fijo de Ajustes." });
    } catch (e) {
      onMessage({ ok: false, text: e instanceof Error ? e.message : "No se pudieron guardar las zonas." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-4 grid gap-4">
      <div>
        <h2 className="font-display text-2xl font-semibold text-oro">Zonas de reparto</h2>
        <p className="text-sm text-crema/70">
          Cada zona se visita ciertos días. El cliente elige su localidad y ve el costo y la próxima fecha en que le llevás el pedido.
        </p>
      </div>

      {noneSaved && (
        <div className="grid gap-2 border border-calabaza-400/60 p-3 text-sm">
          <p>
            Todavía no hay zonas guardadas: la tienda cobra el envío fijo que está en Ajustes y todos los pedidos se reparten "a coordinar".
          </p>
          {zones.length === 0 && (
            <button type="button" onClick={() => setZones(seedZones.map(toDraft))} className="btn-oro justify-self-start">
              Cargar las zonas iniciales
            </button>
          )}
        </div>
      )}

      <ul className="grid gap-4">
        {zones.map((z, i) => (
          <li key={z.id} className={`grid gap-3 border p-3 ${z.active ? "border-oro/30" : "border-oro/15 opacity-70"}`}>
            <div className="flex items-end gap-2">
              <label className="grid min-w-0 flex-1 gap-1.5">
                <span className={labelText}>Nombre de la zona</span>
                <input value={z.name} onChange={(e) => patch(i, { name: e.target.value })} maxLength={40} placeholder="Zona Sur" className="campo" />
              </label>
              <button
                type="button"
                onClick={() => setZones((all) => all.filter((_, j) => j !== i))}
                aria-label={`Quitar la zona ${z.name || i + 1}`}
                className="grid h-11 w-11 shrink-0 place-items-center border border-oro/30"
              >
                ✕
              </button>
            </div>

            <label className="grid gap-1.5">
              <span className={labelText}>Localidades (una por línea)</span>
              <textarea
                value={z.localities}
                onChange={(e) => patch(i, { localities: e.target.value })}
                rows={4}
                placeholder={"Quilmes\nBernal\nEzpeleta"}
                className="campo"
              />
              <span className="text-xs text-crema/70">Es la lista que ve el cliente para elegir dónde vive.</span>
            </label>

            <fieldset className="grid gap-1.5">
              <legend className={`${labelText} mb-1`}>Días de reparto</legend>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                  const on = z.days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={on}
                      onClick={() => patch(i, { days: on ? z.days.filter((d) => d !== day) : [...z.days, day] })}
                      className={`min-h-11 min-w-12 border px-3 text-sm ${on ? "border-oro bg-oro font-semibold text-noche" : "border-oro/40"}`}
                    >
                      {WEEKDAY_SHORT[day]}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5">
                <span className={labelText}>Envío ($)</span>
                <input type="number" min={0} step={1} inputMode="numeric" value={z.cost} onChange={(e) => patch(i, { cost: e.target.value })} className="campo" />
                <span className="text-xs text-crema/70">0 = gratis</span>
              </label>
              <label className="grid gap-1.5">
                <span className={labelText}>Gratis desde ($)</span>
                <input type="number" min={0} step={1} inputMode="numeric" value={z.freeFrom} onChange={(e) => patch(i, { freeFrom: e.target.value })} className="campo" />
                <span className="text-xs text-crema/70">0 = nunca</span>
              </label>
            </div>

            <label className="grid gap-1.5">
              <span className={labelText}>Horario aproximado</span>
              <input value={z.hours} onChange={(e) => patch(i, { hours: e.target.value })} maxLength={40} placeholder="de 14 a 20 h" className="campo" />
            </label>

            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={z.active} onChange={(e) => patch(i, { active: e.target.checked })} className="h-5 w-5 accent-oro" />
              Zona activa (si la apagás, los clientes no la ven)
            </label>
          </li>
        ))}
      </ul>

      <button
        type="button"
        disabled={zones.length >= MAX_ZONES}
        onClick={() => setZones((all) => [...all, { id: newZoneId(), name: "", localities: "", days: [], cost: "0", freeFrom: "0", hours: "", active: true }])}
        className="btn-oro justify-self-start"
      >
        Agregar zona
      </button>

      <div className="grid gap-4 border-t border-oro/20 pt-4">
        <label className="grid gap-1.5">
          <span className={labelText}>Hora límite de pedidos</span>
          <select value={cutoff} onChange={(e) => setCutoff(e.target.value)} className="campo">
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {h} h
              </option>
            ))}
          </select>
          <span className="text-xs text-crema/70">
            Se pide hasta esta hora del día ANTERIOR al reparto (ej.: 20 h = para el jueves, hasta el miércoles a las 20). Después, ese día ya no se ofrece.
          </span>
        </label>

        <fieldset className="grid gap-2">
          <legend className={`${labelText} mb-1`}>Otra localidad (la que no está en ninguna zona)</legend>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="radio" checked={otherMode === "coordinar"} onChange={() => setOtherMode("coordinar")} className="h-4 w-4 accent-oro" />
            El envío se coordina por WhatsApp (sin día fijo)
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="radio" checked={otherMode === "fijo"} onChange={() => setOtherMode("fijo")} className="h-4 w-4 accent-oro" />
            Costo fijo (sin día fijo)
          </label>
          {otherMode === "fijo" && (
            <input
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={otherCost}
              onChange={(e) => setOtherCost(e.target.value)}
              aria-label="Costo de envío a otra localidad"
              className="campo"
            />
          )}
        </fieldset>
      </div>

      <button type="button" disabled={busy} onClick={() => void save()} className="btn-oro bg-oro text-noche">
        {busy ? "Guardando…" : "Guardar zonas"}
      </button>
    </Card>
  );
}
