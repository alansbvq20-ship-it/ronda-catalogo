import { activeZones, formatDeliveryDate, nextDeliveryDates, OTHER_ZONE_ID, resolveDelivery, type DeliveryChoice } from "../shared/delivery";
import { formatARS } from "../shared/format";
import type { Settings } from "../shared/types";

export const EMPTY_CHOICE: DeliveryChoice = { zoneId: "", locality: "", deliveryDate: null };

/**
 * "¿Dónde lo recibís?": el cliente elige su localidad (agrupadas por zona) y ve el costo del envío y cuándo se lo llevamos.
 * Si la zona tiene varios días posibles, elige entre las próximas fechas. "Otra localidad" se coordina por WhatsApp.
 */
export function DeliveryChooser({
  settings,
  subtotal,
  choice,
  onChange,
}: {
  settings: Settings;
  subtotal: number;
  choice: DeliveryChoice;
  onChange: (choice: DeliveryChoice) => void;
}) {
  const zones = activeZones(settings);
  const zone = zones.find((z) => z.id === choice.zoneId);
  const other = choice.zoneId === OTHER_ZONE_ID;
  const dates = zone ? nextDeliveryDates(zone, settings, Date.now(), 3) : [];
  const resolved = resolveDelivery(settings, choice, subtotal);
  const ok = !("error" in resolved);

  function pick(value: string) {
    if (value === "") return onChange(EMPTY_CHOICE);
    if (value === OTHER_ZONE_ID) return onChange({ zoneId: OTHER_ZONE_ID, locality: "", deliveryDate: null });
    const [zoneId, locality] = value.split("|");
    const z = zones.find((x) => x.id === zoneId);
    onChange({ zoneId, locality, deliveryDate: z ? (nextDeliveryDates(z, settings, Date.now(), 1)[0] ?? null) : null });
  }

  const selectValue = other ? OTHER_ZONE_ID : choice.zoneId ? `${choice.zoneId}|${choice.locality}` : "";
  const free = zone && zone.freeFrom > 0 && subtotal >= zone.freeFrom;

  return (
    <div className="grid gap-3">
      <label className="grid gap-1.5">
        <span className="etiqueta text-crema/80">Tu localidad</span>
        <select value={selectValue} onChange={(e) => pick(e.target.value)} required className="campo" aria-label="Tu localidad">
          <option value="">Elegí tu localidad…</option>
          {zones.map((z) => (
            <optgroup key={z.id} label={z.name}>
              {z.localities.map((l) => (
                <option key={l} value={`${z.id}|${l}`}>
                  {l}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={OTHER_ZONE_ID}>Otra localidad…</option>
        </select>
      </label>

      {other && (
        <input
          value={choice.locality}
          onChange={(e) => onChange({ ...choice, locality: e.target.value })}
          placeholder="¿En qué localidad vivís?"
          maxLength={80}
          required
          aria-label="Tu localidad"
          className="campo"
        />
      )}

      {zone && dates.length > 1 && (
        <fieldset className="grid gap-2">
          <legend className="etiqueta mb-1 text-crema/80">¿Qué día te lo llevamos?</legend>
          {dates.map((date) => (
            <label key={date} className={`flex min-h-11 cursor-pointer items-center gap-3 border p-3 ${choice.deliveryDate === date ? "border-oro bg-oro/10" : "border-oro/60"}`}>
              <input type="radio" name="deliveryDate" checked={choice.deliveryDate === date} onChange={() => onChange({ ...choice, deliveryDate: date })} className="h-4 w-4 accent-oro" />
              <span className="text-sm font-medium first-letter:uppercase">{formatDeliveryDate(date)}</span>
            </label>
          ))}
        </fieldset>
      )}

      {zone && dates.length === 0 && (
        <p role="alert" className="border border-calabaza-400/60 p-3 text-sm text-calabaza-400">
          Por ahora no hay fechas de reparto para esta zona. Escribinos por WhatsApp y lo coordinamos.
        </p>
      )}

      {ok && zone && choice.deliveryDate && (
        <p className="border border-oro/30 bg-oro/5 p-3 text-sm">
          <span className="font-semibold text-oro">Te lo llevamos el {formatDeliveryDate(choice.deliveryDate)}</span>
          {zone.hours ? `, ${zone.hours}` : ""}.{" "}
          {resolved.cost > 0 ? `Envío ${formatARS(resolved.cost)}.` : "Envío gratis."}
          {zone.freeFrom > 0 && !free && resolved.cost > 0 && <span className="block text-crema/75">Gratis desde {formatARS(zone.freeFrom)}.</span>}
        </p>
      )}

      {ok && other && (
        <p className="border border-oro/30 bg-oro/5 p-3 text-sm">
          {resolved.toCoordinate
            ? "El envío y el día los coordinamos por WhatsApp después de que mandes el pedido."
            : `Envío ${formatARS(resolved.cost)}. El día lo coordinamos por WhatsApp.`}
        </p>
      )}
    </div>
  );
}
