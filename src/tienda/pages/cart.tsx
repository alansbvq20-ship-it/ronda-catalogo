import { useState } from "react";
import { Link } from "react-router";
import { formatARS } from "../../shared/format";
import { deliveryCost, prepareOrder, whatsappOrderText, whatsappUrl } from "../../shared/order-logic";
import { ProductImage } from "../../shared/product-image";
import { repo } from "../../shared/repo";
import { PAYMENT_LABEL, PAYMENT_METHODS, type Delivery, type PaymentMethod } from "../../shared/types";
import { useCart } from "../cart";
import { useCatalog } from "../catalog";

const input =
  "w-full rounded-xl bg-white px-4 py-3 ring-1 ring-black/15 outline-none focus:ring-2 focus:ring-yerba-500";

// Recordamos nombre y teléfono para la próxima compra (solo en este celular).
const CUSTOMER_KEY = "ronda-cliente";
function savedCustomer(): { name: string; phone: string; address: string } {
  try {
    return { name: "", phone: "", address: "", ...JSON.parse(localStorage.getItem(CUSTOMER_KEY) ?? "{}") };
  } catch {
    return { name: "", phone: "", address: "" };
  }
}

export function CartPage() {
  const { settings } = useCatalog();
  const { items, ready, subtotal, setQuantity, remove, clear } = useCart();
  const [delivery, setDelivery] = useState<Delivery>("envio");
  const [payment, setPayment] = useState<PaymentMethod>("transferencia");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ number: number; url: string } | null>(null);
  const [customer] = useState(savedCustomer);

  // ---------- Pedido enviado ----------
  if (sent) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-sm font-medium uppercase tracking-widest text-calabaza-600">Pedido #{sent.number}</p>
        <h1 className="mt-2 font-display text-3xl">¡Ya casi está!</h1>
        <p className="mt-3 text-black/70">
          Te abrimos WhatsApp con el pedido escrito. <strong>Tocá enviar</strong> para que nos llegue y te confirmamos
          por ahí.
        </p>
        <a
          href={sent.url}
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-green-600 px-6 py-3 font-medium text-white hover:bg-green-700"
        >
          Abrir WhatsApp
        </a>
        <p className="mt-6">
          <Link to="/" className="text-sm text-yerba-700 underline">
            Volver al catálogo
          </Link>
        </p>
      </div>
    );
  }

  if (!ready) return null;

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-3xl">Tu pedido está vacío</h1>
        <p className="mt-2 text-black/60">Elegí lo que quieras del catálogo.</p>
        <Link to="/" className="mt-6 inline-block rounded-full bg-yerba-700 px-6 py-3 font-medium text-white">
          Ver el catálogo
        </Link>
      </div>
    );
  }

  const shipping = deliveryCost(settings, delivery, subtotal);
  const missingForFree = settings.freeDeliveryFrom > 0 ? settings.freeDeliveryFrom - subtotal : 0;

  async function send(form: FormData) {
    setError(null);
    setSending(true);
    try {
      const text = (key: string) => String(form.get(key) ?? "");
      if (text("website")) return; // campo trampa: solo lo completan los robots

      // Leemos precios, stock y estado de la tienda ACTUALES (no los de cuando cargó la página)
      const [fresh, products] = await Promise.all([
        repo.getSettings(),
        repo.getProductsByIds(items.map((i) => i.productId)),
      ]);
      if (!fresh.whatsappNumber) throw new Error("La tienda todavía no configuró su número de WhatsApp.");

      const result = prepareOrder(
        {
          customerName: text("name"),
          phone: text("phone"),
          delivery,
          address: text("address"),
          notes: text("notes"),
          paymentMethod: payment,
          cart: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        },
        products,
        fresh,
      );
      if ("error" in result) throw new Error(result.error);

      const order = await repo.insertOrder(result.draft);
      const url = whatsappUrl(fresh.whatsappNumber, whatsappOrderText(order, fresh));

      localStorage.setItem(
        CUSTOMER_KEY,
        JSON.stringify({ name: order.customerName, phone: order.phone, address: order.address || customer.address }),
      );
      clear();
      setSent({ number: order.number, url });
      window.location.href = url; // abre WhatsApp (en el celular, la app)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos enviar el pedido.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:py-6">
      <h1 className="font-display text-2xl sm:text-3xl">Mi pedido</h1>

      <div className="mt-6 grid gap-8 md:grid-cols-[3fr_2fr]">
        {/* Productos */}
        <ul className="h-fit min-w-0 divide-y divide-black/10 rounded-2xl bg-white ring-1 ring-black/5">
          {items.map((item) => (
            <li key={item.productId} className="flex items-center gap-3 p-3">
              <Link to={`/p/${item.slug}`} className="w-16 shrink-0 overflow-hidden rounded-xl">
                <ProductImage name={item.name} category={item.category} image={item.image} className="aspect-square w-full" />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words font-medium leading-snug">{item.name}</p>
                <p className="text-sm text-black/60">{formatARS(item.price)}</p>
                <button onClick={() => remove(item.productId)} className="-ml-1 py-2.5 pl-1 pr-3 text-xs text-calabaza-600 hover:underline">
                  Quitar
                </button>
              </div>
              <div className="flex shrink-0 items-center rounded-full ring-1 ring-black/15">
                <button
                  className="h-11 w-10 disabled:opacity-30"
                  onClick={() => setQuantity(item.productId, item.quantity - 1)}
                  disabled={item.quantity <= 1}
                  aria-label={`Restar uno de ${item.name}`}
                >
                  −
                </button>
                <span className="w-4 text-center text-sm tabular-nums">{item.quantity}</span>
                <button
                  className="h-11 w-10"
                  onClick={() => setQuantity(item.productId, item.quantity + 1)}
                  aria-label={`Sumar uno de ${item.name}`}
                >
                  +
                </button>
              </div>
            </li>
          ))}
        </ul>

        {/* Datos y envío */}
        <form onSubmit={(e) => { e.preventDefault(); void send(new FormData(e.currentTarget)); }} className="grid h-fit min-w-0 gap-5 rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-black/5">
          {/* Campo trampa anti-robots: invisible para las personas */}
          <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

          <fieldset className="grid gap-3">
            <legend className="mb-2 font-semibold">Tus datos</legend>
            <input name="name" defaultValue={customer.name} placeholder="Nombre y apellido" autoComplete="name" required className={input} />
            <input name="phone" defaultValue={customer.phone} type="tel" placeholder="Teléfono / WhatsApp" autoComplete="tel" required className={input} />
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-2 font-semibold">¿Cómo lo recibís?</legend>
            {(["envio", "retiro"] as const).map((value) => (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 ${delivery === value ? "ring-2 ring-yerba-500" : "ring-black/15"}`}
              >
                <input type="radio" name="delivery" checked={delivery === value} onChange={() => setDelivery(value)} className="accent-yerba-700" />
                <span className="text-sm font-medium">{value === "envio" ? "Envío a domicilio" : "Retiro"}</span>
              </label>
            ))}
            {delivery === "envio" ? (
              <input name="address" defaultValue={customer.address} placeholder="Dirección y localidad" autoComplete="street-address" required className={`${input} mt-1`} />
            ) : (
              settings.pickupInfo && <p className="text-sm text-black/60">{settings.pickupInfo}</p>
            )}
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-2 font-semibold">¿Cómo pagás?</legend>
            <div className="flex flex-wrap gap-2">
              {PAYMENT_METHODS.map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setPayment(m)}
                  className={`min-h-11 rounded-full px-4 py-2.5 text-sm ring-1 ${payment === m ? "bg-yerba-700 text-white ring-yerba-700" : "ring-black/15"}`}
                >
                  {PAYMENT_LABEL[m]}
                </button>
              ))}
            </div>
          </fieldset>

          <textarea name="notes" placeholder="¿Algo más? (opcional)" rows={2} className={input} />

          <dl className="grid gap-1 border-t border-black/10 pt-4 text-sm">
            <div className="flex justify-between">
              <dt>Productos</dt>
              <dd className="tabular-nums">{formatARS(subtotal)}</dd>
            </div>
            {delivery === "envio" && (
              <div className="flex justify-between">
                <dt>Envío</dt>
                <dd className="tabular-nums">{shipping > 0 ? formatARS(shipping) : settings.deliveryCost > 0 ? "Gratis" : "A coordinar"}</dd>
              </div>
            )}
            <div className="flex justify-between pt-1 text-lg font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatARS(subtotal + shipping)}</dd>
            </div>
            {delivery === "envio" && missingForFree > 0 && shipping > 0 && (
              <p className="text-xs text-black/50">Te faltan {formatARS(missingForFree)} para el envío gratis.</p>
            )}
          </dl>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={sending || !settings.storeOpen}
            className="min-h-12 rounded-full bg-green-600 px-6 py-3.5 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
          >
            {!settings.storeOpen ? "La tienda está en pausa" : sending ? "Enviando…" : "Enviar pedido por WhatsApp"}
          </button>
          <p className="-mt-2 text-center text-xs text-black/50">Te confirmamos disponibilidad y pago por WhatsApp.</p>
        </form>
      </div>
    </div>
  );
}
