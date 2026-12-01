import { useState } from "react";
import { useOutletContext } from "react-router";
import { repo } from "../../shared/repo";
import { useAsync } from "../../shared/use-async";
import type { Category } from "../../shared/types";
import { useAdmin } from "../auth";
import { useAdminData } from "../orders-context";
import { Card, PageTitle, inputClass } from "../ui";
import { slugify } from "../../shared/slug";
import { HERO_IMAGE, LOGO_IMAGE, compressImage } from "../image";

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
      <PageTitle>Tienda</PageTitle>

      {settings && <StoreSwitch storeOpen={settings.storeOpen} onChanged={reloadSettings} />}

      {msg && (
        <p role="status" className={`mb-4 rounded-none p-3 text-sm ${msg.ok ? "border border-green-300/50 bg-green-400/10 text-green-200" : "border border-red-400/60 bg-red-950/40 text-red-200"}`}>
          {msg.text}
        </p>
      )}

      <div className="grid gap-4">
        {initialized.data === false && (
          <Card className="grid gap-3 border-oro">
            <h2 className="font-display text-2xl font-semibold text-oro">Configuración inicial</h2>
            <p className="text-sm text-crema/80">
              Tu base de Firebase está vacía. Creá la configuración de la tienda y el contador de pedidos (arranca en #1001).
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={busy}
                onClick={() => void run(async () => { await repo.initialize(true); await reloadSettings(); initialized.reload(); reloadSetup(); }, "¡Listo! Se cargaron productos de ejemplo.")}
                className="btn-oro px-4 py-2"
              >
                Crear con productos de ejemplo
              </button>
              <button
                disabled={busy}
                onClick={() => void run(async () => { await repo.initialize(false); await reloadSettings(); initialized.reload(); reloadSetup(); }, "¡Listo! Ahora cargá tus categorías y productos.")}
                className="rounded-none px-4 py-2 text-sm border border-oro/30"
              >
                Crear vacía
              </button>
            </div>
          </Card>
        )}

        {/* Link del catálogo */}
        <Card className="grid gap-2">
          <h2 className="font-display text-2xl font-semibold text-oro">Tu catálogo</h2>
          <p className="break-all text-sm">{catalogUrl}</p>
          <div className="flex gap-3 text-sm">
            <button onClick={() => void navigator.clipboard?.writeText(catalogUrl).then(() => setMsg({ ok: true, text: "Link copiado. Pegalo en la bio de Instagram." }))} className="text-oro underline">
              Copiar link
            </button>
            <a href="/" target="_blank" className="text-oro underline">
              Abrir
            </a>
          </div>
        </Card>

        {/* Datos de la tienda */}
        {settings && (
          <Card>
            <form onSubmit={(e) => { e.preventDefault(); void saveStore(new FormData(e.currentTarget)); }} className="grid gap-3">
              <h2 className="font-display text-2xl font-semibold text-oro">Datos de la tienda</h2>
              <label className="grid gap-1 text-sm font-medium">
                Nombre
                <input name="storeName" defaultValue={settings.storeName} className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                WhatsApp donde recibís los pedidos
                <input name="whatsappNumber" defaultValue={settings.whatsappNumber} placeholder="5491123456789" inputMode="numeric" className={inputClass} />
                <span className="text-xs font-normal text-crema/70">Con 54 9 adelante, sin el 0 ni el 15. Ej: 11 2345-6789 → 5491123456789</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm font-medium">
                  Costo de envío ($)
                  <input name="deliveryCost" type="number" min={0} defaultValue={settings.deliveryCost} className={inputClass} />
                  <span className="text-xs font-normal text-crema/70">0 = a coordinar</span>
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  Envío gratis desde ($)
                  <input name="freeDeliveryFrom" type="number" min={0} defaultValue={settings.freeDeliveryFrom} className={inputClass} />
                  <span className="text-xs font-normal text-crema/70">0 = nunca</span>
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
              <button disabled={busy} className="btn-oro justify-self-start px-5 py-2.5 disabled:opacity-50">
                Guardar
              </button>
            </form>
          </Card>
        )}

        {settings && <Portada key={settings.heroImage?.length ?? 0} onMessage={setMsg} />}

        <Categories onMessage={setMsg} />

        {/* App */}
        <Card className="grid gap-2 text-sm">
          <h2 className="font-display text-2xl font-semibold text-oro">App en el celular</h2>
          <p className="text-crema/80">
            <strong>Android (Chrome):</strong> menú ⋮ → <em>Instalar app</em>. <strong>iPhone (Safari):</strong> botón compartir →{" "}
            <em>Agregar a inicio</em>.
          </p>
          <p className="text-crema/80">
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
            className="justify-self-start rounded-none px-4 py-2 border border-oro/30"
          >
            Activar notificaciones
          </button>
        </Card>

        <Card className="flex items-center justify-between text-sm">
          <span className="text-crema/70">Sesión: {admin?.email}</span>
          <button onClick={() => void repo.signOut()} className="rounded-none px-4 py-2 border border-oro/30">
            Salir
          </button>
        </Card>
      </div>
    </>
  );
}

