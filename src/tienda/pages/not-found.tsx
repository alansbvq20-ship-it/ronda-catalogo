import { Link } from "react-router";

export function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="font-display text-3xl">No encontramos esta página</h1>
      <p className="mt-2 text-black/60">Puede que el producto ya no esté disponible.</p>
      <Link to="/" className="mt-6 inline-block rounded-full bg-yerba-700 px-6 py-3 font-medium text-white">
        Ver el catálogo
      </Link>
    </div>
  );
}
