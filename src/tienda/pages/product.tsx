import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { formatARS } from "../../shared/format";
import { lineKey } from "../../shared/types";
import { LOW_STOCK, findVariant, hasVariants, isSoldOut, priceFrom, stockOf, totalStock, unitPriceOf } from "../../shared/variants";
import { completeYourRound, kindOf } from "../../shared/suggestions";
import { track } from "../analytics";
import { Gallery } from "../gallery";
import { OfferPrice } from "../offer-price";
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
  const [pickedVariant, setPickedVariant] = useState("");

  const product = products.find((p) => p.slug === slug);
  // Medición: una vista por producto abierto
  const viewedId = product?.id;
  useEffect(() => {
    const p = products.find((x) => x.id === viewedId);
    if (p) track({ type: "view_product", id: p.id, name: p.name, price: p.price, category: p.category });
  }, [viewedId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!product) return <NotFound />;

  // Con variantes hay que elegir una antes de agregar (si hay una sola, ya viene elegida).
  const withVariants = hasVariants(product);
  const variantId = findVariant(product, pickedVariant)?.id ?? (product.variants.length === 1 ? product.variants[0].id : "");
  const variant = findVariant(product, variantId);
  const needsChoice = withVariants && !variant;
  const label = product.variantLabel || "opción";
  const price = needsChoice ? priceFrom(product) : { price: unitPriceOf(product, variantId), varies: false };
  const stock = needsChoice ? totalStock(product) : stockOf(product, variantId);
  const soldOut = isSoldOut(product);

  const inCart = items.find((i) => lineKey(i) === lineKey({ productId: product.id, variantId }))?.quantity ?? 0;
  const available = stock === null ? 20 : Math.max(0, stock - inCart);
  const category = categories.find((c) => c.slug === product.category);
  const related = products.filter((p) => p.category === product.category && p.id !== product.id).slice(0, 4);
  const complete = completeYourRound(product, products, categories); // de otros rubros: bombillas, yerbas, termos…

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
        <Gallery key={product.id} product={product} photoIndex={variant?.photo ?? null} />

        <div className="flex min-w-0 flex-col gap-4 md:pt-4">
          {category && <p className="text-xs font-medium uppercase tracking-[0.2em] text-oro">{category.name}</p>}
          <h1 className="break-words font-display text-4xl font-semibold leading-[1.05] sm:text-5xl">{product.name}</h1>
          {product.subtitle && <p className="-mt-2 text-lg text-crema/75">{product.subtitle}</p>}
          <p className="text-2xl font-medium text-oro">
            {price.varies && <span className="mr-2 text-xs uppercase tracking-[0.15em] text-crema/70">Desde</span>}
            <OfferPrice product={product} price={price.price} />
          </p>
          <div className="h-px bg-oro/30" />
          {product.description && <p className="text-base leading-relaxed text-crema/80 sm:text-lg">{product.description}</p>}

          {withVariants && !soldOut && (
            <fieldset>
              <legend className="mb-2 text-xs font-medium uppercase tracking-[0.2em] text-crema/75">
                {product.variantLabel || "Opción"}
                {variant && <span className="ml-2 normal-case tracking-normal text-oro">{variant.name}</span>}
              </legend>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const out = v.stock === 0;
                  const on = v.id === variantId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={out}
                      aria-pressed={on}
                      onClick={() => {
                        setPickedVariant(v.id);
                        setQuantity(1);
                        setAdded(false);
                      }}
                      className={`min-h-11 border px-4 py-2 text-sm ${
                        on ? "border-oro bg-oro font-semibold text-noche" : out ? "border-oro/25 text-crema/40 line-through" : "border-oro/60 text-crema"
                      }`}
                    >
                      {v.name}
                      {out && <span className="ml-1 text-[11px] no-underline">· agotado</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {soldOut ? (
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
                disabled={available === 0 || needsChoice}
                onClick={() => {
                  add(
                    {
                      productId: product.id,
                      slug: product.slug,
                      name: variant ? `${product.name} (${variant.name})` : product.name,
                      price: price.price,
                      category: product.category,
                      image: product.image,
                      variantId,
                      variant: variant?.name ?? "",
                    },
                    Math.min(quantity, available),
                  );
                  setAdded(true);
                  setQuantity(1);
                }}
                className="btn-oro min-h-11 min-w-0 flex-1 px-3"
              >
                {needsChoice ? `Elegí ${label.toLowerCase()}` : available === 0 ? "Ya tenés todo el stock" : "Agregar al pedido"}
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
          {stock !== null && stock > 0 && stock <= LOW_STOCK && (
            <p className="text-sm font-medium text-calabaza-400">¡Quedan solo {stock}!</p>
          )}
          {/cuero/i.test(`${product.name} ${product.description}`) && (
            <p className="border border-oro/30 bg-panel p-3 text-sm text-crema/80">
              Mate forrado en cuero: cebalo sin mojar el borde ni el cuero.{" "}
              <Link to="/guia/cuidados#cebar" className="text-oro underline underline-offset-4">
                Ver cómo →
              </Link>
            </p>
          )}
          {kindOf(category) === "mate" && (
            <Link to="/guia/cuidados#cebar" className="text-sm text-oro underline underline-offset-4">
              Cómo cuidar tu mate
            </Link>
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

      {complete.length > 0 && (
        <section className="mx-auto mt-12 max-w-3xl" aria-labelledby="completa-tu-ronda">
          <h2 id="completa-tu-ronda" className="font-display text-[30px] font-semibold leading-none text-oro">
            Completá tu ronda
          </h2>
          <p className="mt-1 text-sm text-crema/70">Lo que más se suma a este producto.</p>
          <div className="mt-3 h-px bg-oro/30" />
          <div>
            {complete.map((p) => (
              <ProductRow key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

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
