import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { repo } from "../../shared/repo";
import { useAsync } from "../../shared/use-async";
import type { Category, Product } from "../../shared/types";
import { slugify } from "../../shared/slug";
import { PhotoPicker } from "../photo-picker";
import { MAX_VARIANTS } from "../../shared/variants";
import { newVariantId, VariantsEditor, type VariantDraft } from "../variants-editor";
import { Card, inputClass } from "../ui";

// Las fotos extra (2ª a 5ª) van juntas en un solo documento de Firestore (límite 1 MB): dejamos margen.
const MAX_EXTRA_CHARS = 900_000;

export function ProductEditPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const copyId = id ? null : params.get("copiar"); // /nuevo?copiar=ID: arranca con los datos de otro producto
  const { data, error, loading } = useAsync(async () => {
    const [products, categories] = await Promise.all([repo.listProducts({ all: true }), repo.listCategories()]);
    const product = id ? products.find((p) => p.id === id) : undefined;
    const source = product ?? (copyId ? products.find((p) => p.id === copyId) : undefined);
    const extraPhotos = source ? await repo.getProductImages(source.id).catch(() => []) : [];
    return { product, copyOf: copyId ? source : undefined, categories, extraPhotos };
  }, [id, copyId]);

  // Después de "Guardar y cargar otro" la pantalla vuelve arriba y avisa que se guardó.
  const justSaved = (location.state as { guardado?: string } | null)?.guardado;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.key]);

  if (loading) return <p className="text-crema/70">Cargando…</p>;
  if (error) return <p className="text-red-300">{error.message}</p>;
  if (id && !data?.product) return <p>No existe este producto.</p>;
  // key: si cambia el producto (o cargás otro nuevo), el formulario arranca de cero
  return (
    <>
      {justSaved && (
        <p role="status" className="mb-4 border border-green-300/50 bg-green-400/10 p-3 text-sm text-green-200">
          ✓ Se guardó «{justSaved}». Cargá el siguiente.
        </p>
      )}
      <ProductForm
        key={`${id ?? "nuevo"}-${location.key}`}
        product={data!.product}
        copyOf={data!.copyOf}
        categories={data!.categories}
        extraPhotos={data!.extraPhotos}
        initialCategory={params.get("c") ?? undefined}
      />
    </>
  );
}

