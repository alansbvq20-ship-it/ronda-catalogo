import { MAX_VARIANTS } from "../shared/variants";
import { inputClass } from "./ui";

/** Una variante mientras se edita: precio y stock son texto (así se puede dejar vacío). */
export type VariantDraft = { id: string; name: string; price: string; stock: string; photo: number | null };

export const newVariantId = () => `v${Math.random().toString(36).slice(2, 8)}`;

/**
 * Variantes del producto: "Color: Negro / Marrón", "Tamaño: 500 g / 1 kg".
 * Precio vacío = usa el del producto. El stock se controla por variante (si el producto controla stock).
 */
export function VariantsEditor({
  label,
  onLabel,
  variants,
  onChange,
  trackStock,
  photoCount,
}: {
  label: string;
  onLabel: (label: string) => void;
  variants: VariantDraft[];
  onChange: (variants: VariantDraft[]) => void;
  trackStock: boolean;
  photoCount: number;
}) {
  const patch = (index: number, changes: Partial<VariantDraft>) =>
    onChange(variants.map((v, i) => (i === index ? { ...v, ...changes } : v)));

  return (
    <fieldset className="grid gap-3 border border-oro/25 p-3">
      <legend className="px-1 text-sm font-medium">Variantes (opcional)</legend>
      {variants.length === 0 ? (
        <p className="text-xs text-crema/70">
          Para un mismo producto en varios colores o tamaños. Cada variante puede tener su precio, su stock y su foto.
        </p>
      ) : (
        <>
          <label className="grid gap-1 text-sm font-medium">
            ¿Qué se elige?
            <input value={label} onChange={(e) => onLabel(e.target.value)} maxLength={20} placeholder="Color, Tamaño…" className={inputClass} />
          </label>
          <ul className="grid gap-3">
            {variants.map((v, i) => (
              <li key={v.id} className="grid gap-2 border border-oro/20 p-2">
                <div className="flex items-end gap-2">
                  <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">
                    Nombre
                    <input
                      value={v.name}
                      onChange={(e) => patch(i, { name: e.target.value })}
                      maxLength={30}
                      placeholder="Ej.: Negro"
                      aria-label={`Nombre de la variante ${i + 1}`}
                      className={inputClass}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => onChange(variants.filter((_, j) => j !== i))}
                    aria-label={`Quitar la variante ${v.name || i + 1}`}
                    className="grid h-11 w-11 shrink-0 place-items-center border border-oro/30 text-crema"
                  >
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1 text-xs font-medium">
                    Precio ($)
                    <input
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      value={v.price}
                      onChange={(e) => patch(i, { price: e.target.value })}
                      placeholder="Del producto"
                      className={inputClass}
                    />
                  </label>
                  {trackStock && (
                    <label className="grid gap-1 text-xs font-medium">
                      Stock
                      <input type="number" min={0} step={1} inputMode="numeric" value={v.stock} onChange={(e) => patch(i, { stock: e.target.value })} className={inputClass} />
                    </label>
                  )}
                </div>
                {photoCount > 0 && (
                  <label className="grid gap-1 text-xs font-medium">
                    Foto de esta variante
                    <select
                      value={v.photo !== null && v.photo < photoCount ? String(v.photo) : ""}
                      onChange={(e) => patch(i, { photo: e.target.value === "" ? null : Number(e.target.value) })}
                      className={inputClass}
                    >
                      <option value="">Sin foto propia</option>
                      {Array.from({ length: photoCount }, (_, n) => (
                        <option key={n} value={n}>
                          Foto {n + 1}
                          {n === 0 ? " (principal)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {variants.length < MAX_VARIANTS && (
        <button
          type="button"
          onClick={() => onChange([...variants, { id: newVariantId(), name: "", price: "", stock: trackStock ? "0" : "", photo: null }])}
          className="min-h-11 justify-self-start border border-oro/30 px-4 text-sm"
        >
          + Agregar {variants.length === 0 ? "variante" : "otra"}
        </button>
      )}
    </fieldset>
  );
}
