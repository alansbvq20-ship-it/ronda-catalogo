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

## [ ] Paso 1 · Cargar productos desde el celular, rápido

En el panel, que crear un producto desde el teléfono sea lo más rápido posible:
- Botón para **sacar la foto con la cámara** directamente (input con capture) o elegirla de la galería.
- **Hasta 5 fotos por producto**: reordenar con flechas, quitar, la primera es la principal. Cada foto comprimida con
  compressImage. Para no pasar el límite de 1 MB por documento de Firestore, guardá las fotos extra en otra colección
  (por ejemplo productImages/{id}) que la tienda lee solo al abrir la ficha. Reglas: lectura pública, escritura solo admin,
  con pruebas.
- Botón **"Duplicar producto"** (para cargar el mismo mate en otro color en segundos).
- Al guardar, opción **"Guardar y cargar otro"** que deja el rubro elegido.
- En la tienda: galería en la ficha que se desliza con el dedo, con puntitos; las tarjetas muestran solo la primera foto.

## [ ] Paso 2 · Variantes

Un producto puede tener variantes (por ejemplo "Color: Negro / Marrón / Natural" o "Tamaño: 500 g / 1 kg"), cada una con
precio opcional (si no, usa el del producto), stock propio y foto opcional.
- Tienda: elegir la variante antes de agregar; el carrito, el pedido y el WhatsApp dicen la variante.
- Stock y reserva por variante (respetando cómo funciona hoy la reserva al enviar el pedido).
- Actualizá order-logic, reglas y pruebas. Mostrame el plan antes de tocar código.

## [ ] Paso 3 · Zonas de envío

Reemplazá el costo de envío único por zonas:
- En el panel: lista de zonas (nombre, costo, "gratis desde" opcional, activa), más "Otra localidad" con costo fijo o "a coordinar".
  Arrancar con Quilmes, Bernal, Quilmes Oeste y Ezpeleta en $0, y "Otra localidad" a coordinar.
- Tienda: con Envío a domicilio, selector de LOCALIDAD; el envío y el total se actualizan al instante.
- El pedido guarda la zona y el WhatsApp la muestra; "Cómo llegar" y la ruta del día usan la localidad.
- Reglas: el deliveryCost del pedido tiene que coincidir con la zona. Pruebas.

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
