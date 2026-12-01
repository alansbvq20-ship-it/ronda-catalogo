# Prompts para Claude Code

Cómo usarlos:

1. Abrí una terminal en la carpeta del proyecto y escribí `claude`. También podés usar la extensión de Claude Code en VS Code.
2. Copiá un prompt, completá lo que está entre `[corchetes]` y pegalo.
3. Claude Code lee `CLAUDE.md` solo: ya conoce el proyecto y sus reglas.

Tips:

- **Un cambio por vez.** Probalo con `npm run dev` y hacé un commit antes de pedir el siguiente.
- **Si algo no se ve o falla,** pegá el error de la terminal o de la consola del navegador (F12 → Consola).
- **Para cambios grandes,** pedí primero el plan: *"Antes de tocar código, mostrame el plan"*.

---

## Diseño

### Rediseño de la tienda (el que se usó en este proyecto)

```
Quiero que la tienda (src/tienda) se vea más de marca y menos de plantilla, mobile-first.
- Barra de anuncio arriba (texto editable desde el panel).
- Portada grande: foto de fondo editable desde el panel con degradé oscuro y título + bajada + botón "Ver productos";
  si no hay foto, una ilustración en SVG con los colores de la marca.
- Franja de beneficios: envíos, formas de pago, atención por WhatsApp.
- Categorías como círculos con imagen, scrolleables en el celular.
- Carrusel "Lo más elegido" con los productos destacados.
- Tarjetas de producto: foto 4:5 con bordes muy redondeados, etiquetas (Destacado, Últimas unidades, Sin stock)
  y un botón "+" flotante para agregar rápido que muestre la cantidad en el pedido.
- Al agregar: cartelito "Agregaste X · Ver pedido" y animación en el botón del pedido.
- Buscador y categorías fijos al scrollear el catálogo.
- Footer con "Cómo comprar" y contacto (WhatsApp e Instagram).
En el panel, agregá en Ajustes una sección "Portada" para editar foto, título, bajada, anuncio, logo e Instagram.
Respetá CLAUDE.md (repo demo + firebase, defaults en seedSettings, compressImage para las fotos).
```

### Cambiar colores y tipografía

```
Cambiá la paleta de la tienda a estos colores: principal [#xxxxxx], acento [#xxxxxx], fondo [#xxxxxx].
Usá [nombre de fuente de Google Fonts] para los títulos (instalala con @fontsource).
Revisá que el texto tenga buen contraste sobre los fondos nuevos.
```

---

## Funcionalidades

### Varias fotos por producto

```
Quiero subir hasta 4 fotos por producto. En la ficha del producto, una galería que se deslice con el dedo
y miniaturas abajo. En las tarjetas del catálogo se ve la primera.
Ojo con el límite de 1 MB por documento de Firestore: proponé dónde guardar las fotos sin pasar a Blaze.
```

### Variantes (color, tamaño)

```
Agregá variantes a los productos: por ejemplo, un mate en color "Negro / Marrón / Natural" o una yerba en "500 g / 1 kg"
con precio distinto. Cada variante con su propio stock. El cliente elige la variante antes de agregar
y el pedido (y el mensaje de WhatsApp) tiene que decir cuál eligió. Actualizá las reglas de Firestore y las pruebas.
```

### Ofertas y precio tachado

```
Agregá un "precio anterior" opcional a los productos. Si tiene, mostrá el precio viejo tachado y una etiqueta "-X%".
Agregá un filtro "Ofertas" en el catálogo.
```

### Descuento por pagar en efectivo o transferencia

```
Agregá en Ajustes un porcentaje de descuento por pago en efectivo y otro por transferencia.
En el carrito, mostrá el descuento según la forma de pago elegida, y que se guarde en el pedido y figure en el WhatsApp.
Ajustá isValidNewOrder en firestore.rules para que el total siga cerrando (subtotal - descuento + envío).
```

### Exportar ventas a Excel

```
En Ventas, agregá un botón "Descargar" que baje los pedidos del período elegido en un CSV que abra bien en Excel
(separador ";", UTF-8 con BOM): número, fecha, cliente, teléfono, productos, forma de pago, cobrado, total.
```

---

## Publicar y mantener

### Revisar antes de publicar

```
Revisá todo el proyecto antes de publicar: corré build, tests y lint, buscá errores de consola en la tienda y el panel,
y revisá que firestore.rules no deje leer pedidos a nadie que no sea admin. Decime qué encontraste antes de cambiar nada.
```

### Algo no funciona

```
Cuando hago [qué hiciste], pasa [qué pasa] en vez de [qué esperabas].
Este es el error de la consola: [pegalo acá]
```
