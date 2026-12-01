import { useState } from "react";
import { Link, useParams } from "react-router";
import { formatARS, formatPrice } from "../../shared/format";
import { ProductImage } from "../../shared/product-image";
import { useCart } from "../cart";
import { useCatalog } from "../catalog";
import { ProductRow, Stepper } from "../product-card";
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
    <div className="mx-auto max-w-5xl px-5 py-5 sm:py-8">
      <nav className="flex flex-wrap gap-x-2 text-xs font-medium uppercase tracking-[0.15em] text-crema/75">
        <Link to="/" className="py-2 hover:text-oro">
          Inicio
        </Link>
        {category && (
          <>
            <span className="py-2 text-oro/60">/</span>
            <Link to={`/?c=${category.slug}`} className="py-2 hover:text-oro">
              {category.name}
            </Link>
          </>
        )}
      </nav>

      <div className="mt-3 grid gap-8 md:grid-cols-2 md:gap-12">
        <div className="animate-fade-up min-w-0 border border-oro/25">
          <ProductImage name={product.name} category={product.category} image={product.image} className="aspect-square w-full" />
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:pt-4">
          {category && <p className="text-xs font-medium uppercase tracking-[0.2em] text-oro">{category.name}</p>}
          <h1 className="break-words font-display text-4xl font-semibold leading-[1.05] sm:text-5xl">{product.name}</h1>
          {product.subtitle && <p className="-mt-2 text-lg text-crema/75">{product.subtitle}</p>}
          <p className="text-2xl font-medium text-oro">{formatPrice(product.price)}</p>
          <div className="h-px bg-oro/30" />
          {product.description && <p className="text-base leading-relaxed text-crema/80 sm:text-lg">{product.description}</p>}

          {product.stock === 0 ? (
            <p className="border border-calabaza-400/60 px-4 py-3 text-center text-sm font-medium text-calabaza-400">Sin stock por ahora.</p>
          ) : (
            <div className="flex items-stretch gap-3">
              <Stepper
                quantity={quantity}
                name={product.name}
                onMinus={() => setQuantity((q) => Math.max(1, q - 1))}
                onPlus={() => setQuantity((q) => Math.min(available, q + 1))}
                plusDisabled={quantity >= available}
              />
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
                className="btn-oro min-h-11 min-w-0 flex-1 px-3"
              >
                {available === 0 ? "Ya tenés todo el stock" : "Agregar al pedido"}
              </button>
            </div>
          )}

          {added && (
            <p className="text-sm text-oro">
              ¡Agregado!{" "}
              <Link to="/carrito" className="font-semibold underline underline-offset-4">
                Ver mi pedido
              </Link>{" "}
              o seguí mirando.
            </p>
          )}
          {product.stock !== null && product.stock > 0 && product.stock <= 3 && (
            <p className="text-sm font-medium text-calabaza-400">¡Quedan solo {product.stock}!</p>
          )}
        </div>
      </div>

      <ul className="mt-10 grid gap-3 border border-oro/20 bg-panel p-5 text-sm text-crema/80 sm:grid-cols-3">
        <li>
          <span className="text-oro">✓</span> Elegís y nos mandás el pedido por WhatsApp
        </li>
        <li>
          <span className="text-oro">✓</span> Pagás en efectivo, transferencia o Mercado Pago
        </li>
        <li>
          <span className="text-oro">✓</span>{" "}
          {settings.freeDeliveryFrom ? `Envío gratis desde ${formatARS(settings.freeDeliveryFrom)}` : "Envío o retiro, como prefieras"}
        </li>
      </ul>

      {related.length > 0 && (
        <section className="mx-auto mt-12 max-w-3xl">
          <h2 className="font-display text-[30px] font-semibold leading-none text-oro">También te puede gustar</h2>
          <div className="mt-3 h-px bg-oro/30" />
          <div>
            {related.map((p) => (
              <ProductRow key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