/** Abre o pausa la tienda (antes era el botón del encabezado; el encabezado ahora lleva acá). */
function StoreSwitch({ storeOpen, onChanged }: { storeOpen: boolean; onChanged: () => Promise<void> | void }) {
  const [switching, setSwitching] = useState(false);

  async function toggle() {
    const open = !storeOpen;
    if (!open && !confirm("¿Pausar la tienda? El catálogo se va a ver, pero nadie va a poder enviar pedidos.")) return;
    setSwitching(true);
    try {
      await repo.saveSettings({ storeOpen: open });
      await onChanged();
    } catch (e) {
      alert(e instanceof Error ? e.message : "No se pudo cambiar.");
    } finally {
      setSwitching(false);
    }
  }

  return (
    <Card className={`mb-4 flex flex-wrap items-center justify-between gap-3 ${storeOpen ? "" : "border-calabaza-400"}`}>
      <div>
        <p className="etiqueta text-crema/70">Estado de la tienda</p>
        <p className={`mt-1 flex items-center gap-2 font-display text-2xl font-semibold ${storeOpen ? "text-green-300" : "text-calabaza-400"}`}>
          <span className={`h-2.5 w-2.5 rounded-full ${storeOpen ? "bg-green-400" : "bg-calabaza-400"}`} />
          {storeOpen ? "Abierta: recibe pedidos" : "Pausada: solo se ve el catálogo"}
        </p>
      </div>
      <button type="button" onClick={() => void toggle()} disabled={switching} className="btn-oro">
        {storeOpen ? "Pausar tienda" : "Abrir tienda"}
      </button>
    </Card>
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
      <h2 className="font-display text-2xl font-semibold text-oro">Categorías</h2>
      <ul className="divide-y divide-oro/15">
        {data?.map((c, i) => (
          <li key={c.slug} className="flex items-center gap-2 py-2">
            <input
              defaultValue={c.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && void act(() => repo.saveCategory({ ...c, name: e.target.value.trim() }))}
              className="min-w-0 flex-1 border border-transparent bg-transparent px-2 py-1 hover:border-oro/40 focus:border-oro focus:outline-none"
            />
            <button onClick={() => move(data, i, -1)} disabled={i === 0} className="px-2 disabled:opacity-20" aria-label={`Subir ${c.name}`}>
              ↑
            </button>
            <button onClick={() => move(data, i, 1)} disabled={i === data.length - 1} className="px-2 disabled:opacity-20" aria-label={`Bajar ${c.name}`}>
              ↓
            </button>
            <button
              onClick={() => confirm(`¿Borrar la categoría "${c.name}"?`) && void act(() => repo.deleteCategory(c.slug))}
              className="px-2 text-sm text-red-300"
              aria-label={`Borrar ${c.name}`}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nueva categoría" className={inputClass} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button onClick={add} className="btn-oro shrink-0 px-4">
          Agregar
        </button>
      </div>
    </Card>
  );
}

/** Lo que se ve arriba de todo en la tienda: anuncio, portada, logo e Instagram. */
function Portada({ onMessage }: { onMessage: (m: { ok: boolean; text: string }) => void }) {
  const { settings, reloadSettings } = useAdminData();
  const [hero, setHero] = useState<string | null>(settings?.heroImage ?? null);
  const [logo, setLogo] = useState<string | null>(settings?.logo ?? null);
  const [busy, setBusy] = useState(false);
  if (!settings) return null;

  async function pick(file: File | undefined, kind: "hero" | "logo") {
    if (!file) return;
    try {
      const data = await compressImage(file, kind === "hero" ? HERO_IMAGE : LOGO_IMAGE);
      if (kind === "hero") setHero(data);
      else setLogo(data);
    } catch (e) {
      onMessage({ ok: false, text: e instanceof Error ? e.message : "No se pudo usar la imagen." });
    }
  }

  async function save(form: FormData) {
    setBusy(true);
    try {
      await repo.saveSettings({
        announcement: String(form.get("announcement") ?? "").trim(),
        heroTitle: String(form.get("heroTitle") ?? "").trim() || "Bienvenidos",
        heroSubtitle: String(form.get("heroSubtitle") ?? "").trim(),
        instagram: String(form.get("instagram") ?? "").trim().replace(/^@/, "").replace(/.*instagram\.com\//, "").replace(/\/.*$/, ""),
        heroImage: hero,
        logo,
      });
      await reloadSettings();
      onMessage({ ok: true, text: "Portada guardada. Recargá la tienda para verla." });
    } catch (e) {
      onMessage({ ok: false, text: e instanceof Error ? e.message : "No se pudo guardar." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={(e) => { e.preventDefault(); void save(new FormData(e.currentTarget)); }} className="grid gap-3">
        <h2 className="font-display text-2xl font-semibold text-oro">Portada de la tienda</h2>

        {/* Vista previa */}
        <div className="relative aspect-[16/9] overflow-hidden border border-oro/25 bg-panel">
          {hero && <img src={hero} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-noche/90 to-transparent" />
          <div className="absolute bottom-3 left-3 right-3 text-crema">
            <p className="font-display text-xl leading-tight">{settings.heroTitle}</p>
            <p className="text-xs opacity-80">{settings.heroSubtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <label className="cursor-pointer rounded-none px-4 py-2 border border-oro/30">
            {hero ? "Cambiar foto de portada" : "Subir foto de portada"}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0], "hero")} />
          </label>
          {hero && (
            <button type="button" onClick={() => setHero(null)} className="text-crema/70 underline">
              Quitar (usar ilustración)
            </button>
          )}
        </div>
        <p className="-mt-1 text-xs text-crema/60">Ideal: foto horizontal con lugar libre a la izquierda o abajo para el texto.</p>

        <label className="grid gap-1 text-sm font-medium">
          Título
          <input name="heroTitle" defaultValue={settings.heroTitle} className={inputClass} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Bajada
          <input name="heroSubtitle" defaultValue={settings.heroSubtitle} className={inputClass} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Barra de anuncio (arriba de todo)
          <input name="announcement" defaultValue={settings.announcement} placeholder="Envío gratis desde $60.000" className={inputClass} />
          <span className="text-xs font-normal text-crema/70">Dejala vacía para no mostrar la barra.</span>
        </label>

        <div className="grid grid-cols-[auto_1fr] items-center gap-3">
          <div className="h-14 w-14 overflow-hidden rounded-none bg-noche border border-oro/30">
            {logo && <img src={logo} alt="Logo" className="h-full w-full object-cover" />}
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            <label className="cursor-pointer rounded-none px-4 py-2 border border-oro/30">
              {logo ? "Cambiar logo" : "Subir logo"}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0], "logo")} />
            </label>
            {logo && (
              <button type="button" onClick={() => setLogo(null)} className="text-crema/70 underline">
                Quitar
              </button>
            )}
          </div>
        </div>

        <label className="grid gap-1 text-sm font-medium">
          Instagram
          <input name="instagram" defaultValue={settings.instagram} placeholder="@tutienda" className={inputClass} />
        </label>

        <button disabled={busy} className="btn-oro justify-self-start px-5 py-2.5 disabled:opacity-50">
          {busy ? "Guardando…" : "Guardar portada"}
        </button>
      </form>
    </Card>
  );
}
