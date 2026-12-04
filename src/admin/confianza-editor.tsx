import { useState } from "react";
import { repo } from "../shared/repo";
import type { Faq, Settings } from "../shared/types";
import { Card, inputClass } from "./ui";

const MAX_PASOS = 5;
const MAX_FAQS = 10;

// Editor de "Cómo comprar" (pasos) y "Preguntas frecuentes": se muestran en la tienda.
export function ConfianzaEditor({
  settings,
  reloadSettings,
  onMessage,
}: {
  settings: Settings;
  reloadSettings: () => Promise<void>;
  onMessage: (m: { ok: boolean; text: string }) => void;
}) {
  const [steps, setSteps] = useState<string[]>(settings.howToBuy);
  const [faqs, setFaqs] = useState<Faq[]>(settings.faqs);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await repo.saveSettings({
        howToBuy: steps.map((s) => s.trim()).filter(Boolean).slice(0, MAX_PASOS),
        faqs: faqs.map((f) => ({ q: f.q.trim(), a: f.a.trim() })).filter((f) => f.q && f.a).slice(0, MAX_FAQS),
      });
      await reloadSettings();
      onMessage({ ok: true, text: "Cómo comprar y preguntas guardados." });
    } catch (err) {
      onMessage({ ok: false, text: err instanceof Error ? err.message : "No se pudo guardar." });
    } finally {
      setBusy(false);
    }
  }

  const botonChico = "min-h-11 border border-oro/60 px-3 text-xs font-semibold uppercase tracking-[0.12em] text-oro";

  return (
    <Card>
      <h2 className="font-display text-2xl font-semibold text-oro">Cómo comprar y preguntas</h2>
      <p className="mt-1 text-sm text-crema/70">Se muestran al final de la tienda. Escribí solo cosas que sean ciertas para tu negocio.</p>
      <form onSubmit={save} className="mt-4 grid gap-5">
        <fieldset className="grid gap-2">
          <legend className="etiqueta">Pasos de “Cómo comprar” (hasta {MAX_PASOS})</legend>
          {steps.map((s, i) => (
            <div key={i} className="flex gap-2">
              <input
                className={inputClass}
                value={s}
                maxLength={120}
                aria-label={`Paso ${i + 1}`}
                onChange={(e) => setSteps(steps.map((x, j) => (j === i ? e.target.value : x)))}
              />
              <button type="button" className={botonChico} aria-label={`Quitar paso ${i + 1}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
                Quitar
              </button>
            </div>
          ))}
          {steps.length < MAX_PASOS && (
            <button type="button" className={`${botonChico} justify-self-start`} onClick={() => setSteps([...steps, ""])}>
              + Agregar paso
            </button>
          )}
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="etiqueta">Preguntas frecuentes (hasta {MAX_FAQS})</legend>
          {faqs.map((f, i) => (
            <div key={i} className="grid gap-2 border border-oro/20 p-3">
              <input
                className={inputClass}
                value={f.q}
                maxLength={120}
                placeholder="Pregunta"
                aria-label={`Pregunta ${i + 1}`}
                onChange={(e) => setFaqs(faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))}
              />
              <textarea
                className={inputClass}
                rows={3}
                value={f.a}
                maxLength={500}
                placeholder="Respuesta"
                aria-label={`Respuesta ${i + 1}`}
                onChange={(e) => setFaqs(faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))}
              />
              <button type="button" className={`${botonChico} justify-self-start`} onClick={() => setFaqs(faqs.filter((_, j) => j !== i))}>
                Quitar pregunta
              </button>
            </div>
          ))}
          {faqs.length < MAX_FAQS && (
            <button type="button" className={`${botonChico} justify-self-start`} onClick={() => setFaqs([...faqs, { q: "", a: "" }])}>
              + Agregar pregunta
            </button>
          )}
        </fieldset>

        <button type="submit" disabled={busy} className="btn-oro">
          {busy ? "Guardando…" : "Guardar"}
        </button>
      </form>
    </Card>
  );
}
