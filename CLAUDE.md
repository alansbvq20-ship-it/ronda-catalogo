# Ronda · Catálogo con pedidos por WhatsApp

Guía para Claude Code. Respondé y comentá el código en **español (Argentina)**: el dueño del proyecto lo está aprendiendo.

## Qué es

- **Tienda** (`index.html` → `src/tienda/`): catálogo para clientes que llegan desde Instagram. El cliente arma el pedido, el pedido se guarda en Firestore con número (#1001…) y se abre WhatsApp con el mensaje.
- **Panel** (`admin.html` → `src/admin/`): PWA instalable en `/admin`. Pedidos en vivo, ventas, productos, ajustes y tienda abierta/pausada.
- **Sin servidor:** web estática en Firebase Hosting (plan **Spark**, gratis). El navegador habla directo con Firestore y Auth. **No** usar Cloud Functions, Cloud Storage ni nada que pida el plan Blaze.

## Stack

React 19 + Vite 8 + TypeScript + Tailwind CSS 4 + React Router 8 + Firebase 13 (Firestore, Auth).

## Reglas del proyecto

1. **Todo acceso a datos pasa por `src/shared/repo/`.** La interfaz está en `types.ts` y hay dos implementaciones que deben quedar SIEMPRE en sincronía:
   - `firebase.ts`: producción (Firestore)
   - `demo.ts`: modo demo en localStorage (se usa cuando no hay `.env.local`)
   Si agregás un método o un campo, implementalo en las dos.
2. **Seguridad = `firestore.rules`.** Si cambiás la forma de un documento (sobre todo `orders`), actualizá las reglas y `tests/firestore.rules.test.ts`. Un pedido creado por un visitante tiene que pasar `isValidNewOrder` (campos exactos, `status: "nuevo"`, `paid: false`, número correlativo, tienda abierta). Los pedidos tienen un campo `source`: `"catalogo"` (lo crea el cliente; los viejos sin campo se leen así) o `"particular"` (lo carga el admin a mano desde el panel). **Solo el admin puede crear `particular`**: las reglas lo exigen y `tests/firestore.rules.test.ts` lo prueba. Si cambiás las reglas, desplegá junto con la tienda (`npm run deploy` hace las dos cosas).
3. **La lógica de negocio va en funciones puras** (`src/shared/order-logic.ts`, `src/shared/report.ts`) con pruebas en `src/shared/logic.test.ts`.
   - **Tienda abierta o pausada** = `storeStatus()` de `src/shared/store-hours.ts` (pausa manual con "se reabre el" + hasta 5 pausas programadas, fechas en hora de Argentina). `firestore.rules` (`storeIsOpen`) hace la MISMA cuenta con `request.time` para bloquear pedidos de verdad: si cambiás una, cambiá la otra y corré `npm test` y `npm run test:rules`. En `settings/store` las fechas se guardan como Timestamp (el repo convierte desde/hacia texto ISO).
   - **Stock = reserva al enviar el pedido.** `repo.insertOrder` baja el stock en la MISMA transacción que crea el pedido y sube el contador (falla con mensaje claro si no alcanza). Todo pedido no cancelado retiene stock (`takesStock`); cancelar lo devuelve; editar cantidades ajusta la diferencia (`stockDeltas`, `repriceOrder` con `quantities`). `firestore.rules` (`isStockReservation`) deja a un visitante bajar SOLO `stock`, en la cantidad exacta del pedido que se crea en esa transacción (máx. 20 líneas, 1 a 20 unidades): si tocás esto, corré `npm run test:rules`. Las reglas tienen un tope de expresiones por pedido: no sumar validaciones por línea. La tienda escucha el catálogo en vivo (`repo.watchProducts/watchCategories/watchSettings`, `src/tienda/catalog.tsx`).
   - **Ventas** (`src/shared/report.ts`, `salesReport`): *Cobrado* = pedidos cobrados y no cancelados, por el día en que se marcó cobrado (`paidAt`, hora de Argentina); *Por cobrar* = confirmados/preparados/entregados sin cobrar, por la fecha del pedido; "pendiente" ignora el período; la tabla por producto sale de las líneas de los pedidos cobrados (importe sin envío). `repo.listOrdersForReport(from)` trae lo necesario (pedidos y cobros desde esa fecha + todos los sin cobrar). Si cambiás una definición, cambiá también el texto de la pantalla y `report.test.ts`.
4. **Las fotos se guardan como data URL dentro de Firestore** (límite 1 MB por documento). Comprimir siempre con `compressImage()` de `src/admin/image.ts`. Un producto tiene hasta 5 fotos: la principal va en `Product.image` y las otras 4 juntas en `productImages/{id}` (`repo.getProductImages/saveProductImages`; la tienda las lee solo al abrir la ficha). Cada foto pesa menos de 150 KB para que las 4 extra entren en 1 MB.
   - **Variantes** (`src/shared/variants.ts`): `Product.variants` (hasta 6; nombre, precio opcional, stock propio, foto = posición entre las fotos del producto). Los pedidos guardan `variantId` y `variant` en cada línea. El stock se ajusta SIEMPRE con `adjustStock` (los dos repos). En `firestore.rules`, un visitante puede bajar el stock de las variantes de un producto (campo `variants`) solo si la suma de lo que baja es lo que lleva el pedido: si tocás esto, corré `npm run test:rules`.
   - **Ofertas y descuentos** (`src/shared/offers.ts`): `Product.oldPrice` (precio anterior; si es mayor que el precio hay oferta: tachado, "-X%" y filtro Ofertas). `Settings.cashDiscount/transferDiscount` (% enteros, máx. 50) se descuentan de los productos (no del envío, con `Math.floor`) según la forma de pago; el pedido guarda `discount` y `discountPercent`. `firestore.rules` (`validDiscount`) exige que el total cierre: `subtotal - discount + deliveryCost`. `repriceOrder` recalcula el descuento con el mismo %. El importe por producto de Ventas es antes de descuentos.
   - **Sugerencias** (`src/shared/suggestions.ts`): "Completá tu ronda" en la ficha (hasta 4 productos de otros rubros, destacados y con stock) y "¿Le sumás una bombilla?" en el carrito. El rubro se reconoce por el link o el nombre (mates, bombillas, yerbas, termos).
   - **Zonas de reparto** (`src/shared/delivery.ts`): `Settings.deliveryZones` (hasta 6; días ISO 1=lunes…7=domingo), `orderCutoffHour` (hora límite del día anterior) y "Otra localidad". El pedido guarda `zoneId`, `zoneName`, `locality`, `deliveryDate` ("YYYY-MM-DD", en Firestore es Timestamp al mediodía de Argentina) y `deliveryHours`. `firestore.rules` (`validDelivery`) repite la cuenta: costo de la zona, día de reparto válido y hora límite (no mira las pausas de la tienda). Sin zonas guardadas, el envío es el fijo de Ajustes y las reglas no piden zona: la tienda arranca así hasta que el dueño guarde las zonas en Tienda > Zonas de reparto. El panel tiene la vista Pedidos > REPARTOS (`groupDeliveries`).
   - **Próximamente** (`Settings.comingSoon/comingSoonText`, arranca `true`): la tienda (`App` en `src/tienda/main.tsx`) muestra solo `ComingSoonPage` con un formulario que guarda en la colección `interesados` (`repo.addInterested/watchInterested/deleteInterested`; reglas: cualquiera crea con nombre + celular de solo dígitos, solo el admin lee/borra). El panel lo prende y apaga en Tienda y lista los anotados en `/admin/interesados`. Las reglas de pedidos NO miran este modo (lo oculta la tienda). Con el modo activado no se ve el catálogo: apagalo para abrir.
   - **Cómo comprar y preguntas frecuentes** (`Settings.howToBuy/faqs`, editables en Ajustes): se muestran en el pie y al final de la tienda. La guía "Cómo curar tu mate" es una página fija (`/guia/curar-mate`). El botón flotante de WhatsApp está en `tienda/layout.tsx`.
   - **Medición** (`Settings.metaPixelId/googleAnalyticsId`, Ajustes > Medición): `src/shared/analytics.ts` (puro: validación de IDs y nombres de eventos, con pruebas) y `src/tienda/analytics.ts` (carga los scripts SOLO si hay IDs válidos; `track()` guarda en cola lo que llega antes de activar). Eventos: ver producto, agregar al pedido, pedido enviado (Purchase con total) y lead en Próximamente. Si cambiás eventos, actualizá las pruebas.
   - **Antes de abrir** (`src/shared/launch-check.ts`, tarjeta en Tienda): lista de pendientes (WhatsApp de relleno, textos de ejemplo, Instagram, zonas, productos de ejemplo, pedidos) y botones `repo.deleteSampleProducts` (por el link de `seedProducts`) y `repo.deleteAllOrders` (borra todo y vuelve a #1001; la pantalla devuelve antes el stock y solo lo permite con Próximamente activado).
5. **Tipos compartidos** en `src/shared/types.ts`. Los campos nuevos de `Settings` llevan valor por defecto en `src/shared/seed.ts` (`seedSettings`).
6. **Estilo:** la **tienda y el panel** comparten el mismo estilo oscuro y elegante en verdes de la marca: `src/shared/oscuro.css` (fuentes y componentes `btn-oro`, `campo`, `etiqueta`), que importan `tienda/main.tsx` y `admin/main.tsx`. **Todos los colores se definen en un solo lugar: `@theme` de `src/shared/styles.css`** (`noche` fondo #16231A, `panel` superficies #22341F, `crema` texto #F7F2E8, `oro` acento #C9A66B y `calabaza-400` acento secundario para etiquetas como "Sin stock"). Fuentes: Cormorant Garamond (`font-display`) para títulos y Jost (`font-sans`) para el texto; esquinas rectas, bordes dorados finos y etiquetas en mayúsculas chicas con letter-spacing. Diseño mobile-first (360 a 430 px), sin scroll horizontal. Contraste: texto secundario en crema al 60 % o más.
7. **React:** un `useEffect` nunca devuelve un valor que no sea una función de limpieza. Escribirlo con llaves: `useEffect(() => { ... }, [])`. Para formularios, usar `onSubmit` con `e.preventDefault()`, no `action={fn}`, porque `action` resetea los campos si hay error.
8. **Precio a consultar:** `Product.price` y `OrderItem.unitPrice` pueden ser `null`. Esa línea no suma (`lineTotal`/`sumLines` en `order-logic.ts`), el total del pedido es *parcial* (`hasPriceToConfirm`) y se completa con EDITAR PRECIOS (`repriceOrder`). `Product.subtitle` es opcional ("" = sin subtítulo).
9. Precios en **pesos enteros** (sin centavos). Fechas en hora de Argentina (`America/Argentina/Buenos_Aires`).

## Comandos

```bash
npm run dev          # tienda en http://localhost:5173 y panel en /admin (demo: contraseña "demo")
npm test             # pruebas de lógica
npm run test:rules   # pruebas de reglas (emulador de Firebase, necesita Java)
npm run build        # verificar que compila (tsc + vite)
npm run lint
npm run deploy       # publica hosting + reglas en Firebase
```

Antes de dar una tarea por terminada: `npm run build` y `npm test` sin errores. Si tocaste reglas, también `npm run test:rules`.

## Al empezar a trabajar

- Al empezar a trabajar: levantar `npm run dev` en segundo plano y avisarle al dueño la dirección (tienda en `http://localhost:5173`, panel en `/admin`). Si ya hay un servidor corriendo (Vite avisa "Found another Vite dev process"), no levantar otro: usar el que está y avisar la misma dirección.

## Git

- Después de cada cambio que pida el dueño: `npm run build` y `npm test` sin errores, **commit con un mensaje claro en español** y `git push`. Salvo que el dueño diga lo contrario.
- Nunca subir `.env.local` (lo cubre `*.local` del `.gitignore`). Antes del primer push de un cambio nuevo, confirmar con `git ls-files | grep env`.
- Si el push es rechazado porque el remoto tiene cambios, traerlos con `git pull --no-rebase` y combinarlos sin perder nada local; no usar `--force`.
