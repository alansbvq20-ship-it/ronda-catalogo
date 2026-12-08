import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import "../shared/oscuro.css";
import { initAnalytics } from "./analytics";
import { CatalogProvider, useCatalog } from "./catalog";
import { CartProvider } from "./cart";
import { Layout } from "./layout";
import { HomePage } from "./pages/home";
import { ProductPage } from "./pages/product";
import { CartPage } from "./pages/cart";
import { CuidadosPage } from "./pages/cuidados";
import { ComingSoonPage } from "./pages/coming-soon";
import { NotFound } from "./pages/not-found";

// Punto de entrada de la TIENDA (lo que ve el cliente).

/** Con el modo "Próximamente" activado (en el panel, Tienda), el cliente ve solo esa pantalla. */
function App() {
  const { settings } = useCatalog();
  // Meta Pixel / Google Analytics: se activan solo si hay IDs cargados en Ajustes
  useEffect(() => {
    initAnalytics(settings);
  }, [settings.metaPixelId, settings.googleAnalyticsId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (settings.comingSoon) return <ComingSoonPage />;
  return (
    <CartProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="p/:slug" element={<ProductPage />} />
          <Route path="guia/cuidados" element={<CuidadosPage />} />
          <Route path="guia/curar-mate" element={<Navigate to="/guia/cuidados" replace />} />
          <Route path="carrito" element={<CartPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </CartProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <CatalogProvider>
        <App />
      </CatalogProvider>
    </BrowserRouter>
  </StrictMode>,
);
