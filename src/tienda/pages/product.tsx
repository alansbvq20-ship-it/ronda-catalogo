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
  const { products, categories, settings } = useCatalog();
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
    <div className="mx-auto max-w-6xl px-5 py-4 sm:py-6">
      <nav className="flex flex-wrap gap-x-1 text-sm text-black/60">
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

      <div className="mt-4 grid gap-8 md:grid-cols-2 md:gap-12">
        <div className="animate-fade-up overflow-hidden rounded-[2rem] bg-white shadow-sm ring-1 ring-black/5">
          <ProductImage name={product.name} category={product.category} image={product.image} className="aspect-square w-full" />
        </div>

        <div className="flex flex-col gap-4 md:pt-6">
          {category && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-calabaza-600">{category.name}</p>}
          <h1 className="break-words font-display text-3xl leading-tight sm:text-5xl">{product.name}</h1>
          <p className="text-2xl font-semibold text-yerba-900 sm:text-3xl">{formatARS(product.price)}</p>
          {product.description && <p className="text-base leading-relaxed text-black/70 sm:text-lg">{product.description}</p>}

          {product.stock === 0 ? (
            <p className="rounded-xl bg-black/5 px-4 py-3 text-center text-sm">Sin stock por ahora.</p>
          ) : (
            <div className="flex items-stretch gap-3">
              <div className="flex shrink-0 items-center rounded-full ring-1 ring-black/15">
                <button
                  className="h-12 w-11 text-lg disabled:opacity-30"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  aria-label="Restar uno"
                >
                  −
                </button>
                <span className="w-5 text-center tabular-nums">{quantity}</span>
                <button
                  className="h-12 w-11 text-lg disabled:opacity-30"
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
                className="min-h-12 min-w-0 flex-1 rounded-full bg-yerba-700 px-4 py-3 font-semibold text-white shadow-lg transition hover:bg-yerba-900 active:scale-[0.98] disabled:bg-black/10 disabled:text-black/40 disabled:shadow-none"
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

      <ul className="mt-8 grid gap-3 rounded-3xl bg-white p-5 text-sm text-black/70 ring-1 ring-black/5 sm:grid-cols-3">
        <li>✓ Elegís y nos mandás el pedido por WhatsApp</li>
        <li>✓ Pagás en efectivo, transferencia o Mercado Pago</li>
        <li>✓ {settings.freeDeliveryFrom ? `Envío gratis desde ${formatARS(settings.freeDeliveryFrom)}` : "Envío o retiro, como prefieras"}</li>
      </ul>

      {related.length > 0 && (
        <section className="mt-10 sm:mt-14">
          <h2 className="font-display text-2xl sm:text-3xl">También te puede gustar</h2>
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:mt-5 sm:gap-x-4 sm:gap-y-7 md:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
