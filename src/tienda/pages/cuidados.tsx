import { Link } from "react-router";

// Guía fija de cuidados del mate (/guia/cuidados). Tiene 3 secciones con ancla: #curar, #cebar y #limpiar.
// /guia/curar-mate (el link viejo) redirige acá, ver main.tsx.
const PASOS_CURADO = [
  { t: "Llenalo con yerba usada", d: "Llená el mate con yerba usada y ya húmeda (o con yerba nueva y un poco de agua tibia). Dejá que se empape bien." },
  { t: "Agregá agua tibia", d: "Sumá agua tibia, nunca hirviendo, hasta cubrir la yerba. Apretá la yerba contra las paredes con una cuchara." },
  { t: "Dejalo reposar", d: "Dejalo así entre 24 y 48 horas. Con eso el mate toma sabor, se ablanda la fibra y se asienta el material." },
  { t: "Vaciá y raspá", d: "Tirá la yerba y raspá suavemente el interior con una cuchara para sacar los restos sueltos." },
  { t: "Enjuagá y secalo bien", d: "Enjuagalo con agua tibia, dejalo boca arriba y que se seque del todo, lejos del sol directo, antes de usarlo." },
];

const PASOS_CEBADO = [
  "Cargá la yerba hasta 3/4 del mate, nunca hasta el borde.",
  "Inclinalo y dejá la yerba de un costado, formando una “montañita”.",
  "Cebá despacio, apoyando el pico del termo sobre la bombilla, en el hueco del costado bajo.",
  "El agua tiene que quedar siempre por debajo de la virola: si se acerca al borde, pará.",
  "No lo llenes de más ni lo dejes derramar. Si se moja el borde o el cuero, secalo enseguida con un repasador.",
  "Tené siempre la bombilla apoyada en el fondo, así el agua va directo a la yerba.",
];

const PASOS_LIMPIEZA = [
  "Cuando terminás, vaciá la yerba enseguida: no la dejes adentro de un día para otro.",
  "Enjuagá solo el interior con agua, sin mojar el cuero. Nunca lo sumerjas ni lo pongas bajo la canilla abierta.",
  "No uses detergente, lavandina ni el lavavajillas.",
  "Dejalo secar con la boca hacia arriba, en un lugar ventilado y a la sombra (no al sol ni cerca del fuego).",
  "Guardalo bien seco y sin tapar. Si aparece una mancha blanca adentro, raspala suave y volvé a curarlo.",
];

const INDICE = [
  { id: "curar", n: 1, t: "Cómo curarlo" },
  { id: "cebar", n: 2, t: "Cómo cebarlo sin mojar el cuero" },
  { id: "limpiar", n: 3, t: "Cómo limpiarlo y guardarlo" },
];

const titulo = "font-display text-3xl font-semibold uppercase leading-tight text-oro sm:text-4xl";

function Lista({ items }: { items: string[] }) {
  return (
    <ul className="mt-5 grid gap-3">
      {items.map((t) => (
        <li key={t} className="flex gap-3 border border-oro/20 bg-panel p-4 text-sm leading-relaxed text-crema/80">
          <span className="text-oro" aria-hidden>✓</span>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function CuidadosPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <Link to="/" className="text-sm text-oro">
        ← Volver al catálogo
      </Link>
      <h1 className="mt-4 font-display text-4xl font-semibold text-oro">Cómo cuidar tu mate</h1>
      <p className="mt-3 text-crema/75">Todo lo que tenés que saber para que tu mate dure años: curarlo, cebarlo bien y guardarlo.</p>

      {/* Índice: baja con scroll suave a cada sección */}
      <nav aria-label="Índice de la guía" className="mt-6 border border-oro/25 bg-panel p-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-crema/60">En esta guía</p>
        <ol className="mt-2 grid gap-1">
          {INDICE.map((s) => (
            <li key={s.id}>
              <Link to={`#${s.id}`} className="flex min-h-11 items-center gap-3 text-sm hover:text-oro">
                <span className="font-display text-2xl leading-none text-oro">{s.n}</span>
                {s.t}
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      {/* 1 */}
      <section id="curar" className="mt-12 scroll-mt-20">
        <h2 className={titulo}>1. Cómo curarlo</h2>
        <p className="mt-2 text-sm text-crema/70">Antes del primer uso.</p>
        <p className="mt-3 text-crema/75">Curar el mate es prepararlo antes del primer uso. Un mate bien curado dura más y no cambia el sabor de la yerba.</p>
        <ol className="mt-6 grid gap-4">
          {PASOS_CURADO.map((p, i) => (
            <li key={p.t} className="flex gap-4 border border-oro/20 bg-panel p-4">
              <span className="font-display text-3xl leading-none text-oro">{i + 1}</span>
              <div>
                <h3 className="font-semibold">{p.t}</h3>
                <p className="mt-1 text-sm leading-relaxed text-crema/75">{p.d}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-crema/70">
          Tip: después de cada uso, vaciá la yerba y dejalo secar boca arriba. Así evitás la humedad y el mal olor.
        </p>
      </section>

      {/* Recuadro destacado, arriba de la sección 2 */}
      <aside className="mt-12 border-2 border-oro bg-oro/10 p-5 text-center">
        <p className="font-display text-2xl font-semibold leading-snug text-oro">Lo más importante: el agua nunca por encima de la virola.</p>
      </aside>

      {/* 2 */}
      <section id="cebar" className="mt-8 scroll-mt-20">
        <h2 className={titulo}>2. Cómo cebarlo sin que entre agua entre el cuero y la calabaza</h2>
        <p className="mt-3 text-crema/75">Si tu mate es forrado en cuero, el agua nunca tiene que tocar el borde ni el cuero.</p>
        <p className="mt-2 text-crema/75">Si se filtra entre el cuero y la calabaza, no se seca y aparecen manchas, olor y moho.</p>
        <Lista items={PASOS_CEBADO} />
      </section>

      {/* 3 */}
      <section id="limpiar" className="mt-12 scroll-mt-20">
        <h2 className={titulo}>3. Cómo limpiarlo y guardarlo</h2>
        <Lista items={PASOS_LIMPIEZA} />
      </section>
    </div>
  );
}
