import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { formatARS, formatPrice } from "../../shared/format";
import { deliveryCost, prepareParticularOrder } from "../../shared/order-logic";
import { repo } from "../../shared/repo";
import { useAsync } from "../../shared/use-async";
import { PAYMENT_LABEL, PAYMENT_METHODS, type Delivery, type PaymentMethod } from "../../shared/types";
import { useAdminData } from "../orders-context";
import { Card, PageTitle } from "../ui";

type Line = { productId: string; quantity: number; unitPrice: string };

/** Formulario para cargar a mano un pedido particular (Instagram, en persona…). */
export function NewOrderPage() {
  const navigate = useNavigate();
  const { settings } = useAdminData();
  const products = useAsync(() => repo.listProducts({ all: true }));

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [delivery, setDelivery] = useState<Delivery>("retiro");
  const [address, setAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("efectivo");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [shippingOverride, setShippingOverride] = useState<string | null>(null); // null = automático (Ajustes)
  const [confirmed, setConfirmed] = useState(true);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const all = products.data ?? [];
  const byId = (id: string) => all.find((p) => p.id === id);
  const subtotal = lines.reduce((n, l) => n + (Number(l.unitPrice) || 0) * l.quantity, 0);
  const autoShipping = settings ? deliveryCost(settings, delivery, subtotal) : 0;
  const shipping = delivery === "retiro" ? 0 : shippingOverride === null ? autoShipping : Number(shippingOverride) || 0;

  const addProduct = (id: string) => {
    const product = byId(id);
    if (!product || lines.some((l) => l.productId === id)) return;
    setLines((all) => [...all, { productId: id, quantity: 1, unitPrice: product.price === null ? "" : String(product.price) }]);
  };
  const patchLine = (id: string, patch: Partial<Line>) =>
    setLines((all) => all.map((l) => (l.productId === id ? { ...l, ...patch } : l)));

  async function submit() {
    if (!settings) return;
    setError(null);
    const result = prepareParticularOrder(
      {
        customerName,
        phone,
        delivery,
        address,
        notes,
        paymentMethod,
        cart: lines.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
          unitPrice: l.unitPrice.trim() === "" ? null : Number(l.unitPrice), // vacío = a consultar
        })),
        deliveryCost: delivery === "envio" && shippingOverride !== null ? Number(shippingOverride) : undefined,
      },
      all,
      settings,
    );
    if ("error" in result) {
      setError(result.error);
      return;
    }

    setSaving(true);
    let created: { id: string; number: number } | null = null;
    try {
      created = await repo.insertOrder(result.draft);
      // Confirmar descuenta el stock (misma lógica que los pedidos de catálogo).
      if (confirmed) await repo.setOrderStatus(created.id, "confirmado");
      if (paid) await repo.updateOrder(created.id, { paid: true });
      navigate(`/admin/pedidos?o=particular${confirmed ? "&f=confirmados" : ""}`);
    } catch (e) {
      const message = e instanceof Error ? e.message : "No se pudo guardar.";
      if (created) {
        // El pedido ya existe; solo falló un paso posterior.
        alert(`El pedido #${created.number} se guardó, pero faltó un paso: ${message}\nRevisalo en la lista.`);
        navigate("/admin/pedidos?o=particular");
      } else {
        setError(message);
      }
    } finally {
      setSaving(false);
    }
  }

  const label = "grid gap-1.5";
  const labelText = "etiqueta text-crema/80";
  const choice = (active: boolean) =>
    `flex min-h-11 cursor-pointer items-center gap-2.5 border px-3 text-sm ${active ? "border-oro bg-oro/10" : "border-oro/40"}`;

  return (
    <>
      <Link to="/admin/pedidos?o=particular" className="text-sm text-oro">
        ← Pedidos
      </Link>
      <div className="mt-2">
        <PageTitle>Nuevo pedido particular</PageTitle>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="grid gap-4"
      >
        <Card className="grid gap-4">
          <h2 className="font-display text-2xl font-semibold text-oro">Cliente</h2>
          <label className={label}>
            <span className={labelText}>Cliente</span>
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoComplete="off" className="campo" />
          </label>
          <label className={label}>
            <span className={labelText}>Celular</span>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              type="tel"
              inputMode="tel"
              placeholder="11 5555-1234"
              autoComplete="off"
              className="campo"
            />
          </label>
          <fieldset className="grid gap-2">
            <legend className={`${labelText} mb-1.5`}>Entrega</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["retiro", "envio"] as const).map((value) => (
                <label key={value} className={choice(delivery === value)}>
                  <input
                    type="radio"
                    name="delivery"
                    checked={delivery === value}
                    onChange={() => setDelivery(value)}
                    className="h-4 w-4 accent-oro"
                  />
                  {value === "retiro" ? "Retiro" : "Envío"}
                </label>
              ))}
            </div>
          </fieldset>
          {delivery === "envio" && (
            <label className={label}>
              <span className={labelText}>Dirección</span>
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle y número, localidad" className="campo" />
            </label>
          )}
          <label className={label}>
            <span className={labelText}>Forma de pago</span>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)} className="campo">
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            <span className={labelText}>Notas (opcional)</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="campo" />
          </label>
        </Card>

        <Card className="grid gap-4">
          <h2 className="font-display text-2xl font-semibold text-oro">Productos</h2>
          <label className={label}>
            <span className={labelText}>Agregar producto</span>
            <select
              value=""
              onChange={(e) => addProduct(e.target.value)}
              disabled={products.loading}
              className="campo"
            >
              <option value="">{products.loading ? "Cargando…" : "Elegí un producto…"}</option>
              {all
                .filter((p) => !lines.some((l) => l.productId === p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {formatPrice(p.price)}
                    {p.stock !== null ? ` · stock ${p.stock}` : ""}
                    {p.active ? "" : " · oculto"}
                  </option>
                ))}
            </select>
          </label>

          {lines.length === 0 ? (
            <p className="text-sm text-crema/70">Todavía no agregaste productos.</p>
          ) : (
            <ul className="grid gap-3">
              {lines.map((l) => {
                const product = byId(l.productId);
                return (
                  <li key={l.productId} className="grid gap-2 border border-oro/25 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 font-semibold leading-tight">{product?.name ?? "Producto"}</p>
                      <button
                        type="button"
                        onClick={() => setLines((all) => all.filter((x) => x.productId !== l.productId))}
                        aria-label={`Quitar ${product?.name ?? "producto"}`}
                        className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center text-2xl leading-none text-crema/80"
                      >
                        ×
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="inline-flex items-center border border-oro">
                        <button
                          type="button"
                          className="grid h-11 w-11 place-items-center text-xl text-oro disabled:opacity-35"
                          disabled={l.quantity <= 1}
                          onClick={() => patchLine(l.productId, { quantity: l.quantity - 1 })}
                          aria-label="Restar uno"
                        >
                          −
                        </button>
                        <span className="w-8 text-center tabular-nums">{l.quantity}</span>
                        <button
                          type="button"
                          className="grid h-11 w-11 place-items-center text-xl text-oro disabled:opacity-35"
                          disabled={product?.stock != null && l.quantity >= product.stock}
                          onClick={() => patchLine(l.productId, { quantity: l.quantity + 1 })}
                          aria-label="Sumar uno"
                        >
                          +
                        </button>
                      </div>
                      <label className="flex flex-1 items-center gap-2 text-sm">
                        <span className="text-crema/70">Precio</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          placeholder="a consultar"
                          value={l.unitPrice}
                          onChange={(e) => patchLine(l.productId, { unitPrice: e.target.value })}
                          className="campo min-w-0 text-right tabular-nums"
                        />
                      </label>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="grid gap-3">
          <h2 className="font-display text-2xl font-semibold text-oro">Total</h2>
          <dl className="grid gap-1 text-sm">
            <div className="flex justify-between">
              <dt>Productos</dt>
              <dd className="tabular-nums">{formatARS(subtotal)}</dd>
            </div>
            {delivery === "envio" && (
              <div className="flex items-center justify-between gap-3">
                <dt>
                  Envío
                  {shippingOverride === null && <span className="block text-xs text-crema/70">según Ajustes; podés cambiarlo</span>}
                </dt>
                <dd>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={shippingOverride ?? String(autoShipping)}
                    onChange={(e) => setShippingOverride(e.target.value)}
                    aria-label="Costo de envío"
                    className="campo w-32 text-right tabular-nums"
                  />
                </dd>
              </div>
            )}
            <div className="flex items-baseline justify-between border-t border-oro/25 pt-2 font-display text-3xl font-semibold text-oro">
              <dt>{lines.some((l) => l.unitPrice.trim() === "") ? "Total parcial" : "Total"}</dt>
              <dd className="tabular-nums">{formatARS(subtotal + shipping)}</dd>
            </div>
          </dl>

          <label className="flex min-h-11 items-center gap-2.5 text-sm">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="h-5 w-5 accent-oro" />
            <span>
              Ya está confirmado
              <span className="block text-xs text-crema/70">Si lo destildás, queda "Por confirmar". El stock se reserva igual al guardar.</span>
            </span>
          </label>
          <label className="flex min-h-11 items-center gap-2.5 text-sm">
            <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="h-5 w-5 accent-oro" />
            Ya está cobrado
          </label>
        </Card>

        {error && (
          <p role="alert" className="border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button disabled={saving || !settings || products.loading} className="btn-oro bg-oro px-6 text-noche">
            {saving ? "Guardando…" : "Guardar pedido"}
          </button>
          <Link to="/admin/pedidos?o=particular" className="btn-oro">
            Cancelar
          </Link>
        </div>
      </form>
    </>
  );
}
