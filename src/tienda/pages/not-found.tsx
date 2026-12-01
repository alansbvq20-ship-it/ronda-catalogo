import { Link } from "react-router";

export function NotFound() {
  return (
    <div className="mx-auto max-w-md px-5 py-20 text-center">
      <h1 className="font-display text-4xl font-semibold">No encontramos esta página</h1>
      <p className="mt-3 text-crema/75">Puede que el producto ya no esté disponible.</p>
      <Link to="/" className="btn-oro mt-8">
        Ver el catálogo
      </Link>
    </div>
  );
}
