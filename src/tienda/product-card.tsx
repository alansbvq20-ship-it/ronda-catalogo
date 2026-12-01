import { Link } from "react-router";
import { formatARS } from "../shared/format";
import { ProductImage } from "../shared/product-image";
import type { Product } from "../shared/types";
import { useCart } from "./cart";
import { CheckIcon, PlusIcon } from "./icons";

export function ProductCard({ product, className = "" }: { product: Product; className?: string }) {
  const { items, add } = useCart();
  const inCart = items.find((i) => i.productId === product.id)?.quantity ?? 0;
  const soldOut = product.stock === 0;
  const maxed = product.stock !== null && inCart >= product.stock;
  const lowStock = product.stock !== null && product.stock > 0 && product.stock <= 3;

  return (
    <div className={`group flex min-w-0 flex-col ${className}`}>
      <div className="relative overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5 transition duration-300 group-hover:shadow-lg">
        <Link to={`/p/${product.slug}`} className="block aspect-[4/5]">
          <ProductImage
            name={product.name}
            category={product.category}
            image={product.image}
            className={`h-full w-full transition duration-500 group-hover:scale-105 ${soldOut ? "opacity-50 grayscale" : ""}`}
          />
        </Link>

        {/* Etiquetas */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
          {soldOut ? (
            <span className="rounded-full bg-tinta/85 px-2.5 py-1 text-xs font-semibold text-white">Sin stock</span>
          ) : (
            <>
              {product.featured && (
                <span className="rounded-full bg-calabaza-600 px-2.5 py-1 text-xs font-semibold text-white">Destacado</span>
              )}
              {lowStock && (
                <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-calabaza-600">Últimas unidades</span>
              )}
            </>
          )}
        </div>

        {/* Botón rápido de agregar */}
        {!soldOut && (
          <button
            type="button"
            disabled={maxed}
            onClick={() =>
              add({
                productId: product.id,
                slug: product.slug,
                name: product.name,
                price: product.price,
                category: product.category,
                image: product.image,
              })
            }
            aria-label={`Agregar ${product.name}`}
            className={`absolute bottom-2 right-2 flex h-11 min-w-11 items-center justify-center gap-1 rounded-full px-3 text-sm font-semibold shadow-lg transition active:scale-90 ${
              inCart > 0 ? "bg-yerba-700 text-white" : "bg-white text-yerba-900 hover:bg-yerba-700 hover:text-white"
            } disabled:opacity-60`}
          >
            {inCart > 0 ? (
              <>
                <CheckIcon className="h-4 w-4" /> {inCart}
              </>
            ) : (
              <PlusIcon />
            )}
          </button>
        )}
      </div>

      <Link to={`/p/${product.slug}`} className="mt-2.5 px-1">
        <h3 className="line-clamp-2 break-words text-sm leading-snug text-tinta/90 sm:text-[15px]">{product.name}</h3>
        <p className="mt-0.5 font-semibold text-yerba-900">{formatARS(product.price)}</p>
      </Link>
    </div>
  );
}
