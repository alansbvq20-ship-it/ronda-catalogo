import { useState } from "react";
import { launchChecklist } from "../shared/launch-check";
import { repo } from "../shared/repo";
import type { Settings } from "../shared/types";
import { useAsync } from "../shared/use-async";
import { useAdminData } from "./orders-context";
import { Card } from "./ui";

type Msg = { ok: boolean; text: string };

// "Antes de abrir": lista de pendientes y los botones para borrar lo que quedó de prueba.
export function LaunchCard({ settings, onMessage }: { settings: Settings; onMessage: (m: Msg) => void }) {
  const { orders } = useAdminData();
  const products = useAsync(() => repo.listProducts({ all: true }));
  const [busy, setBusy] = useState(false);

  const list = launchChecklist({ settings, products: products.data ?? [], orderCount: orders.length });
  const pending = list.filter((i) => !i.ok);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    try {
      onMessage({ ok: true, text: await action() });
      products.reload();
    } catch (e) {
      onMessage({ ok: false, text: e instanceof Error ? e.message : "No se pudo borrar." });
    } finally {
      setBusy(false);
    }
  }

  function deleteSamples() {
    if (!window.confirm("¿Borrar los productos de ejemplo? Los que cargaste vos no se tocan.")) return;
    void run(async () => {
      const n = await repo.deleteSampleProducts();
      return n === 0 ? "No había productos de ejemplo." : `Listo: se borraron ${n} productos de ejemplo.`;
    });
  }

  function deleteOrders() {
    if (!settings.comingSoon) {
      onMessage({ ok: false, text: "Por seguridad, solo se pueden borrar los pedidos con el modo “Próximamente” activado. Activalo, borrá y volvé a abrir." });
      return;
    }
    if (!window.confirm("¿Borrar TODOS los pedidos y volver a empezar desde el #1001? No se puede deshacer.")) return;
    void run(async () => {
      // Los pedidos que retienen stock lo devuelven antes de borrarse
      const all = await repo.listOrdersSince(new Date(0));
      for (const o of all) if (o.stockApplied) await repo.setOrderStatus(o.id, "cancelado");
      const n = await repo.deleteAllOrders();
      return n === 0 ? "No había pedidos." : `Listo: se borraron ${n} pedidos. El próximo es el #1001.`;
    });
  }

  const boton = "min-h-11 border border-oro/60 px-4 text-xs font-semibold uppercase tracking-[0.12em] text-oro disabled:opacity-50";

  return (
    <Card className={`mb-4 ${pending.length ? "" : "border-green-400/60"}`}>
      <h2 className="font-display text-2xl font-semibold text-oro">Antes de abrir</h2>
      <p className="mt-1 text-sm text-crema/70">
        {pending.length ? `Te faltan ${pending.length} cosas para dejar la tienda lista:` : "Todo listo: ya podés abrir la tienda."}
      </p>
      <ul className="mt-3 grid gap-1.5 text-sm">
        {list.map((i) => (
          <li key={i.id} className={`flex gap-2 ${i.ok ? "text-green-300" : "text-crema"}`}>
            <span aria-hidden className="w-4 shrink-0">{i.ok ? "✓" : "•"}</span>
            <span className="min-w-0">{i.text}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={busy} className={boton} onClick={deleteSamples}>
          Borrar productos de ejemplo
        </button>
        <button type="button" disabled={busy} className={boton} onClick={deleteOrders}>
          Borrar pedidos de prueba
        </button>
      </div>
      <p className="mt-2 text-xs text-crema/60">Los pedidos solo se pueden borrar con “Próximamente” activado, para no perder pedidos reales por error.</p>
    </Card>
  );
}
