import { Link } from "react-router";

// Guía fija: cómo curar un mate nuevo. Se enlaza desde la ficha de los mates.
const PASOS = [
  { t: "Llenalo con yerba usada", d: "Llená el mate con yerba usada y ya húmeda (o con yerba nueva y un poco de agua tibia). Dejá que se empape bien." },
  { t: "Agregá agua tibia", d: "Sumá agua tibia, nunca hirviendo, hasta cubrir la yerba. Apretá la yerba contra las paredes con una cuchara." },
  { t: "Dejalo reposar", d: "Dejalo así entre 24 y 48 horas. Con eso el mate toma sabor, se ablanda la fibra y se asienta el material." },
  { t: "Vaciá y raspá", d: "Tirá la yerba y raspá suavemente el interior con una cuchara para sacar los restos sueltos." },
  { t: "Enjuagá y secalo bien", d: "Enjuagalo con agua tibia, dejalo boca abajo y que se seque del todo, lejos del sol directo, antes de usarlo." },
];

export function CurarMatePage() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <Link to="/" className="text-sm text-oro">
        ← Volver al catálogo
      </Link>
      <h1 className="mt-4 font-display text-4xl font-semibold text-oro">Cómo curar tu mate</h1>
      <p className="mt-3 text-crema/75">Curar el mate es prepararlo antes del primer uso. Un mate bien curado dura más y no cambia el sabor de la yerba.</p>
      <ol className="mt-8 grid gap-4">
        {PASOS.map((p, i) => (
          <li key={p.t} className="flex gap-4 border border-oro/20 bg-panel p-4">
            <span className="font-display text-3xl leading-none text-oro">{i + 1}</span>
            <div>
              <h2 className="font-semibold">{p.t}</h2>
              <p className="mt-1 text-sm leading-relaxed text-crema/75">{p.d}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-crema/70">
        Tip: después de cada uso, vaciá la yerba y dejalo secar boca abajo. Así evitás la humedad y el mal olor.
      </p>
    </div>
  );
}
