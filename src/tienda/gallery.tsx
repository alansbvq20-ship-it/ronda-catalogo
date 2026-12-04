import { useEffect, useRef, useState } from "react";
import { ProductImage } from "../shared/product-image";
import { repo } from "../shared/repo";
import type { Product } from "../shared/types";
import { useAsync } from "../shared/use-async";

/**
 * Galería de la ficha: se desliza con el dedo y muestra puntitos.
 * La foto principal viene con el producto; las extra se leen recién acá (productImages/{id}),
 * así el catálogo no carga fotos que nadie abrió. Si no se pueden leer, queda solo la principal.
 */
export function Gallery({ product, photoIndex = null }: { product: Pick<Product, "id" | "name" | "category" | "image">; photoIndex?: number | null }) {
  const { data: extras } = useAsync(() => repo.getProductImages(product.id).catch(() => [] as string[]), [product.id]);
  const slides: (string | null)[] = [product.image, ...(extras ?? [])];
  const [current, setCurrent] = useState(0);
  const track = useRef<HTMLDivElement>(null);

  function goTo(index: number) {
    const el = track.current;
    if (el) el.scrollTo({ left: index * el.clientWidth, behavior: "smooth" });
  }

  // Si el cliente elige una variante con foto propia, la galería salta a esa foto.
  const count = slides.length;
  useEffect(() => {
    if (photoIndex !== null && photoIndex < count) goTo(photoIndex);
  }, [photoIndex, count]);

  return (
    <div className="animate-fade-up min-w-0">
      <div
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          setCurrent(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto border border-oro/25 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((src, i) => (
          <div key={i} className="w-full shrink-0 snap-center">
            <ProductImage
              name={slides.length > 1 ? `${product.name} (foto ${i + 1})` : product.name}
              category={product.category}
              image={src}
              className="aspect-square w-full"
            />
          </div>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="mt-2 flex justify-center">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Ver foto ${i + 1} de ${slides.length}`}
              aria-current={i === current}
              className="grid h-6 w-6 place-items-center"
            >
              <span className={`h-2 w-2 rounded-full ${i === current ? "bg-oro" : "bg-crema/30"}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
