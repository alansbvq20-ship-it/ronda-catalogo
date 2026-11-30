import { createContext, useContext } from "react";
import { repo } from "../shared/repo";
import { useAsync } from "../shared/use-async";
import type { Category, Product, Settings } from "../shared/types";

// Carga el catálogo UNA vez al entrar (ajustes, categorías y productos) y lo
// comparte con todas las páginas de la tienda. Menos lecturas a Firestore.

type Catalog = {
  settings: Settings;
  categories: Category[];
  products: Product[];
  reload: () => void;
};

const CatalogContext = createContext<Catalog | null>(null);

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const { data, error, loading, reload } = useAsync(async () => {
    const [settings, categories, products] = await Promise.all([
      repo.getSettings(),
      repo.listCategories(),
      repo.listProducts(),
    ]);
    return { settings, categories, products };
  });

  if (loading) {
    return <div className="grid min-h-dvh place-items-center text-black/50">Cargando catálogo…</div>;
  }
  if (error || !data) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="font-display text-2xl">No pudimos cargar el catálogo</p>
          <p className="mt-2 text-sm text-black/60">{error?.message}</p>
          <button onClick={reload} className="mt-4 rounded-full bg-yerba-700 px-5 py-2 text-white">
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return <CatalogContext.Provider value={{ ...data, reload }}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error("useCatalog tiene que usarse dentro de <CatalogProvider>");
  return ctx;
}
