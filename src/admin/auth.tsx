import { createContext, useContext, useEffect, useState } from "react";
import { repo } from "../shared/repo";
import { DEMO_PASSWORD } from "../shared/repo/demo";
import type { AdminUser } from "../shared/repo/types";

// Muestra el login hasta que entra un administrador.
// OJO: esto solo decide qué PANTALLA se ve. La seguridad real está en las
// reglas de Firestore: sin ser admin, la base no devuelve pedidos aunque
// alguien modifique el código de la página.

const AdminContext = createContext<AdminUser | null>(null);
export const useAdmin = () => useContext(AdminContext);

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUser | null | undefined>(undefined);
  useEffect(() => repo.onAdminChange(setUser), []);

  if (user === undefined) return <div className="grid min-h-dvh place-items-center text-black/50">Cargando…</div>;
  if (!user) return <Login />;
  return <AdminContext.Provider value={user}>{children}</AdminContext.Provider>;
}

const input =
  "w-full rounded-xl bg-white px-4 py-3 ring-1 ring-black/15 outline-none focus:ring-2 focus:ring-yerba-500";

function Login() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(form: FormData) {
    setError(null);
    setPending(true);
    try {
      await repo.signIn(String(form.get("email")), String(form.get("password")));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo ingresar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-yerba-900 px-5">
      <form onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }} className="grid w-full max-w-sm gap-3 rounded-3xl bg-crema p-6 shadow-xl">
        <h1 className="font-display text-3xl">Panel</h1>
        <p className="-mt-2 text-sm text-black/60">Ingresá para ver pedidos y administrar la tienda.</p>
        {repo.mode === "demo" && (
          <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
            Modo demo: usá cualquier email y la contraseña <strong>{DEMO_PASSWORD}</strong>.
          </p>
        )}
        <input name="email" type="email" placeholder="Email" autoComplete="email" required className={input} />
        <input name="password" type="password" placeholder="Contraseña" autoComplete="current-password" required className={input} />
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
        <button
          disabled={pending}
          className="mt-1 rounded-full bg-yerba-700 px-6 py-3 font-medium text-white hover:bg-yerba-900 disabled:opacity-60"
        >
          {pending ? "Ingresando…" : "Ingresar"}
        </button>
      </form>
    </div>
  );
}