function ProductForm({
  product,
  copyOf,
  categories,
  extraPhotos,
  initialCategory,
}: {
  product?: Product;
  copyOf?: Product; // si viene, es un producto NUEVO que arranca con los datos de este (Duplicar)
  categories: Category[];
  extraPhotos: string[];
  initialCategory?: string;
}) {
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const base = product ?? copyOf; // de dónde salen los valores iniciales
  const initialName = copyOf ? `${copyOf.name} (copia)` : (product?.name ?? "");
  const [name, setName] = useState(initialName);
  const [slug, setSlug] = useState(product ? product.slug : copyOf ? slugify(initialName) : "");
  const [slugTouched, setSlugTouched] = useState(Boolean(product));
  // Fotos: la 1ª es la principal (se guarda en el producto); las demás, en productImages/{id}
  const [photos, setPhotos] = useState<string[]>([...(base?.image ? [base.image] : []), ...extraPhotos]);
  const [category, setCategory] = useState(
    base?.category ?? (categories.some((c) => c.slug === initialCategory) ? initialCategory! : categories[0]?.slug) ?? "",
  );
  const [onRequest, setOnRequest] = useState(base ? base.price === null : false); // precio a consultar
  const [variantLabel, setVariantLabel] = useState(base?.variantLabel ?? "");
  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    (base?.variants ?? []).map((v) => ({ id: v.id, name: v.name, price: v.price === null ? "" : String(v.price), stock: v.stock === null ? "" : String(v.stock), photo: v.photo })),
  );
  // Con variantes, "controlar stock" se aplica a cada una; sin variantes, al producto.
  const [trackStock, setTrackStock] = useState(
    base ? (base.variants.length ? base.variants.some((v) => v.stock !== null) : base.stock !== null) : true,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(form: FormData, loadAnother = false) {
    setError(null);
    const price = onRequest ? null : Number(form.get("price"));
    const oldPriceText = String(form.get("oldPrice") ?? "").trim();
    const oldPrice = oldPriceText === "" ? null : Number(oldPriceText);
    const stock = Number(form.get("stock"));
    const finalSlug = slugify(slug || name);
    if (name.trim().length < 2) return setError("Escribí el nombre del producto.");
    if (!finalSlug) return setError("El link del producto no puede quedar vacío.");
    if (!category) return setError("Creá una categoría primero (en Ajustes).");
    if (price !== null && (!Number.isInteger(price) || price < 0)) return setError("El precio tiene que ser un número entero, sin puntos ni centavos.");
    if (oldPrice !== null && (!Number.isInteger(oldPrice) || oldPrice < 0)) return setError("El precio anterior tiene que ser un número entero.");
    if (oldPrice !== null && price !== null && oldPrice <= price) return setError("El precio anterior tiene que ser más alto que el precio, si no no es una oferta. Dejalo vacío si no hay oferta.");
    if (trackStock && (!Number.isInteger(stock) || stock < 0)) return setError("El stock tiene que ser un número entero.");
    const names = variants.map((v) => v.name.trim().toLowerCase());
    if (variants.length > MAX_VARIANTS) return setError(`Hasta ${MAX_VARIANTS} variantes por producto.`);
    if (names.some((n) => n === "")) return setError("Escribí el nombre de cada variante (o quitá las que sobran).");
    if (new Set(names).size !== names.length) return setError("Hay dos variantes con el mismo nombre.");
    for (const v of variants) {
      if (v.price.trim() !== "" && (!Number.isInteger(Number(v.price)) || Number(v.price) < 0)) return setError(`El precio de "${v.name}" tiene que ser un número entero.`);
      if (trackStock && (v.stock.trim() === "" || !Number.isInteger(Number(v.stock)) || Number(v.stock) < 0)) return setError(`El stock de "${v.name}" tiene que ser un número entero.`);
    }
    const extras = photos.slice(1);
    if (extras.reduce((sum, f) => sum + f.length, 0) > MAX_EXTRA_CHARS) {
      return setError("Las fotos extra pesan demasiado juntas. Quitá alguna o sacá otra más liviana.");
    }

    setBusy(true);
    try {
      const savedId = await repo.saveProduct(
        {
          name: name.trim(),
          slug: finalSlug,
          subtitle: String(form.get("subtitle") ?? "").trim().slice(0, 80),
          description: String(form.get("description") ?? "").trim(),
          price,
          oldPrice,
          category,
          image: photos[0] ?? null,
          stock: trackStock && variants.length === 0 ? stock : null,
          variantLabel: variants.length ? variantLabel.trim().slice(0, 20) : "",
          variants: variants.map((v) => ({
            id: v.id || newVariantId(),
            name: v.name.trim(),
            price: v.price.trim() === "" ? null : Number(v.price),
            stock: trackStock ? Number(v.stock) : null,
            photo: v.photo !== null && v.photo < photos.length ? v.photo : null,
          })),
          featured: form.get("featured") === "on",
          active: form.get("active") === "on",
        },
        product?.id,
      );
      await repo.saveProductImages(savedId, extras);
      if (loadAnother) navigate(`/admin/productos/nuevo?c=${category}`, { state: { guardado: name.trim() } });
      else navigate("/admin/productos");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!product || !confirm(`¿Eliminar "${product.name}"? No se puede deshacer. Si solo querés que no se vea, destildá "Visible en el catálogo".`)) return;
    setBusy(true);
    try {
      await repo.deleteProduct(product.id);
      navigate("/admin/productos");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo eliminar.");
      setBusy(false);
    }
  }

  const shareUrl = `${location.origin}/p/${slugify(slug || name)}`;

  return (
    <form ref={formRef} onSubmit={(e) => { e.preventDefault(); void save(new FormData(e.currentTarget)); }} className="grid gap-4">
      <Link to="/admin/productos" className="text-sm text-oro">
        ← Productos
      </Link>
      <h1 className="font-display text-3xl">{product ? "Editar producto" : copyOf ? "Duplicar producto" : "Nuevo producto"}</h1>
      {copyOf && <p className="-mt-2 text-sm text-crema/70">Copia de «{copyOf.name}»: cambiá lo que sea distinto (nombre, color, foto) y guardá.</p>}

      <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
        {/* Fotos */}
        <Card className="grid content-start gap-3">
          <PhotoPicker photos={photos} onChange={setPhotos} name={name} category={category} onError={setError} />
        </Card>

        {/* Datos */}
        <Card className="grid content-start gap-4">
          <label className="grid gap-1 text-sm font-medium">
            Nombre
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
              required
              className={inputClass}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Subtítulo (opcional)
            <input
              name="subtitle"
              defaultValue={base?.subtitle}
              maxLength={80}
              placeholder="Ej.: Malbec para compartir"
              className={inputClass}
            />
            <span className="text-xs font-normal text-crema/70">Se ve debajo del nombre, en la tienda y en el panel.</span>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Descripción
            <textarea name="description" defaultValue={base?.description} rows={3} className={inputClass} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-sm font-medium">
              Precio ($)
              <input
                name="price"
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                defaultValue={base?.price ?? undefined}
                required={!onRequest}
                disabled={onRequest}
                placeholder={onRequest ? "A consultar" : undefined}
                className={`${inputClass} disabled:opacity-50`}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Categoría
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="grid gap-1 text-sm font-medium">
            Precio anterior ($, opcional)
            <input
              name="oldPrice"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              defaultValue={base?.oldPrice ?? undefined}
              placeholder="Ej.: 40000"
              className={inputClass}
            />
            <span className="text-xs font-normal text-crema/70">Si es más alto que el precio, la tienda lo muestra tachado con la etiqueta "-X%" y el producto entra en Ofertas.</span>
          </label>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={onRequest} onChange={(e) => setOnRequest(e.target.checked)} className="mt-0.5 accent-oro" />
            <span>
              Precio a consultar
              <span className="block text-xs text-crema/70">
                La tienda muestra "Consultar" y se puede agregar igual. El precio se completa después, con EDITAR PRECIOS en el pedido.
              </span>
            </span>
          </label>

          <div className="grid grid-cols-2 items-end gap-3">
            <label className="flex items-center gap-2 pb-2.5 text-sm">
              <input type="checkbox" checked={trackStock} onChange={(e) => setTrackStock(e.target.checked)} className="accent-oro" />
              Controlar stock
            </label>
            {trackStock && variants.length === 0 && (
              <label className="grid gap-1 text-sm font-medium">
                Stock
                <input name="stock" type="number" min={0} step={1} inputMode="numeric" defaultValue={base?.stock ?? 0} className={inputClass} />
              </label>
            )}
          </div>

          <VariantsEditor
            label={variantLabel}
            onLabel={setVariantLabel}
            variants={variants}
            onChange={setVariants}
            trackStock={trackStock}
            photoCount={photos.length}
          />

          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="active" defaultChecked={base?.active ?? true} className="accent-oro" />
              Visible en el catálogo
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="featured" defaultChecked={base?.featured} className="accent-oro" />
              Destacado (aparece primero)
            </label>
          </div>

          <details className="text-sm">
            <summary className="cursor-pointer text-crema/70">Link del producto</summary>
            <div className="mt-2 grid gap-2">
              <input
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                className={inputClass}
              />
              <p className="break-all text-xs text-crema/70">{shareUrl}</p>
              <button type="button" onClick={() => void navigator.clipboard?.writeText(shareUrl)} className="justify-self-start text-xs text-oro underline">
                Copiar link para Instagram
              </button>
            </div>
          </details>
        </Card>
      </div>

      {error && (
        <p role="alert" className="border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button disabled={busy} className="btn-oro px-6 py-3 disabled:opacity-50">
          {busy ? "Guardando…" : "Guardar"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => formRef.current?.reportValidity() && void save(new FormData(formRef.current), true)}
          className="px-6 py-3 border border-oro/30 disabled:opacity-50"
        >
          Guardar y cargar otro
        </button>
        {product && (
          <Link to={`/admin/productos/nuevo?copiar=${product.id}`} className="px-6 py-3 border border-oro/30">
            Duplicar producto
          </Link>
        )}
        <Link to="/admin/productos" className="rounded-none px-6 py-3 border border-oro/30">
          Cancelar
        </Link>
        {product && (
          <button type="button" onClick={remove} disabled={busy} className="ml-auto text-sm text-red-300 underline">
            Eliminar
          </button>
        )}
      </div>
    </form>
  );
}
