import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

// En desarrollo (npm run dev), hace que /admin y /admin/lo-que-sea abran el panel.
// Publicado en Firebase Hosting, eso lo resuelven los "rewrites" de firebase.json.
function adminRewrite(): Plugin {
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    const path = req.url?.split("?")[0] ?? "";
    if (/^\/admin(\/[^.]*)?$/.test(path)) req.url = "/admin.html";
    next();
  };
  return {
    name: "admin-rewrite",
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  };
}

// Dos "páginas" separadas: la tienda (index.html) y el panel (admin.html).
// Así el cliente que entra desde Instagram no descarga el código del panel.
export default defineConfig({
  plugins: [react(), tailwindcss(), adminRewrite()],
  build: {
    rollupOptions: {
      input: {
        tienda: resolve(import.meta.dirname, "index.html"),
        admin: resolve(import.meta.dirname, "admin.html"),
      },
    },
  },
});
