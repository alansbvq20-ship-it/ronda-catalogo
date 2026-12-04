import { useState } from "react";
import { parseArPhone, PHONE_ERROR } from "../../shared/order-logic";
import { PhoneField } from "../../shared/phone-field";
import { repo } from "../../shared/repo";
import { track } from "../analytics";
import { useCatalog } from "../catalog";
import { InstagramIcon } from "../icons";

// Pantalla "Próximamente": es lo único que ve el cliente mientras el modo está activado en el panel.
export function ComingSoonPage() {
  const { settings } = useCatalog();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [checked, setChecked] = useState(false); // intentó enviar: mostrar los errores
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setChecked(true);
    setError("");
    const parsed = parseArPhone(phone);
    if (!name.trim()) return setError("Escribí tu nombre.");
    if (!parsed) return setError(PHONE_ERROR);
    setBusy(true);
    try {
      await repo.addInterested(name.trim().slice(0, 80), parsed.e164);
      track({ type: "lead" });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos guardar tus datos. Probá de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-noche px-6 py-12 text-center text-crema">
      <img src={settings.logo ?? "/logo-ronda.svg"} alt={settings.storeName} className={settings.logo ? "h-28 w-28 object-cover" : "h-24 w-auto max-w-[75vw]"} />
      <div className="my-8 h-px w-16 bg-oro/70" />
      <h1 className="font-display text-5xl font-semibold uppercase leading-none tracking-[0.15em] text-oro">Muy pronto</h1>
      <p className="mt-5 text-base leading-relaxed text-crema/85">{settings.comingSoonText}</p>

      {done ? (
        <p role="status" className="mt-8 w-full border border-oro/60 bg-panel p-4 text-sm">
          ¡Listo, {name.trim()}! Te escribimos por WhatsApp apenas abramos.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-8 grid w-full gap-4 text-left" noValidate>
          <div className="grid gap-1.5">
            <label htmlFor="ps-nombre" className="etiqueta text-crema/80">
              Nombre
            </label>
            <input id="ps-nombre" className="campo" value={name} maxLength={80} autoComplete="given-name" onChange={(e) => setName(e.target.value)} />
          </div>
          <PhoneField value={phone} onChange={setPhone} showError={checked} previewLabel="Te vamos a avisar al" />
          {error && (
            <p role="alert" className="border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-oro">
            {busy ? "Enviando…" : "Avisame cuando abran"}
          </button>
        </form>
      )}

      {settings.instagram && (
        <a
          href={`https://instagram.com/${settings.instagram}`}
          target="_blank"
          rel="noreferrer"
          className="mt-10 inline-flex min-h-11 items-center gap-2 text-sm text-oro"
        >
          <InstagramIcon /> @{settings.instagram}
        </a>
      )}
    </main>
  );
}
