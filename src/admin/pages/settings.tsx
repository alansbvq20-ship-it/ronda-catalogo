import { useState } from "react";
import { useOutletContext } from "react-router";
import { repo } from "../../shared/repo";
import { useAsync } from "../../shared/use-async";
import type { Category } from "../../shared/types";
import { useAdmin } from "../auth";
import { useAdminData } from "../orders-context";
import { Card, PageTitle, inputClass } from "../ui";
import { slugify } from "../../shared/slug";

export function SettingsPage() {
  const admin = useAdmin();
  const { settings, reloadSettings } = useAdminData();
  const { reloadSetup } = useOutletContext<{ reloadSetup: () => void }>();
  const initialized = useAsync(() => repo.isInitialized());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      await action();
      setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Ocurrió un error." });
    } finally {
      setBusy(false);
    }
  }

  async function saveStore(form: FormData) {
    const number = (key: string) => Math.max(0, Math.round(Number(form.get(key)) || 0));
    const whatsapp = String(form.get("whatsappNumber") ?? "").replace(/\D/g, "");
    await run(async () => {
      if (whatsapp.length < 10) throw new Error("Revisá el número de WhatsApp: código de país + área + número, ej. 5491123456789.");
      await repo.saveSettings({
        storeName: String(form.get("storeName") ?? "").trim() || "Mi tienda",
        whatsappNumber: whatsapp,
        deliveryCost: number("deliveryCost"),
        freeDeliveryFrom: number("freeDeliveryFrom"),
        pickupInfo: String(form.get("pickupInfo") ?? "").trim(),
        closedMessage: String(form.get("closedMessage") ?? "").trim(),
      });
      await reloadSettings();
    }, "Ajustes guardados.");
  }

  const catalogUrl = location.origin + "/";

  return (
    <>
      <PageTitle>Ajustes</PageTitle>

      {msg && (
        <p role="status" className={`mb-4 rounded-xl p-3 text-sm ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
          {msg.text}
        </p>
      )}

      <div className="grid gap-4">
        {initialized.data === false && (
          <Card className="grid gap-3 ring-2 ring-amber-300">
            <h2 className="font-semibold">Configuración inicial</h2>
            <p className="text-sm text-black/70">
              Tu base de Firebase está vacía. Creá la configuración de la tienda y el contador de pedidos (arranca en #1001).
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={busy}
                onClick={() => void run(async () => { await repo.initialize(true); await reloadSettings(); initialized.reload(); reloadSetup(); }, "¡Listo! Se cargaron productos de ejemplo.")}
                className="rounded-full bg-yerba-700 px-4 py-2 text-sm font-medium text-white"
              >
                Crear con productos de ejemplo
              </button>
              <button
                disabled={busy}
                onClick={() => void run(async () => { await repo.initialize(false); await reloadSettings(); initialized.reload(); reloadSetup(); }, "¡Listo! Ahora cargá tus categorías y productos.")}
                className="rounded-full px-4 py-2 text-sm ring-1 ring-black/15"
              >
                Crear vacía
              </button>
            </div>
          </Card>
        )}

        {/* Link del catálogo */}
        <Card className="grid gap-2">
          <h2 className="font-semibold">Tu catálogo</h2>
          <p className="break-all text-sm">{catalogUrl}</p>
          <div className="flex gap-3 text-sm">
            <button onClick={() => void navigator.clipboard?.writeText(catalogUrl).then(() => setMsg({ ok: true, text: "Link copiado. Pegalo en la bio de Instagram." }))} className="text-yerba-700 underline">
              Copiar link
            </button>
            <a href="/" target="_blank" className="text-yerba-700 underline">
              Abrir
            </a>
          </div>
        </Card>

        {/* Datos de la tienda */}
        {settings && (
          <Card>
            <form onSubmit={(e) => { e.preventDefault(); void saveStore(new FormData(e.currentTarget)); }} className="grid gap-3">
              <h2 className="font-semibold">Tienda</h2>
              <label className="grid gap-1 text-sm font-medium">
                Nombre
                <input name="storeName" defaultValue={settings.storeName} className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                WhatsApp donde recibís los pedidos
                <input name="whatsappNumber" defaultValue={settings.whatsappNumber} placeholder="5491123456789" inputMode="numeric" className={inputClass} />
                <span className="text-xs font-normal text-black/50">Con 54 9 adelante, sin el 0 ni el 15. Ej: 11 2345-6789 → 5491123456789</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm font-medium">
                  Costo de envío ($)
                  <input name="deliveryCost" type="number" min={0} defaultValue={settings.deliveryCost} className={inputClass} />
                  <span className="text-xs font-normal text-black/50">0 = a coordinar</span>
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  Envío gratis desde ($)
                  <input name="freeDeliveryFrom" type="number" min={0} defaultValue={settings.freeDeliveryFrom} className={inputClass} />
                  <span className="text-xs font-normal text-black/50">0 = nunca</span>
                </label>
              </div>
              <label className="grid gap-1 text-sm font-medium">
                Info de retiro
                <input name="pickupInfo" defaultValue={settings.pickupInfo} placeholder="Retiro en Quilmes centro, de 10 a 18 h" className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Mensaje cuando la tienda está pausada
                <input name="closedMessage" defaultValue={settings.closedMessage} className={inputClass} />
              </label>
              <button disabled={busy} className="justify-self-start rounded-full bg-yerba-700 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50">
                Guardar
              </button>
            </form>
          </Card>
        )}

        <Categories onMessage={setMsg} />

        {/* App */}
        <Card className="grid gap-2 text-sm">
          <h2 className="font-semibold">App en el celular</h2>
          <p className="text-black/70">
            <strong>Android (Chrome):</strong> menú ⋮ → <em>Instalar app</em>. <strong>iPhone (Safari):</strong> botón compartir →{" "}
            <em>Agregar a inicio</em>.
          </p>
          <p className="text-black/70">
            Con el panel abierto (aunque sea en segundo plano), cada pedido nuevo suena y te muestra un aviso. Para el aviso del sistema, activá las notificaciones:
          </p>
          <button
            onClick={() =>
              void ("Notification" in window
                ? Notification.requestPermission().then((p) =>
                    setMsg(p === "granted" ? { ok: true, text: "Notificaciones activadas." } : { ok: false, text: "No se activaron. Revisá los permisos del navegador." }),
                  )
                : setMsg({ ok: false, text: "Este navegador no soporta notificaciones." }))
            }
            className="justify-self-start rounded-full px-4 py-2 ring-1 ring-black/15"
          >
            Activar notificaciones
          </button>
        </Card>

        <Card className="flex items-center justify-between text-sm">
          <span className="text-black/60">Sesión: {admin?.email}</span>
          <button onClick={() => void repo.signOut()} className="rounded-full px-4 py-2 ring-1 ring-black/15">
            Salir
          </button>
        </Card>
      </div>
    </>
  );
}

function Categories({ onMessage }: { onMessage: (m: { ok: boolean; text: string }) => void }) {
  const { data, reload } = useAsync(() => repo.listCategories());
  const [name, setName] = useState("");

  async function act(action: () => Promise<void>) {
    try {
      await action();
      reload();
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
      <h2 className="font-semibold">Categorías</h2>
      <ul className="divide-y divide-black/5">
        {data?.map((c, i) => (
          <li key={c.slug} className="flex items-center gap-2 py-2">
            <input
              defaultValue={c.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && void act(() => repo.saveCategory({ ...c, name: e.target.value.trim() }))}
              className="min-w-0 flex-1 rounded-lg px-2 py-1 ring-1 ring-transparent hover:ring-black/10 focus:ring-yerba-500"
            />
            <button onClick={() => move(data, i, -1)} disabled={i === 0} className="px-2 disabled:opacity-20" aria-label={`Subir ${c.name}`}>
              ↑
            </button>
            <button onClick={() => move(data, i, 1)} disabled={i === data.length - 1} className="px-2 disabled:opacity-20" aria-label={`Bajar ${c.name}`}>
              ↓
            </button>
            <button
              onClick={() => confirm(`¿Borrar la categoría "${c.name}"?`) && void act(() => repo.deleteCategory(c.slug))}
              className="px-2 text-sm text-red-700"
              aria-label={`Borrar ${c.name}`}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nueva categoría" className={inputClass} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button onClick={add} className="shrink-0 rounded-full bg-yerba-700 px-4 text-sm font-medium text-white">
          Agregar
        </button>
      </div>
    </Card>
  );
}
