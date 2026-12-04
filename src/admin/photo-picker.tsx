import { useState } from "react";
import { ProductImage } from "../shared/product-image";
import { MAX_PRODUCT_PHOTOS } from "../shared/types";
import { compressImage } from "./image";

/**
 * Fotos de un producto (hasta 5). La primera es la principal.
 * - "Sacar foto" abre la cámara del celular directo; "Galería" deja elegir una o varias.
 * - Cada foto se comprime con compressImage antes de guardarse.
 */
export function PhotoPicker({
  photos,
  onChange,
  name,
  category,
  onError,
}: {
  photos: string[];
  onChange: (photos: string[]) => void;
  name: string;
  category: string;
  onError: (message: string | null) => void;
}) {
  const [working, setWorking] = useState(false);
  const full = photos.length >= MAX_PRODUCT_PHOTOS;

  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    onError(null);
    setWorking(true);
    try {
      const room = MAX_PRODUCT_PHOTOS - photos.length;
      const chosen = Array.from(files).slice(0, room);
      const added: string[] = [];
      for (const file of chosen) added.push(await compressImage(file));
      onChange([...photos, ...added]);
      if (files.length > room) onError(`Un producto puede tener hasta ${MAX_PRODUCT_PHOTOS} fotos: se usaron las primeras ${room}.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : "No se pudo usar la foto.");
    } finally {
      setWorking(false);
    }
  }

  function move(index: number, to: number) {
    const next = [...photos];
    [next[index], next[to]] = [next[to], next[index]];
    onChange(next);
  }

  const botonClass =
    "flex min-h-11 cursor-pointer items-center justify-center border border-oro/30 bg-panel px-3 py-2.5 text-center text-sm font-medium aria-disabled:pointer-events-none aria-disabled:opacity-40";
  const iconoClass = "grid h-9 w-9 place-items-center bg-noche/85 text-crema disabled:opacity-30";

  return (
    <div className="grid gap-3">
      {photos.length === 0 ? (
        <div className="aspect-square overflow-hidden bg-noche">
          <ProductImage name={name} category={category} image={null} className="h-full w-full" />
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {photos.map((photo, i) => (
            <li key={photo.slice(-40) + i} className={`relative aspect-square overflow-hidden bg-noche ${i === 0 ? "col-span-2" : ""}`}>
              <img src={photo} alt={`Foto ${i + 1} de ${name || "producto"}`} className="h-full w-full object-cover" />
              {i === 0 && (
                <span className="absolute left-0 top-0 bg-oro px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-noche">Principal</span>
              )}
              <div className="absolute inset-x-0 bottom-0 flex justify-between p-1.5">
                <div className="flex gap-1">
                  <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Mover la foto ${i + 1} antes`} className={iconoClass}>
                    ←
                  </button>
                  <button type="button" disabled={i === photos.length - 1} onClick={() => move(i, i + 1)} aria-label={`Mover la foto ${i + 1} después`} className={iconoClass}>
                    →
                  </button>
                </div>
                <button type="button" onClick={() => onChange(photos.filter((_, j) => j !== i))} aria-label={`Quitar la foto ${i + 1}`} className={iconoClass}>
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label aria-disabled={full || working} className={botonClass}>
          Sacar foto
          <input type="file" accept="image/*" capture="environment" disabled={full || working} className="sr-only" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
        </label>
        <label aria-disabled={full || working} className={botonClass}>
          Galería
          <input type="file" accept="image/*" multiple disabled={full || working} className="sr-only" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
        </label>
      </div>
      <p className="text-xs text-crema/60" role="status">
        {working
          ? "Procesando foto…"
          : `${photos.length} de ${MAX_PRODUCT_PHOTOS} fotos. La primera es la principal: con las flechas las ordenás. Se recortan cuadradas y se comprimen solas.`}
      </p>
    </div>
  );
}
