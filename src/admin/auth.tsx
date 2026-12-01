import { createContext, useContext, useEffect, useRef, useState } from "react";
import { repo } from "../shared/repo";
import { DEMO_PASSWORD } from "../shared/repo/demo";
import { useAsync } from "../shared/use-async";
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

  if (user === undefined) {
    return (
      <div className="grid min-h-dvh place-items-center bg-noche text-xs uppercase tracking-[0.2em] text-crema/70">Cargando…</div>
    );
  }
  if (!user) return <Login />;
  return <AdminContext.Provider value={user}>{children}</AdminContext.Provider>;
}

function Login() {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // Los ajustes son públicos: así el login ya muestra el logo y el nombre de la tienda.
  const { data: settings } = useAsync(() => repo.getSettings());

  async function submit(form: FormData) {
    setError(null);
    setNotice(null);
    setPending(true);
    try {
      await repo.signIn(String(form.get("email")), String(form.get("password")));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo ingresar.");
    } finally {
      setPending(false);
    }
  }

  async function forgot() {
    setError(null);
    setNotice(null);
    const email = String(new FormData(formRef.current ?? undefined).get("email") ?? "").trim();
    if (!email) {
      setError("Escribí tu correo arriba y tocá de nuevo \"Olvidé mi contraseña\".");
      return;
    }
    setPending(true);
    try {
      await repo.resetPassword(email);
      setNotice(`Si ${email} tiene acceso al panel, te enviamos un mail para elegir una contraseña nueva. Revisá también el correo no deseado.`);
    } catch (e) {
      const message = e instanceof Error ? e.message : "No pudimos enviar el mail.";
      if (repo.mode === "demo") setNotice(message);
      else setError(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-noche px-4 py-8 text-crema">
      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          void submit(new FormData(e.currentTarget));
        }}
        className="grid w-full max-w-sm gap-4 border border-oro/40 bg-panel p-6"
      >
        <div className="text-center">
          {settings?.logo ? (
            <img src={settings.logo} alt="" className="mx-auto mb-3 h-16 w-16 object-cover" />
          ) : (
            settings?.storeName && (
              <p className="mb-2 font-display text-2xl font-semibold uppercase tracking-[0.25em] text-crema">{settings.storeName}</p>
            )
          )}
          <h1 className="pl-[0.3em] font-display text-4xl font-semibold uppercase tracking-[0.3em] text-oro">Panel</h1>
          <div className="mx-auto mt-3 h-px w-12 bg-oro/60" />
        </div>

        {repo.mode === "demo" && (
          <p className="border border-oro/50 bg-oro/10 p-3 text-sm">
            Modo demo: usá cualquier correo y la contraseña <strong className="text-oro">{DEMO_PASSWORD}</strong>.
          </p>
        )}

        <label className="grid gap-1.5">
          <span className="etiqueta text-crema/80">Correo</span>
          <input name="email" type="email" autoComplete="email" required className="campo" />
        </label>
        <label className="grid gap-1.5">
          <span className="etiqueta text-crema/80">Contraseña</span>
          <input name="password" type="password" autoComplete="current-password" required className="campo" />
        </label>

        {error && (
          <p role="alert" className="border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="border border-oro/50 bg-oro/10 p-3 text-sm">
            {notice}
          </p>
        )}

        <button disabled={pending} className="btn-oro mt-1 w-full">
          {pending ? "Un momento…" : "Ingresar"}
        </button>
        <button
          type="button"
          onClick={() => void forgot()}
          disabled={pending}
          className="min-h-11 text-sm text-crema/80 underline underline-offset-4 hover:text-oro disabled:opacity-50"
        >
          Olvidé mi contraseña
        </button>
      </form>
    </div>
  );
}
