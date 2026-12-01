import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ProductImage } from "../../shared/product-image";
import { repo } from "../../shared/repo";
import { useAsync } from "../../shared/use-async";
import type { Category, Product } from "../../shared/types";
import { slugify } from "../../shared/slug";
import { compressImage } from "../image";
import { Card, inputClass } from "../ui";

export function ProductEditPage() {
  const { id } = useParams();
  const { data, error, loading } = useAsync(async () => {
    const [products, categories] = await Promise.all([repo.listProducts({ all: true }), repo.listCategories()]);
    return { product: id ? products.find((p) => p.id === id) : undefined, categories };
  }, [id]);

  if (loading) return <p className="text-crema/70">Cargando…</p>;
  if (error) return <p className="text-red-300">{error.message}</p>;
  if (id && !data?.product) return <p>No existe este producto.</p>;
  // key: si cambia el producto, el formulario arranca de cero
  return <ProductForm key={id ?? "nuevo"} product={data!.product} categories={data!.categories} />;
}

function ProductForm({ product, categories }: { product?: Product; categories: Category[] }) {
  const navigate = useNavigate();
  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(product));
  const [image, setImage] = useState<string | null>(product?.image ?? null);
  const [category, setCategory] = useState(product?.category ?? categories[0]?.slug ?? "");
  const [onRequest, setOnRequest] = useState(product ? product.price === null : false); // precio a consultar
  const [trackStock, setTrackStock] = useState(product ? product.stock !== null : true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pickImage(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      setImage(await compressImage(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo usar la foto.");
    }
  }

  async function save(form: FormData) {
    setError(null);
    const price = onRequest ? null : Number(form.get("price"));
    const stock = Number(form.get("stock"));
    const finalSlug = slugify(slug || name);
    if (name.trim().length < 2) return setError("Escribí el nombre del producto.");
    if (!finalSlug) return setError("El link del producto no puede quedar vacío.");
    if (!category) return setError("Creá una categoría primero (en Ajustes).");
    if (price !== null && (!Number.isInteger(price) || price < 0)) return setError("El precio tiene que ser un número entero, sin puntos ni centavos.");
    if (trackStock && (!Number.isInteger(stock) || stock < 0)) return setError("El stock tiene que ser un número entero.");

    setBusy(true);
    try {
      await repo.saveProduct(
        {
          name: name.trim(),
          slug: finalSlug,
          subtitle: String(form.get("subtitle") ?? "").trim().slice(0, 80),
          description: String(form.get("description") ?? "").trim(),
          price,
          category,
          image,
          stock: trackStock ? stock : null,
          featured: form.get("featured") === "on",
          active: form.get("active") === "on",
        },
        product?.id,
      );
      navigate("/admin/productos");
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
    <form onSubmit={(e) => { e.preventDefault(); void save(new FormData(e.currentTarget)); }} className="grid gap-4">
      <Link to="/admin/productos" className="text-sm text-oro">
        ← Productos
      </Link>
      <h1 className="font-display text-3xl">{product ? "Editar producto" : "Nuevo producto"}</h1>

      <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
        {/* Foto */}
        <Card className="grid content-start gap-3">
          <div className="aspect-square overflow-hidden rounded-none bg-noche">
            <ProductImage name={name} category={category} image={image} className="h-full w-full" />
          </div>
          <label className="cursor-pointer rounded-none bg-panel px-4 py-2.5 text-center text-sm font-medium border border-oro/30">
            {image ? "Cambiar foto" : "Subir foto"}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pickImage(e.target.files?.[0])} />
          </label>
          {image && (
            <button type="button" onClick={() => setImage(null)} className="text-sm text-crema/70 underline">
              Quitar foto
            </button>
          )}
          <p className="text-xs text-crema/60">Se recorta cuadrada y se comprime sola. Mejor con fondo claro.</p>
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
              defaultValue={product?.subtitle}
              maxLength={80}
              placeholder="Ej.: Malbec para compartir"
              className={inputClass}
            />
            <span className="text-xs font-normal text-crema/70">Se ve debajo del nombre, en la tienda y en el panel.</span>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Descripción
            <textarea name="description" defaultValue={product?.description} rows={3} className={inputClass} />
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
                defaultValue={product?.price ?? undefined}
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
            {trackStock && (
              <label className="grid gap-1 text-sm font-medium">
                Stock
                <input name="stock" type="number" min={0} step={1} inputMode="numeric" defaultValue={product?.stock ?? 0} className={inputClass} />
              </label>
            )}
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="active" defaultChecked={product?.active ?? true} className="accent-oro" />
              Visible en el catálogo
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="featured" defaultChecked={product?.featured} className="accent-oro" />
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
