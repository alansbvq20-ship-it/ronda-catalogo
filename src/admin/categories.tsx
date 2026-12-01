import { useState } from "react";
import { repo } from "../shared/repo";
import { slugify } from "../shared/slug";
import type { Category } from "../shared/types";
import { useAsync } from "../shared/use-async";
import { Card, inputClass } from "./ui";

/** Administrador de categorías (los "rubros"): crear, renombrar, ordenar y borrar. Lo usan Ajustes y Productos. */
export function CategoriesManager({
  onMessage,
  onChange,
  title = "Categorías",
}: {
  onMessage: (m: { ok: boolean; text: string }) => void;
  onChange?: () => void; // se llama después de cada cambio guardado
  title?: string;
}) {
  const { data, reload } = useAsync(() => repo.listCategories());
  const [name, setName] = useState("");

  async function act(action: () => Promise<void>) {
    try {
      await action();
      reload();
      onChange?.();
    } catch (e) {
      onMessage({ ok: false, text: e instanceof Error ? e.message : "Ocurrió un error." });
    }
  }

  const add = () => {
    const slug = slugify(name);
    if (!slug) return;
    if (data?.some((c) => c.slug === slug)) return onMessage({ ok: false, text: "Ya existe esa categoría." });
    void act(async () => {
      await repo.saveCategory({ slug, name: name.trim(), sort: (data?.length ?? 0) + 1 });
      setName("");
    });
  };

  const move = (list: Category[], index: number, dir: -1 | 1) => {
    const other = list[index + dir];
    if (!other) return;
    const current = list[index];
    void act(async () => {
      await repo.saveCategory({ ...current, sort: other.sort });
      await repo.saveCategory({ ...other, sort: current.sort });
    });
  };

  return (
    <Card className="grid gap-3">
      <h2 className="font-display text-2xl font-semibold text-oro">{title}</h2>
      <ul className="divide-y divide-oro/15">
        {data?.map((c, i) => (
          <li key={c.slug} className="flex items-center gap-2 py-2">
            <input
              defaultValue={c.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && void act(() => repo.saveCategory({ ...c, name: e.target.value.trim() }))}
              className="min-w-0 flex-1 border border-transparent bg-transparent px-2 py-1 hover:border-oro/40 focus:border-oro focus:outline-none"
            />
            <button onClick={() => move(data, i, -1)} disabled={i === 0} className="px-2 disabled:opacity-20" aria-label={`Subir ${c.name}`}>
              ↑
            </button>
            <button onClick={() => move(data, i, 1)} disabled={i === data.length - 1} className="px-2 disabled:opacity-20" aria-label={`Bajar ${c.name}`}>
              ↓
            </button>
            <button
              onClick={() => confirm(`¿Borrar la categoría "${c.name}"?`) && void act(() => repo.deleteCategory(c.slug))}
              className="px-2 text-sm text-red-300"
              aria-label={`Borrar ${c.name}`}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nueva categoría" className={inputClass} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button onClick={add} className="btn-oro shrink-0 px-4">
          Agregar
        </button>
      </div>
    </Card>
  );
}
