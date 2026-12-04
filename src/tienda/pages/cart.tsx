import { useState } from "react";
import { Link } from "react-router";
import { formatARS, formatPrice } from "../../shared/format";
import { deliveryCost, formatArPhone, parseArPhone, prepareOrder, whatsappOrderText, whatsappUrl } from "../../shared/order-logic";
import { PhoneField } from "../../shared/phone-field";
import { ProductImage } from "../../shared/product-image";
import { repo } from "../../shared/repo";
import { useStoreStatus } from "../../shared/use-store-status";
import { track } from "../analytics";
import { lineKey, PAYMENT_LABEL, PAYMENT_METHODS, type Delivery, type PaymentMethod } from "../../shared/types";
import { useCart } from "../cart";
import { useCatalog } from "../catalog";
import { Stepper } from "../product-card";
import { suggestBombilla } from "../../shared/suggestions";
import { hasVariants, priceFrom } from "../../shared/variants";
import { discountAmount, discountLabel, discountPercentFor } from "../../shared/offers";
import { activeZones, resolveDelivery, zonesEnabled, type DeliveryChoice } from "../../shared/delivery";
import { DeliveryChooser, EMPTY_CHOICE } from "../delivery-chooser";

const input = "campo";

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
  const { settings, products, categories } = useCatalog();
  const status = useStoreStatus(settings);
  const { items, issues, ready, subtotal, hasPriceToConfirm, add, setQuantity, remove, clear } = useCart();
  const hasIssues = Object.keys(issues).length > 0;
  const [delivery, setDelivery] = useState<Delivery>("envio");
  const [choice, setChoice] = useState<DeliveryChoice>(EMPTY_CHOICE); // localidad y día de entrega (si la tienda reparte por zonas)
  const [payment, setPayment] = useState<PaymentMethod>("transferencia");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ number: number; url: string } | null>(null);
  const [customer] = useState(savedCustomer);
  // Si el cliente vuelve, ve su número guardado ya formateado ("11 2345-6789").
  const [phone, setPhone] = useState(() => formatArPhone(customer.phone, false) ?? customer.phone);
  const [phoneChecked, setPhoneChecked] = useState(false); // intentó enviar: mostrar el error aunque no haya salido del campo

  // ---------- Pedido enviado ----------
  if (sent) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-oro">Pedido #{sent.number}</p>
        <h1 className="mt-2 font-display text-4xl font-semibold">¡Ya casi está!</h1>
        <p className="mt-3 text-crema/80">
          Te abrimos WhatsApp con el pedido escrito. <strong>Tocá enviar</strong> para que nos llegue y te confirmamos
          por ahí.
        </p>
        <a href={sent.url} className="btn-oro mt-8">
          Abrir WhatsApp
        </a>
        <p className="mt-6">
          <Link to="/" className="inline-block py-2 text-sm text-oro underline underline-offset-4">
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
        <h1 className="font-display text-4xl font-semibold">Tu pedido está vacío</h1>
        <p className="mt-2 text-crema/75">Elegí lo que quieras del catálogo.</p>
        <Link to="/" className="btn-oro mt-8">
          Ver el catálogo
        </Link>
      </div>
    );
  }

  const bombilla = suggestBombilla(items, products, categories); // "¿Le sumás una bombilla?" si hay mate y ninguna bombilla
  const byZones = zonesEnabled(settings);
  const resolved = delivery === "envio" && byZones ? resolveDelivery(settings, choice, subtotal) : null;
  // Con zonas el envío sale de la localidad elegida; sin zonas, del envío fijo de Ajustes.
  const discountPercent = discountPercentFor(settings, payment);
  const discount = discountAmount(subtotal, discountPercent);
  const shipping = delivery === "retiro" ? 0 : byZones ? (resolved && !("error" in resolved) ? resolved.cost : 0) : deliveryCost(settings, delivery, subtotal);
  const shippingLabel = shipping > 0 ? formatARS(shipping) : byZones ? (resolved && !("error" in resolved) ? (resolved.toCoordinate ? "A coordinar" : "Gratis") : "Elegí tu localidad") : settings.deliveryCost > 0 ? "Gratis" : "A coordinar";
  const chosenZone = activeZones(settings).find((z) => z.id === choice.zoneId);
  const freeFrom = byZones ? (chosenZone?.freeFrom ?? 0) : settings.freeDeliveryFrom;
  const missingForFree = freeFrom > 0 ? freeFrom - subtotal : 0;

  async function send(form: FormData) {
    setError(null);
    setSending(true);
    try {
      const text = (key: string) => String(form.get(key) ?? "");
      if (text("website")) return; // campo trampa: solo lo completan los robots

      // El catálogo llega en vivo, así que `products` y `settings` ya son los de ahora. Igual, el stock se
      // vuelve a comprobar de verdad dentro de la transacción que crea el pedido (si falla, el mensaje sale acá).
      const fresh = settings;
      if (hasIssues) throw new Error("Revisá los productos marcados en tu pedido antes de enviarlo.");
      if (!parseArPhone(phone)) {
        setPhoneChecked(true);
        throw new Error("Revisá el número de celular.");
      }
      if (!fresh.whatsappNumber) throw new Error("La tienda todavía no configuró su número de WhatsApp.");

      const result = prepareOrder(
        {
          customerName: text("name"),
          phone,
          delivery,
          address: text("address"),
          notes: text("notes"),
          paymentMethod: payment,
          zoneId: byZones ? choice.zoneId : undefined,
          locality: byZones ? choice.locality : undefined,
          deliveryDate: byZones ? choice.deliveryDate : undefined,
          cart: items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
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
      track({ type: "order_sent", number: order.number, total: order.total });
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
      <h1 className="font-display text-4xl font-semibold text-oro">Mi pedido</h1>
      <div className="mt-3 h-px bg-oro/30" />

      <div className="mt-6 grid gap-8 md:grid-cols-[3fr_2fr]">
        {/* Productos y sugerencia */}
        <div className="grid h-fit min-w-0 gap-4">
        <ul className="h-fit min-w-0 divide-y divide-oro/15 border border-oro/20 bg-panel">
          {items.map((item) => (
            <li key={lineKey(item)} className="flex items-center gap-3 p-3">
              <Link to={`/p/${item.slug}`} className="w-16 shrink-0 overflow-hidden border border-oro/25">
                <ProductImage name={item.name} category={item.category} image={item.image} className="aspect-square w-full" />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words font-display text-lg font-semibold leading-tight">{item.name}</p>
                {item.variant && <p className="text-sm font-medium text-oro/90">{item.variant}</p>}
                <p className="text-sm text-crema/75">{formatPrice(item.price)}</p>
                {issues[lineKey(item)] && (
                  <p role="alert" className="mt-0.5 text-sm font-semibold text-calabaza-400">
                    {issues[lineKey(item)]}
                  </p>
                )}
                <button onClick={() => remove(lineKey(item))} className="-ml-1 py-2.5 pl-1 pr-3 text-xs uppercase tracking-[0.15em] text-crema/70 underline-offset-4 hover:text-oro hover:underline">
                  Quitar
                </button>
              </div>
              <Stepper
                quantity={item.quantity}
                name={item.name}
                onMinus={() => setQuantity(lineKey(item), item.quantity - 1)}
                onPlus={() => setQuantity(lineKey(item), item.quantity + 1)}
                minusDisabled={item.quantity <= 1}
              />
            </li>
          ))}
        </ul>

        {bombilla && (
          <aside aria-label="Sugerencia" className="flex items-center gap-3 border border-oro/40 bg-oro/5 p-3">
            <Link to={`/p/${bombilla.slug}`} className="w-14 shrink-0 overflow-hidden border border-oro/25">
              <ProductImage name={bombilla.name} category={bombilla.category} image={bombilla.image} className="aspect-square w-full" />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium uppercase tracking-[0.15em] text-oro">¿Le sumás una bombilla?</p>
              <p className="line-clamp-2 break-words font-display text-lg font-semibold leading-tight">{bombilla.name}</p>
              <p className="text-sm text-crema/75">{formatPrice(priceFrom(bombilla).price)}</p>
            </div>
            {hasVariants(bombilla) ? (
              <Link to={`/p/${bombilla.slug}`} className="btn-oro px-4">
                Elegir
              </Link>
            ) : (
              <button
                type="button"
                className="btn-oro px-4"
                aria-label={`Agregar ${bombilla.name} al pedido`}
                onClick={() =>
                  add({ productId: bombilla.id, slug: bombilla.slug, name: bombilla.name, price: bombilla.price, category: bombilla.category, image: bombilla.image, variantId: "", variant: "" })
                }
              >
                Agregar
              </button>
            )}
          </aside>
        )}
        </div>

        {/* Datos y envío */}
        <form onSubmit={(e) => { e.preventDefault(); void send(new FormData(e.currentTarget)); }} className="grid h-fit min-w-0 gap-5 border border-oro/20 bg-panel p-4 sm:p-5">
          {/* Campo trampa anti-robots: invisible para las personas */}
          <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

          <fieldset className="grid gap-3">
            <legend className="mb-2 font-display text-2xl font-semibold text-oro">Tus datos</legend>
            <input name="name" defaultValue={customer.name} placeholder="Nombre y apellido" autoComplete="name" required className={input} />
            <PhoneField value={phone} onChange={setPhone} showError={phoneChecked} />
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-2 font-display text-2xl font-semibold text-oro">¿Cómo lo recibís?</legend>
            {(["envio", "retiro"] as const).map((value) => (
              <label
                key={value}
                className={`flex min-h-11 cursor-pointer items-center gap-3 border p-3 ${delivery === value ? "border-oro bg-oro/10" : "border-oro/60"}`}
              >
                <input type="radio" name="delivery" checked={delivery === value} onChange={() => setDelivery(value)} className="h-4 w-4 accent-oro" />
                <span className="text-sm font-medium">{value === "envio" ? "Envío a domicilio" : "Retiro"}</span>
              </label>
            ))}
            {delivery === "envio" ? (
              <>
                {byZones && (
                  <div className="mt-1">
                    <DeliveryChooser settings={settings} subtotal={subtotal} choice={choice} onChange={setChoice} />
                  </div>
                )}
                <input
                  name="address"
                  defaultValue={customer.address}
                  placeholder={byZones ? "Calle y número (y piso, si hay)" : "Dirección y localidad"}
                  autoComplete="street-address"
                  required
                  className={`${input} mt-1`}
                />
              </>
            ) : (
              settings.pickupInfo && <p className="text-sm text-crema/75">{settings.pickupInfo}</p>
            )}
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-2 font-display text-2xl font-semibold text-oro">¿Cómo pagás?</legend>
            <div className="flex flex-wrap gap-2">
              {PAYMENT_METHODS.map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setPayment(m)}
                  className={`min-h-11 border px-4 py-2.5 text-sm ${payment === m ? "border-oro bg-oro font-semibold text-noche" : "border-oro/60 text-crema"}`}
                >
                  {PAYMENT_LABEL[m]}
                  {discountPercentFor(settings, m) > 0 && (
                    <span className={`ml-1.5 text-xs font-bold ${payment === m ? "text-noche" : "text-calabaza-400"}`}>-{discountPercentFor(settings, m)}%</span>
                  )}
                </button>
              ))}
            </div>
          </fieldset>

          <textarea name="notes" placeholder="¿Algo más? (opcional)" rows={2} className={input} />

          <dl className="grid gap-1 border-t border-oro/25 pt-4 text-sm text-crema/85">
            <div className="flex justify-between">
              <dt>{hasPriceToConfirm ? "Productos (parcial)" : "Productos"}</dt>
              <dd className="tabular-nums">{formatARS(subtotal)}</dd>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-calabaza-400">
                <dt>{discountLabel(payment, discountPercent)}</dt>
                <dd className="tabular-nums">-{formatARS(discount)}</dd>
              </div>
            )}
            {delivery === "envio" && (
              <div className="flex justify-between">
                <dt>Envío</dt>
                <dd className="tabular-nums">{shippingLabel}</dd>
              </div>
            )}
            <div className="flex items-baseline justify-between pt-2 font-display text-3xl font-semibold text-oro">
              <dt>{hasPriceToConfirm ? "Total parcial" : "Total"}</dt>
              <dd className="tabular-nums">{formatARS(subtotal - discount + shipping)}</dd>
            </div>
            {hasPriceToConfirm && (
              <p className="text-sm text-oro">Hay productos con precio a consultar: te confirmamos el total final por WhatsApp.</p>
            )}
            {delivery === "envio" && missingForFree > 0 && shipping > 0 && (
              <p className="text-sm text-oro">Te faltan {formatARS(missingForFree)} para el envío gratis.</p>
            )}
          </dl>

          {error && (
            <p role="alert" className="border border-red-400/60 bg-red-950/40 p-3 text-sm text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={sending || !status.open || hasIssues}
            className="btn-oro min-h-12 w-full"
          >
            {!status.open ? "La tienda está en pausa" : hasIssues ? "Revisá tu pedido" : sending ? "Enviando…" : "Enviar pedido por WhatsApp"}
          </button>
          <p className="-mt-2 text-center text-xs text-crema/70">Te confirmamos disponibilidad y pago por WhatsApp.</p>
        </form>
      </div>
    </div>
  );
}
