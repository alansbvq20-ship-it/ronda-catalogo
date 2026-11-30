import { useState } from "react";
import { Link, useParams } from "react-router";
import { formatARS } from "../../shared/format";
import { ProductImage } from "../../shared/product-image";
import { useCart } from "../cart";
import { useCatalog } from "../catalog";
import { ProductCard } from "../product-card";
import { NotFound } from "./not-found";

// Ficha de producto. El link /p/<slug> lo podés compartir en Instagram.
export function ProductPage() {
  const { slug } = useParams();
  const { products, categories } = useCatalog();
  const { items, add } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const product = products.find((p) => p.slug === slug);
  if (!product) return <NotFound />;

  const inCart = items.find((i) => i.productId === product.id)?.quantity ?? 0;
  const available = product.stock === null ? 20 : Math.max(0, product.stock - inCart);
  const category = categories.find((c) => c.slug === product.category);
  const related = products.filter((p) => p.category === product.category && p.id !== product.id).slice(0, 4);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <nav className="text-sm text-black/60">
        <Link to="/" className="hover:underline">
          Inicio
        </Link>
        {category && (
          <>
            {" / "}
            <Link to={`/?c=${category.slug}`} className="hover:underline">
              {category.name}
            </Link>
          </>
        )}
      </nav>

      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-black/5">
          <ProductImage name={product.name} category={product.category} image={product.image} className="aspect-square w-full" />
        </div>

        <div className="flex flex-col gap-4">
          <h1 className="font-display text-3xl leading-tight sm:text-4xl">{product.name}</h1>
          <p className="text-3xl font-semibold text-yerba-700">{formatARS(product.price)}</p>
          {product.description && <p className="leading-relaxed text-black/70">{product.description}</p>}

          {product.stock === 0 ? (
            <p className="rounded-xl bg-black/5 px-4 py-3 text-center text-sm">Sin stock por ahora.</p>
          ) : (
            <div className="flex items-stretch gap-3">
              <div className="flex items-center rounded-full ring-1 ring-black/15">
                <button
                  className="px-4 py-3 text-lg disabled:opacity-30"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  aria-label="Restar uno"
                >
                  −
                </button>
                <span className="w-6 text-center tabular-nums">{quantity}</span>
                <button
                  className="px-4 py-3 text-lg disabled:opacity-30"
                  onClick={() => setQuantity((q) => Math.min(available, q + 1))}
                  disabled={quantity >= available}
                  aria-label="Sumar uno"
                >
                  +
                </button>
              </div>
              <button
                disabled={available === 0}
                onClick={() => {
                  add(
                    {
                      productId: product.id,
                      slug: product.slug,
                      name: product.name,
                      price: product.price,
                      category: product.category,
                      image: product.image,
                    },
                    Math.min(quantity, available),
                  );
                  setAdded(true);
                  setQuantity(1);
                }}
                className="flex-1 rounded-full bg-yerba-700 px-6 py-3 font-medium text-white hover:bg-yerba-900 disabled:bg-black/10 disabled:text-black/40"
              >
                {available === 0 ? "Ya tenés todo el stock" : "Agregar al pedido"}
              </button>
            </div>
          )}

          {added && (
            <p className="text-sm text-yerba-700">
              ¡Agregado!{" "}
              <Link to="/carrito" className="font-medium underline">
                Ver mi pedido
              </Link>{" "}
              o seguí mirando.
            </p>
          )}
          {product.stock !== null && product.stock > 0 && product.stock <= 3 && (
            <p className="text-sm text-calabaza-600">¡Quedan solo {product.stock}!</p>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl">También te puede gustar</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
