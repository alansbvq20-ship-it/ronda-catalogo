import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { formatPrice } from "../shared/format";
import { ProductImage } from "../shared/product-image";
import { lineKey, type Product } from "../shared/types";
import { LOW_STOCK, hasVariants, isSoldOut, priceFrom, totalStock } from "../shared/variants";
import { useCart } from "./cart";
import { OfferPrice } from "./offer-price";

/** Botones − y + (cantidad). Se usan en cada fila del catálogo y en la ficha. */
export function Stepper({
  quantity,
  onMinus,
  onPlus,
  plusDisabled = false,
  minusDisabled = false,
  name,
}: {
  quantity: number;
  onMinus: () => void;
  onPlus: () => void;
  plusDisabled?: boolean;
  minusDisabled?: boolean;
  name: string;
}) {
  const btn = "grid h-11 w-11 place-items-center text-xl leading-none text-oro disabled:opacity-35";
  return (
    <div className="inline-flex shrink-0 items-center border border-oro">
      <button type="button" className={btn} onClick={onMinus} disabled={minusDisabled} aria-label={`Restar uno de ${name}`}>
        −
      </button>
      <span className="w-7 text-center text-base font-medium tabular-nums text-crema" aria-live="polite">
        {quantity}
      </span>
      <button type="button" className={btn} onClick={onPlus} disabled={plusDisabled} aria-label={`Sumar uno de ${name}`}>
        +
      </button>
    </div>
  );
}

/** Visor de foto en grande: se cierra con la X, tocando afuera o con Esc. */
function Lightbox({ product, onClose }: { product: Product; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // que no se mueva la página de fondo
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      onClick={onClose}
      className="animate-fade-in fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-panel/95 p-4"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        className="absolute right-2 top-2 grid h-11 w-11 place-items-center text-3xl leading-none text-crema"
      >
        ×
      </button>
      <div onClick={(e) => e.stopPropagation()} className="aspect-square border border-oro/40" style={{ width: "min(100%, 70dvh)" }}>
        <ProductImage name={product.name} category={product.category} image={product.image} className="h-full w-full" />
      </div>
      <p className="text-center font-display text-2xl font-semibold text-crema">
        {product.name} <span className="text-oro">· {formatPrice(product.price)}</span>
      </p>
    </div>,
    document.body,
  );
}

/** Un producto del catálogo, en formato fila: foto, nombre, detalle, precio y "Agregar". */
export function ProductRow({ product }: { product: Product }) {
  const { items, add, setQuantity, remove } = useCart();
  const [zoom, setZoom] = useState(false);
  const withVariants = hasVariants(product);
  const key = lineKey({ productId: product.id });
  const inCart = items.find((i) => lineKey(i) === key)?.quantity ?? 0;
  const stock = totalStock(product);
  const soldOut = isSoldOut(product);
  const maxed = stock !== null && inCart >= stock;
  const lowStock = stock !== null && stock > 0 && stock <= LOW_STOCK;
  const { price, varies } = priceFrom(product);

  return (
    <article className="flex gap-4 border-b border-oro/15 py-5 last:border-b-0">
      <button
        type="button"
        onClick={() => setZoom(true)}
        aria-label={`Ver foto de ${product.name} en grande`}
        className="size-24 shrink-0 overflow-hidden border border-oro/25 sm:size-28"
      >
        <ProductImage
          name={product.name}
          category={product.category}
          image={product.image}
          className={`h-full w-full ${soldOut ? "opacity-40 grayscale" : ""}`}
        />
      </button>

      <div className="flex min-w-0 flex-1 flex-col">
        {(product.featured || lowStock) && !soldOut && (
          <p className={`mb-0.5 text-xs font-medium uppercase tracking-[0.15em] ${lowStock ? "text-calabaza-400" : "text-oro"}`}>
            {lowStock ? "Últimas unidades" : "Destacado"}
          </p>
        )}
        <Link to={`/p/${product.slug}`} className="break-words font-display text-xl font-semibold leading-tight text-crema">
          {product.name}
        </Link>
        {product.subtitle && <p className="mt-0.5 text-sm font-medium text-oro/90">{product.subtitle}</p>}
        {product.description && <p className="mt-1 line-clamp-2 text-sm leading-snug text-crema/70">{product.description}</p>}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3">
          <span className="text-base font-medium tabular-nums text-crema">
            {varies && <span className="mr-1 text-xs uppercase tracking-[0.15em] text-crema/70">Desde</span>}
            <OfferPrice product={product} price={price} />
          </span>
          {soldOut ? (
            <span className="text-xs font-semibold uppercase tracking-[0.15em] text-calabaza-400">Sin stock</span>
          ) : withVariants ? (
            <Link to={`/p/${product.slug}`} className="btn-oro px-5" aria-label={`Elegir ${product.variantLabel || "opción"} de ${product.name}`}>
              Elegir
            </Link>
          ) : inCart > 0 ? (
            <Stepper
              quantity={inCart}
              name={product.name}
              onMinus={() => (inCart <= 1 ? remove(key) : setQuantity(key, inCart - 1))}
              onPlus={() => setQuantity(key, inCart + 1)}
              plusDisabled={maxed}
            />
          ) : (
            <button
              type="button"
              className="btn-oro px-5"
              aria-label={`Agregar ${product.name}`}
              onClick={() =>
                add({
                  productId: product.id,
                  slug: product.slug,
                  name: product.name,
                  price: product.price,
                  category: product.category,
                  image: product.image,
                  variantId: "",
                  variant: "",
                })
              }
            >
              Agregar
            </button>
          )}
        </div>
      </div>

      {zoom && <Lightbox product={product} onClose={() => setZoom(false)} />}
    </article>
  );
}
