import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import "../shared/oscuro.css";
import { AuthGate } from "./auth";
import { OrdersProvider } from "./orders-context";
import { AdminLayout } from "./layout";
import { OrdersPage } from "./pages/orders";
import { OrderPage } from "./pages/order";
import { NewOrderPage } from "./pages/order-new";
import { DashboardPage } from "./pages/dashboard";
import { ProductsPage } from "./pages/products";
import { ProductEditPage } from "./pages/product-edit";
import { SettingsPage } from "./pages/settings";
import { StorePage } from "./pages/store";
import { InterestedPage } from "./pages/interested";

// Punto de entrada del PANEL (la app que instalás en tu celular).

// Service worker: necesario para que el panel se pueda instalar como app.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" }).catch(() => {});
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthGate>
        <OrdersProvider>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/pedidos" replace />} />
              <Route path="pedidos" element={<OrdersPage />} />
              <Route path="pedidos/nuevo" element={<NewOrderPage />} />
              <Route path="pedidos/:id" element={<OrderPage />} />
              <Route path="ventas" element={<DashboardPage />} />
              <Route path="productos" element={<ProductsPage />} />
              <Route path="productos/nuevo" element={<ProductEditPage />} />
              <Route path="productos/:id" element={<ProductEditPage />} />
              <Route path="tienda" element={<StorePage />} />
              <Route path="interesados" element={<InterestedPage />} />
              <Route path="ajustes" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/admin/pedidos" replace />} />
            </Route>
          </Routes>
        </OrdersProvider>
      </AuthGate>
    </BrowserRouter>
  </StrictMode>,
);
