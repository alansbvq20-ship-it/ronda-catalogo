# Plan para dejar la tienda lista antes de cargar productos

Objetivo: que el día que lleguen los productos solo haya que **sacar fotos y cargarlos desde el celular**.

Cómo usarlo con Claude Code:

- Decile **"Hacé el paso 1 de PLAN-LANZAMIENTO.md"** (después el 2, el 3…).
- Al terminar cada paso, que marque el casillero `[x]` en este archivo, haga commit y push, y NO publique.
- Mirá el resultado en el navegador antes de pasar al siguiente paso.
- Cuando estén todos, el paso final publica.

Ya hecho: diseño oscuro en verdes, logo, panel completo (pedidos, ventas, tienda, pausas), catálogo en vivo,
reserva de stock, celular con +54 9, "Cómo llegar" y ruta del día, imagen para compartir.

---

## [x] Paso 1 · Cargar productos desde el celular, rápido

En el panel, que crear un producto desde el teléfono sea lo más rápido posible:
- Botón para **sacar la foto con la cámara** directamente (input con capture) o elegirla de la galería.
- **Hasta 5 fotos por producto**: reordenar con flechas, quitar, la primera es la principal. Cada foto comprimida con
  compressImage. Para no pasar el límite de 1 MB por documento de Firestore, guardá las fotos extra en otra colección
  (por ejemplo productImages/{id}) que la tienda lee solo al abrir la ficha. Reglas: lectura pública, escritura solo admin,
  con pruebas.
- Botón **"Duplicar producto"** (para cargar el mismo mate en otro color en segundos).
- Al guardar, opción **"Guardar y cargar otro"** que deja el rubro elegido.
- En la tienda: galería en la ficha que se desliza con el dedo, con puntitos; las tarjetas muestran solo la primera foto.

## [x] Paso 2 · Variantes

Un producto puede tener variantes (por ejemplo "Color: Negro / Marrón / Natural" o "Tamaño: 500 g / 1 kg"), cada una con
precio opcional (si no, usa el del producto), stock propio y foto opcional.
- Tienda: elegir la variante antes de agregar; el carrito, el pedido y el WhatsApp dicen la variante.
- Stock y reserva por variante (respetando cómo funciona hoy la reserva al enviar el pedido).
- Actualizá order-logic, reglas y pruebas. Mostrame el plan antes de tocar código.

## [ ] Paso 3 · Zonas de envío y días de reparto

Quiero organizar los envíos por ZONAS con su DÍA de reparto (por ejemplo: lunes y jueves Zona Sur, miércoles Capital Federal),
en vez de repartir todos los días a todos lados. Mostrame el plan antes de tocar código.

Panel (pestaña Tienda, sección "Zonas de reparto"):
- Lista de zonas. Cada una con: nombre (ej. "Zona Sur"), localidades que incluye (ej. Quilmes, Bernal, Ezpeleta,
  Quilmes Oeste, Berazategui, Wilde), días de reparto (uno o varios días de la semana), costo de envío (0 = gratis),
  "gratis desde" opcional, horario aproximado (ej. "de 14 a 20 h") y activa sí/no.
- Hora límite de pedidos para el reparto (ej. pedidos hasta las 20 h del día anterior).
- "Otra localidad": costo fijo o "a coordinar por WhatsApp", sin día fijo.
- Arrancar con: Zona Sur (Quilmes, Bernal, Quilmes Oeste, Ezpeleta, Berazategui, Wilde) lunes y jueves, gratis;
  Capital Federal miércoles, con costo a definir; Otra localidad a coordinar.

Tienda (en "Mi pedido", con Envío a domicilio):
- El cliente elige su LOCALIDAD (agrupadas por zona) y ve: costo de envío y "Te lo llevamos el jueves 11/12, de 14 a 20 h"
  (la próxima fecha de reparto de su zona, respetando la hora límite y los feriados/pausas de la tienda).
- Si hay varios días posibles, que pueda elegir entre las próximas 2 o 3 fechas.
- El envío y el total se actualizan al instante. El pedido guarda zona, localidad y fecha de entrega; el WhatsApp las muestra.

Panel, pestaña Pedidos, nueva vista "REPARTOS":
- Pedidos con envío agrupados por FECHA DE ENTREGA y ZONA (ej. "Hoy · Zona Sur · 6 pedidos", "Miércoles · Capital · 3 pedidos"),
  con total a cobrar de cada grupo.
- En cada grupo: botón "Ruta de este reparto" (Google Maps con todas las paradas del grupo, reordenables; hasta 10)
  y lista para tildar entregados a medida que se reparte.
- Poder mover un pedido a otra fecha de reparto (por ejemplo si el cliente no estaba), avisándole por WhatsApp.
- Los pedidos de retiro y los "a coordinar" van en su propio grupo.

Reglas y lógica:
- El deliveryCost del pedido tiene que coincidir con la zona (validarlo en firestore.rules) y la fecha tiene que ser un día
  de reparto válido de esa zona. Pruebas de lógica (cálculo de próximas fechas con hora límite, Argentina) y de reglas.

## [ ] Paso 4 · Ofertas y descuentos

- Producto con "Precio anterior" opcional: precio tachado y etiqueta "-X%"; filtro "Ofertas" en el catálogo.
- En Ajustes: % de descuento por pago en efectivo y por transferencia. El carrito lo muestra según la forma de pago,
  se guarda en el pedido y figura en el WhatsApp. Reglas: el total sigue cerrando (subtotal - descuento + envío). Pruebas.

## [ ] Paso 5 · Combos y sugerencias

- En la ficha de producto, "Completá tu ronda": hasta 4 productos de otros rubros (si es un mate: bombillas, yerbas, termos),
  priorizando destacados y con stock.
- En el carrito, si hay mate y no hay bombilla: "¿Le sumás una bombilla?" con botón para agregar.

## [ ] Paso 6 · Contenido que da confianza

- Sección "Cómo comprar" (3 pasos) y "Preguntas frecuentes" editables desde el panel (Ajustes), mostradas al final de la tienda.
- Guía corta "Cómo curar tu mate" con link desde las fichas de mates.
- Botón flotante de WhatsApp para consultas (con mensaje "Hola! Tengo una consulta"), que no tape la barra de "Ver pedido".
- Link a Instagram en el pie.

## [ ] Paso 7 · Modo "Próximamente"

En la pestaña Tienda del panel, un interruptor "Próximamente". Activado, la tienda muestra solo: logo grande,
"Muy pronto", una frase editable y un formulario para dejar nombre y WhatsApp para avisarles cuando abra
(guardado en una colección "interesados", solo legible por admin; en el panel, una lista con botón para escribirles).
Reglas y pruebas. Arrancá con el modo Próximamente ACTIVADO.

## [ ] Paso 8 · Medición para publicidad

En Ajustes, campos opcionales "ID de Meta Pixel" y "ID de Google Analytics". Si están cargados, la tienda los activa
y registra: vista de producto, agregar al pedido y pedido enviado (con el total). Si están vacíos, no se carga nada.

## [ ] Paso 9 · Limpieza antes de abrir

- En el panel (Tienda), botón "Borrar productos de ejemplo" (con confirmación) y "Borrar pedidos de prueba".
- Revisá textos: que no quede nada de "demo", "ejemplo" ni datos inventados en la tienda.

## [ ] Paso 10 · Revisión final y publicación

- npm run build, npm test y pruebas de reglas.
- Revisá en 375 px de ancho cada página de la tienda y del panel: sin scroll lateral, todo legible, botones cómodos.
- Commit, push y npm run deploy. Pasame los links.
