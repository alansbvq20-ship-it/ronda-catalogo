import { useState } from "react";
import { Link, useOutletContext } from "react-router";
import { MAX_DISCOUNT } from "../../shared/offers";
import { repo } from "../../shared/repo";
import { useAsync } from "../../shared/use-async";
import { useAdmin } from "../auth";
import { useAdminData } from "../orders-context";
import { Card, PageTitle, inputClass } from "../ui";
import { CategoriesManager } from "../categories";
import { ConfianzaEditor } from "../confianza-editor";
import { cleanGaId, cleanPixelId } from "../../shared/analytics";
import { Hero } from "../../tienda/hero";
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
        cashDiscount: Math.min(MAX_DISCOUNT, number("cashDiscount")),
        transferDiscount: Math.min(MAX_DISCOUNT, number("transferDiscount")),
        pickupInfo: String(form.get("pickupInfo") ?? "").trim(),
        defaultLocality: String(form.get("defaultLocality") ?? "").trim(),
      });
      await reloadSettings();
    }, "Ajustes guardados.");
  }

  async function saveTracking(form: FormData) {
    const rawPixel = String(form.get("metaPixelId") ?? "").trim();
    const rawGa = String(form.get("googleAnalyticsId") ?? "").trim();
    await run(async () => {
      if (rawPixel && !cleanPixelId(rawPixel)) throw new Error("El ID de Meta Pixel son solo números (por ejemplo 123456789012345).");
      if (rawGa && !cleanGaId(rawGa)) throw new Error("El ID de Google Analytics empieza con G- (por ejemplo G-ABC123DEF4).");
      await repo.saveSettings({ metaPixelId: cleanPixelId(rawPixel), googleAnalyticsId: cleanGaId(rawGa) });
      await reloadSettings();
    }, "Medición guardada. Se activa la próxima vez que se abra la tienda.");
  }

  const catalogUrl = location.origin + "/";

  return (
    <>
      <Link to="/admin/tienda" className="text-sm text-oro">
        ← Tienda
      </Link>
      <div className="mt-2">
        <PageTitle>Ajustes</PageTitle>
      </div>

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
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm font-medium">
                  Descuento en efectivo (%)
                  <input name="cashDiscount" type="number" min={0} max={MAX_DISCOUNT} step={1} inputMode="numeric" defaultValue={settings.cashDiscount ?? 0} className={inputClass} />
                  <span className="text-xs font-normal text-crema/70">0 = ninguno</span>
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  Descuento por transferencia (%)
                  <input name="transferDiscount" type="number" min={0} max={MAX_DISCOUNT} step={1} inputMode="numeric" defaultValue={settings.transferDiscount ?? 0} className={inputClass} />
                  <span className="text-xs font-normal text-crema/70">0 = ninguno</span>
                </label>
              </div>
              <p className="-mt-1 text-xs text-crema/70">
                Se descuenta de los productos (no del envío) según cómo elige pagar el cliente. Máximo {MAX_DISCOUNT} %.
              </p>
              <label className="grid gap-1 text-sm font-medium">
                Info de retiro
                <input name="pickupInfo" defaultValue={settings.pickupInfo} placeholder="Retiro en Quilmes centro, de 10 a 18 h" className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Localidad por defecto
                <input name="defaultLocality" defaultValue={settings.defaultLocality} placeholder="Quilmes, Buenos Aires" className={inputClass} />
                <span className="text-xs font-normal text-crema/70">
                  Se agrega a las direcciones de los pedidos para que "Cómo llegar" las encuentre bien (si el pedido ya trae la localidad, no se repite).
                </span>
              </label>
              <button disabled={busy} className="btn-oro justify-self-start px-5 py-2.5 disabled:opacity-50">
                Guardar
              </button>
            </form>
          </Card>
        )}

        {settings && <Portada key={settings.heroImage?.length ?? 0} onMessage={setMsg} />}

        {settings && (
          <Card>
            <form onSubmit={(e) => { e.preventDefault(); void saveTracking(new FormData(e.currentTarget)); }} className="grid gap-3">
              <h2 className="font-display text-2xl font-semibold text-oro">Medición para publicidad</h2>
              <p className="text-sm text-crema/70">
                Opcional. Con estos IDs podés ver cuánta gente mira productos, agrega al pedido y envía pedidos, y armar anuncios. Si los dejás vacíos, la tienda no carga nada de Meta ni de Google.
              </p>
              <label className="grid gap-1 text-sm font-medium">
                ID de Meta Pixel
                <input name="metaPixelId" defaultValue={settings.metaPixelId ?? ""} placeholder="123456789012345" inputMode="numeric" className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                ID de Google Analytics
                <input name="googleAnalyticsId" defaultValue={settings.googleAnalyticsId ?? ""} placeholder="G-ABC123DEF4" autoCapitalize="characters" className={inputClass} />
              </label>
              <button disabled={busy} className="btn-oro justify-self-start px-5 py-2.5 disabled:opacity-50">
                Guardar
              </button>
            </form>
          </Card>
        )}

        {settings && <ConfianzaEditor settings={settings} reloadSettings={reloadSettings} onMessage={setMsg} />}

        <CategoriesManager onMessage={setMsg} />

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

/** Lo que se ve arriba de todo en la tienda: anuncio, portada, logo e Instagram. */
function Portada({ onMessage }: { onMessage: (m: { ok: boolean; text: string }) => void }) {
  const { settings, reloadSettings } = useAdminData();
  const [hero, setHero] = useState<string | null>(settings?.heroImage ?? null);
  const [logo, setLogo] = useState<string | null>(settings?.logo ?? null);
  const [title, setTitle] = useState(settings?.heroTitle ?? "");
  const [subtitle, setSubtitle] = useState(settings?.heroSubtitle ?? "");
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
      <form onSubmit={(e) => { e.preventDefault(); void save(new FormData(e.currentTarget)); }} className="grid gap-4">
        <h2 className="font-display text-2xl font-semibold text-oro">Portada de la tienda</h2>

        {/* Celular: vista previa arriba y campos abajo. Compu: vista previa a la izquierda y campos a la derecha. */}
        <div className="grid gap-5 md:grid-cols-[360px_1fr] md:items-start">
          {/* Vista previa: la misma portada de la tienda, en una pantalla de celular recortada */}
          <div className="grid max-w-[360px] gap-2 md:sticky md:top-4">
            <p className="etiqueta text-crema/80">Así se ve en el celular</p>
            <div className="h-[420px] overflow-hidden border border-oro/40 bg-noche" aria-label="Vista previa de la portada">
              <Hero data={{ ...settings, heroImage: hero, logo, heroTitle: title, heroSubtitle: subtitle }} />
            </div>
            <p className="text-xs text-crema/70">El título y la bajada solo se muestran si cargás una foto de portada.</p>
          </div>

          <div className="grid gap-3">
            <div className="flex flex-wrap gap-3 text-sm">
              <label className="cursor-pointer rounded-none px-4 py-2 border border-oro/30">
                {hero ? "Cambiar foto de portada" : "Subir foto de portada"}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0], "hero")} />
              </label>
              {hero && (
                <button type="button" onClick={() => setHero(null)} className="text-crema/70 underline">
                  Quitar foto
                </button>
              )}
            </div>
            <p className="-mt-1 text-xs text-crema/60">Ideal: foto horizontal con lugar libre para el texto. Sin foto, se muestra el logo.</p>

            <label className="grid gap-1 text-sm font-medium">
              Título
              <input name="heroTitle" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Bajada
              <input name="heroSubtitle" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className={inputClass} />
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
          </div>
        </div>
      </form>
    </Card>
  );
}
