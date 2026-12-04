import { formatPrice } from "../shared/format";
import { offerOf } from "../shared/offers";
import type { Product } from "../shared/types";

/** Precio con la oferta: el anterior tachado y la etiqueta "-25%". Sin oferta, solo el precio. */
export function OfferPrice({ product, price, className = "" }: { product: Pick<Product, "oldPrice">; price: number | null; className?: string }) {
  const offer = offerOf(product, price);
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2 ${className}`}>
      <span>{formatPrice(price)}</span>
      {offer && (
        <>
          <s className="text-[0.8em] font-normal text-crema/60">
            <span className="sr-only">Antes </span>
            {formatPrice(offer.oldPrice)}
          </s>
          <span className="bg-calabaza-400 px-1.5 py-0.5 font-sans text-[11px] font-bold uppercase tracking-[0.1em] text-noche">-{offer.percent}%</span>
        </>
      )}
    </span>
  );
}
