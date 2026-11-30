import { ProductArt } from "./product-art";

/** Foto del producto, o una ilustración si todavía no tiene. */
export function ProductImage({
  name,
  category,
  image,
  className = "",
}: {
  name: string;
  category: string;
  image: string | null;
  className?: string;
}) {
  if (image) return <img src={image} alt={name} loading="lazy" className={`object-cover ${className}`} />;
  return <ProductArt category={category} className={className} />;
}
