import { formatARS } from "../shared/format";
import type { Settings } from "../shared/types";

/** Lo que usa la portada. La tienda lo saca de Ajustes; la vista previa del panel, de lo que se está escribiendo. */
export type HeroData = Pick<Settings, "storeName" | "logo" | "heroImage" | "heroTitle" | "heroSubtitle" | "freeDeliveryFrom" | "announcement">;

/**
 * Portada de la tienda: un solo bloque de presentación.
 * La usan la tienda y la vista previa de Ajustes > Portada, así nunca se desparejan.
 * Los tamaños dependen del ancho del propio bloque (container queries), no de la pantalla:
 * en una vista previa de 360 px se ve igual que en un celular de 360 px.
 */
export function Hero({ data }: { data: HeroData }) {
  return (
    <section className="@container relative overflow-hidden">
      {data.heroImage ? (
        // Con foto: velo oscuro y encima el título y la bajada
        <>
          <img src={data.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-noche/70 via-noche/75 to-noche/95" />
          <div className="relative mx-auto max-w-3xl px-5 py-10 text-center @xl:py-16">
            <h1 className="animate-fade-up text-balance break-words font-display text-4xl font-semibold leading-[1.08] text-crema @xl:text-6xl">
              {data.heroTitle}
            </h1>
            <div className="mx-auto my-4 h-px w-16 bg-oro/70" />
            <p className="mx-auto max-w-md text-base leading-relaxed text-crema/85">{data.heroSubtitle}</p>
          </div>
        </>
      ) : (
        // Sin foto: logo, frase y línea de envío
        <div className="mx-auto flex max-w-3xl flex-col items-center px-5 pb-4 pt-6 text-center @xl:pb-6 @xl:pt-10">
          <h1 className="animate-fade-up">
            <img
              src={data.logo ?? "/logo-ronda.svg"}
              alt={data.storeName}
              className={data.logo ? "mx-auto h-28 w-28 object-cover @xl:h-36 @xl:w-36" : "mx-auto h-auto w-[min(60cqw,360px)]"}
            />
          </h1>
          <p className="mt-3 text-xs font-medium uppercase tracking-[0.3em] text-oro @xl:text-sm">Mates · Yerbas · Accesorios</p>
          {/* Si la barra de arriba ya habla del envío, no se repite acá */}
          {data.freeDeliveryFrom > 0 && !/env[ií]o/i.test(data.announcement) && (
            <p className="mt-2 text-xs uppercase tracking-[0.15em] text-crema/70">
              Envío sin cargo desde {formatARS(data.freeDeliveryFrom)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
