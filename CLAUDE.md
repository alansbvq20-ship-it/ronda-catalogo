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
2. **Seguridad = `firestore.rules`.** Si cambiás la forma de un documento (sobre todo `orders`), actualizá las reglas y `tests/firestore.rules.test.ts`. Un pedido creado por un visitante tiene que pasar `isValidNewOrder` (campos exactos, `status: "nuevo"`, `paid: false`, número correlativo, tienda abierta).
3. **La lógica de negocio va en funciones puras** (`src/shared/order-logic.ts`, `src/shared/report.ts`) con pruebas en `src/shared/logic.test.ts`.
4. **Las fotos se guardan como data URL dentro de Firestore** (límite 1 MB por documento). Comprimir siempre con `compressImage()` de `src/admin/image.ts`.
5. **Tipos compartidos** en `src/shared/types.ts`. Los campos nuevos de `Settings` llevan valor por defecto en `src/shared/seed.ts` (`seedSettings`).
6. **Estilo:** la **tienda** es oscura y elegante (`src/tienda/tienda.css`): `noche` (fondo #0A0908), `crema` (texto), `oro` (acento #C9A66B), `font-display` = Cormorant Garamond y `font-sans` = Jost; esquinas rectas y botones `btn-oro`. El **panel** sigue con la paleta verde de `src/shared/styles.css` (`yerba-*`, `calabaza-*`). No mezclar: cada entrada importa su propio CSS. Diseño mobile-first (360 a 430 px), sin scroll horizontal.
7. **React:** un `useEffect` nunca devuelve un valor que no sea una función de limpieza. Escribirlo con llaves: `useEffect(() => { ... }, [])`. Para formularios, usar `onSubmit` con `e.preventDefault()`, no `action={fn}`, porque `action` resetea los campos si hay error.
8. Precios en **pesos enteros** (sin centavos). Fechas en hora de Argentina (`America/Argentina/Buenos_Aires`).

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

## Git

- Después de cada cambio que pida el dueño: `npm run build` y `npm test` sin errores, **commit con un mensaje claro en español** y `git push`. Salvo que el dueño diga lo contrario.
- Nunca subir `.env.local` (lo cubre `*.local` del `.gitignore`). Antes del primer push de un cambio nuevo, confirmar con `git ls-files | grep env`.
- Si el push es rechazado porque el remoto tiene cambios, traerlos con `git pull --no-rebase` y combinarlos sin perder nada local; no usar `--force`.
