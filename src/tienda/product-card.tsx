import { Link } from "react-router";
import { formatARS } from "../shared/format";
import { ProductImage } from "../shared/product-image";
import type { Product } from "../shared/types";
import { useCart } from "./cart";

export function ProductCard({ product }: { product: Product }) {
  const { items, add } = useCart();
  const inCart = items.find((i) => i.productId === product.id)?.quantity ?? 0;
  const soldOut = product.stock === 0;
  const maxed = product.stock !== null && inCart >= product.stock;

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
      <Link to={`/p/${product.slug}`} className="relative block aspect-square overflow-hidden">
        <ProductImage
          name={product.name}
          category={product.category}
          image={product.image}
          className="h-full w-full transition duration-300 hover:scale-105"
        />
        {soldOut && (
          <span className="absolute left-2 top-2 rounded-full bg-tinta/80 px-2.5 py-1 text-xs font-medium text-white">
            Sin stock
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <Link to={`/p/${product.slug}`} className="text-sm font-medium leading-snug hover:underline sm:text-base">
          {product.name}
        </Link>
        <p className="font-semibold text-yerba-700">{formatARS(product.price)}</p>
        <button
          type="button"
          disabled={soldOut || maxed}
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
          className="mt-auto rounded-full bg-yerba-700 px-3 py-2 text-sm font-medium text-white transition hover:bg-yerba-900 disabled:bg-black/10 disabled:text-black/40"
        >
          {soldOut ? "Sin stock" : inCart > 0 ? `Agregar otro (${inCart})` : "Agregar"}
        </button>
      </div>
    </div>
  );
}
