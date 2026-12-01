# Ronda · Catálogo con pedidos por WhatsApp

Catálogo web para vender por Instagram: el cliente arma su pedido y lo manda por WhatsApp.
Los pedidos quedan registrados en un **panel instalable como app** (PWA), donde manejás
pedidos, productos, stock, ventas y la apertura de la tienda.

Hecho con **React + Vite** y **Firebase en el plan gratis (Spark)**: Firestore, Authentication y Hosting.

---

## 1. Probarlo ya (modo demo, sin configurar nada)

Necesitás Node.js 20 o más nuevo.

```bash
npm install
npm run dev
```

- **Tienda:** http://localhost:5173
- **Panel:** http://localhost:5173/admin. Entrás con cualquier email y la contraseña `demo`.

En modo demo todo se guarda en tu navegador. Abrí la tienda y el panel en dos pestañas,
hacé un pedido y vas a ver cómo aparece en vivo en el panel.

---

## 2. Conectar Firebase

### 2.1 Crear la base y el login

En https://console.firebase.google.com, entrá a tu proyecto (o creá uno nuevo) y hacé lo siguiente:

1. **Firestore Database** → *Crear base de datos* → modo **producción** → ubicación `southamerica-east1` (São Paulo).
2. **Authentication** → *Comenzar* → *Correo electrónico/contraseña* → **Habilitar**.
3. En **Authentication → Users** → *Agregar usuario*: tu email y una contraseña. Con ese usuario entrás al panel.
4. En **Firestore → Datos** → *Iniciar colección*:
   - ID de colección: `admins`
   - ID del documento: **tu email exacto** (el mismo del paso 3)
   - Agregá un campo cualquiera, por ejemplo `nombre` = `Alan`

   Solo los emails que estén en `admins` pueden entrar al panel y ver pedidos.

### 2.2 Conectar la web con tu proyecto

1. Abrí **Configuración del proyecto** (el engranaje) → *General* → *Tus apps* → ícono **`</>`** (Web).
   Registrá la app (no hace falta tildar Hosting).
2. Copiá `.env.example` como `.env.local` y completalo con los valores de `firebaseConfig`:

   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

   Estos datos no son secretos: van dentro de la web publicada. La seguridad la dan las reglas.

### 2.3 Publicar las reglas de seguridad

```bash
npx firebase login
npx firebase use --add          # elegí tu proyecto; como alias poné "default"
npx firebase deploy --only firestore:rules
```

### 2.4 Configuración inicial

1. Corré `npm run dev` y entrá a http://localhost:5173/admin con tu usuario.
2. En **Ajustes → Configuración inicial**, elegí *Crear con productos de ejemplo* o *Crear vacía*.
3. En **Ajustes → Tienda**, cargá tu **número de WhatsApp** (por ejemplo `5491123456789`), el costo de envío y la info de retiro.
4. En **Ajustes → Portada de la tienda**, subí una foto de portada y tu logo, y completá el título, la barra de anuncio y tu Instagram.

---

## 3. Publicar en internet (Firebase Hosting, gratis)

```bash
npm run deploy
```

Al terminar te muestra la dirección, que queda así:

- **Tienda:** `https://TU-PROYECTO.web.app`. Este link va en la bio de Instagram.
- **Panel:** `https://TU-PROYECTO.web.app/admin`

Cada vez que cambies algo, volvé a correr `npm run deploy`.

### Instalar el panel en el celular

Abrí `https://TU-PROYECTO.web.app/admin` en el celular:

- **Android (Chrome):** menú ⋮ → *Instalar app*
- **iPhone (Safari):** compartir → *Agregar a inicio*

Con el panel abierto (aunque esté en segundo plano), cada pedido nuevo suena y aparece un aviso.
El pedido además te llega por WhatsApp.

---

## Cómo funciona

```
Cliente (Instagram) ──► Tienda ──► guarda el pedido en Firestore (#1001)
                                └► abre WhatsApp con el pedido escrito ──► te llega a vos

Panel (app en tu celular) ◄── escucha Firestore en vivo
   ├─ Pedidos: confirmar / preparar / entregar / cancelar, cobrado o no
   ├─ Ventas: dashboard por día, categoría, forma de pago y productos más vendidos
   ├─ Productos: alta, edición, fotos, stock, visible u oculto
   └─ Ajustes: tienda abierta/pausada, WhatsApp, envío, categorías
```

