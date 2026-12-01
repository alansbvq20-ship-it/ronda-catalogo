import { createContext, useContext, useEffect, useState } from "react";
import { repo } from "../shared/repo";
import type { Category, Product, Settings } from "../shared/types";

// El catálogo (ajustes, categorías y productos) se escucha EN VIVO: cuando cambia el stock, un precio,
// se oculta un producto o se pausa la tienda, la pantalla se actualiza sola, sin recargar.
// Se comparte con todas las páginas de la tienda.

type Catalog = {
  settings: Settings;
  categories: Category[];
  products: Product[];
  reload: () => void; // vuelve a conectarse (por si falló la conexión)
};

const CatalogContext = createContext<Catalog | null>(null);

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const fail = (e: Error) => setError(e);
    const stops = [
      repo.watchSettings((s) => { setSettings(s); setError(null); }, fail),
      repo.watchCategories(setCategories, fail),
      repo.watchProducts(setProducts, fail),
    ];
    return () => stops.forEach((stop) => stop());
  }, [attempt]);

  const reload = () => {
    setError(null);
    setSettings(null);
    setCategories(null);
    setProducts(null);
    setAttempt((n) => n + 1);
  };

  if (error && !(settings && categories && products)) {
    return (
      <div className="grid min-h-dvh place-items-center bg-noche p-6 text-center text-crema">
        <div>
          <p className="font-display text-3xl font-semibold">No pudimos cargar el catálogo</p>
          <p className="mt-2 text-sm text-crema/70">{error.message}</p>
          <button onClick={reload} className="btn-oro mt-6">
            Reintentar
          </button>
        </div>
      </div>
    );
  }
  if (!settings || !categories || !products) {
    return <div className="grid min-h-dvh place-items-center bg-noche text-sm uppercase tracking-[0.2em] text-crema/70">Cargando catálogo…</div>;
  }

  return <CatalogContext.Provider value={{ settings, categories, products, reload }}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error("useCatalog tiene que usarse dentro de <CatalogProvider>");
  return ctx;
}
