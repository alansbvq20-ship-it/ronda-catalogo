import { useEffect, useState } from "react";
import { Link } from "react-router";
import { formatArPhone, whatsappUrl } from "../../shared/order-logic";
import type { Interested } from "../../shared/types";
import { repo } from "../../shared/repo";
import { useAdminData } from "../orders-context";
import { Card, formatDateTime, PageTitle } from "../ui";

// Lista de gente que dejó su WhatsApp en la pantalla "Próximamente".
export function InterestedPage() {
  const { settings } = useAdminData();
  const [list, setList] = useState<Interested[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    return repo.watchInterested(setList, (e) => setError(e.message));
  }, []);

  async function remove(i: Interested) {
    if (!window.confirm(`¿Sacar a ${i.name} de la lista?`)) return;
    try {
      await repo.deleteInterested(i.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo borrar.");
    }
  }

  const storeName = settings?.storeName ?? "la tienda";

  return (
    <>
      <Link to="/admin/tienda" className="text-sm text-oro">
        ← Tienda
      </Link>
      <div className="mt-2">
        <PageTitle>Interesados</PageTitle>
      </div>
      <p className="mb-4 text-sm text-crema/70">Dejaron su WhatsApp para que les avises cuando abras. Tocá “Escribirle” para mandarles el aviso.</p>
      {error && <p role="alert" className="mb-4 border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}
      {list === null ? (
        <p className="text-crema/70">Cargando…</p>
      ) : list.length === 0 ? (
        <Card className="text-sm text-crema/70">Todavía no se anotó nadie.</Card>
      ) : (
        <ul className="grid gap-3">
          <li className="text-sm text-crema/70">{list.length} {list.length === 1 ? "persona" : "personas"}</li>
          {list.map((i) => (
            <li key={i.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{i.name}</p>
                  <p className="text-sm text-crema/70">
                    {formatArPhone(i.phone.replace(/^549/, "")) ?? i.phone}
                    {i.createdAt && ` · ${formatDateTime(i.createdAt)}`}
                  </p>
                </div>
                <div className="flex gap-2">
                  <a
                    href={whatsappUrl(i.phone, `Hola ${i.name}! Te escribimos de ${storeName}: ya abrimos la tienda.`)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-oro min-h-11"
                  >
                    Escribirle
                  </a>
                  <button type="button" onClick={() => remove(i)} className="min-h-11 border border-oro/40 px-3 text-xs uppercase tracking-[0.12em] text-crema/70" aria-label={`Sacar a ${i.name}`}>
                    Quitar
                  </button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