- **Catálogo en vivo:** la tienda escucha Firestore en tiempo real (`onSnapshot`). Si un producto se agota, cambia de precio, lo ocultás o pausás la tienda, el cliente lo ve **al instante, sin recargar**. Si un producto agotado estaba en su carrito, el carrito lo marca ("Este producto se agotó") y no deja enviar el pedido.
- **Stock (se reserva al enviar el pedido):**
  - Cuando el cliente **envía** el pedido, el stock se descuenta en **la misma transacción** que crea el pedido y sube el contador (`insertOrder`). Si no alcanza, no se crea nada y el cliente ve un mensaje claro ("Solo quedan 2 de …"). Así no se vende de más aunque dos personas pidan a la vez.
  - Si **cancelás o descartás** el pedido, el stock vuelve. Confirmar, preparar o entregar no tocan el stock.
  - Si **editás las cantidades** de un pedido (Editar precios y cantidades), se ajusta solo la diferencia, y avisa si no alcanza el stock.
  - Los pedidos **particulares** también reservan stock al guardarse.
  - Los pedidos anteriores a este cambio, que no habían descontado stock, lo descuentan al confirmarse (como antes).
- **Seguridad de la reserva:** un visitante puede bajar el `stock` de un producto **solo** dentro de la transacción que crea un pedido válido y **solo** en la cantidad de ese pedido (de 1 a 20 unidades por producto, hasta 20 productos distintos por pedido). No puede subir stock, ni bajarlo sin pedido, ni tocar otros campos. Está en `firestore.rules` (`isStockReservation`) y probado en `tests/firestore.rules.test.ts`.
  - **Limitaciones conocidas** (el plan gratis no tiene límites de frecuencia ni Cloud Functions): alguien con un script podría crear pedidos falsos y reservar todo el stock; se arregla cancelando esos pedidos, que devuelve el stock (por eso conviene mirar los "Por confirmar" viejos). Y alguien podría falsificar un pedido marcado como "con stock reservado" sin haberlo bajado: si después lo cancelás, el stock sube de más; es un error de conteo que se corrige a mano en Productos.
- **Ventas:** se cuentan los pedidos marcados como **cobrados** y no cancelados.
- **Tienda pausada:** el catálogo se ve, pero no se pueden enviar pedidos. Las reglas de Firestore también lo bloquean.
- **Fotos:** el panel las recorta en cuadrado, las comprime (unos 50 a 250 KB) y las guarda dentro del producto en Firestore.
  Así no hace falta Cloud Storage, que pide el plan Blaze.

### Estructura

```
index.html / admin.html      Las dos "páginas": tienda y panel (código separado)
src/tienda/                  Catálogo, ficha de producto, carrito y envío del pedido
src/admin/                   Panel: pedidos, ventas, productos, ajustes, login
src/shared/
  repo/                      ÚNICO lugar que habla con la base:
    firebase.ts                Firestore + Auth
    demo.ts                    localStorage (modo demo)
  order-logic.ts             Reglas del negocio (precios, envío, stock, mensaje de WhatsApp)
  report.ts                  Cálculo del dashboard
firestore.rules              Reglas de seguridad (¡la parte más importante!)
public/admin.webmanifest     Lo que hace instalable al panel
public/admin-sw.js           Service worker del panel
tests/                       Pruebas de las reglas de seguridad
```

### Seguridad

Como la web habla directo con Firestore desde el navegador, **las reglas (`firestore.rules`) son las que protegen los datos**:

- **Cualquiera:** ve productos activos y ajustes, y puede **crear** un pedido. El pedido tiene que arrancar como "nuevo", sin cobrar, con el total bien sumado y el número correlativo, y con la tienda abierta.
- **Nadie de afuera:** puede leer pedidos, tocar productos ni hacerse administrador.
- **El panel avisa** si el precio de un pedido no coincide con el del catálogo. Sin un servidor no se puede impedir que alguien manipule el precio desde su navegador, pero como confirmás todo por WhatsApp, lo ves antes de cobrar.

---

## Seguir desarrollando con Claude Code

- `CLAUDE.md` le explica a Claude Code cómo está armado el proyecto. Lo lee solo cuando lo abrís en esta carpeta.
- `PROMPTS.md` tiene prompts listos para copiar: rediseño, variantes, ofertas, descuentos, exportar ventas y más.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Modo desarrollo |
| `npm run build` | Compila en `dist/` |
| `npm run deploy` | Compila y publica en Firebase (hosting + reglas) |
| `npm test` | Prueba la lógica (precios, envío, stock, dashboard) |
| `npm run test:rules` | Prueba las reglas de seguridad en el emulador de Firebase (necesita Java) |
| `npm run lint` | Busca errores en el código |

## Límites del plan gratis (Spark)

- **Firestore:** 50.000 lecturas y 20.000 escrituras por día. Cada visita al catálogo lee aproximadamente un documento por producto. Con 30 productos alcanza para más de 1.000 visitas por día.
- **Hosting:** 10 GB de transferencia por mes.

## Próximos pasos posibles

- [ ] Dominio propio (Hosting → *Agregar dominio personalizado*)
- [ ] App Check, para frenar pedidos falsos automatizados
- [ ] Variantes (colores de mate, tamaños de yerba)
- [ ] Exportar ventas a Excel
