import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "../shared/oscuro.css";
import { CatalogProvider } from "./catalog";
import { CartProvider } from "./cart";
import { Layout } from "./layout";
import { HomePage } from "./pages/home";
import { ProductPage } from "./pages/product";
import { CartPage } from "./pages/cart";
import { CurarMatePage } from "./pages/curar-mate";
import { NotFound } from "./pages/not-found";

// Punto de entrada de la TIENDA (lo que ve el cliente).

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <CatalogProvider>
        <CartProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="p/:slug" element={<ProductPage />} />
              <Route path="guia/curar-mate" element={<CurarMatePage />} />
              <Route path="carrito" element={<CartPage />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </CartProvider>
      </CatalogProvider>
    </BrowserRouter>
  </StrictMode>,
);
