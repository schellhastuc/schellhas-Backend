# schellhas-Backend

API del catálogo web de Ópticas Schellhas (Tucumán). Node + Express 5 + Prisma + PostgreSQL.

## Puesta en marcha

1. Requisitos: Node 20+ y una base PostgreSQL (recomendado: [Neon](https://neon.tech), plan gratis).
2. Crear los dos archivos de variables a partir de `.env.example` (ver abajo):
   - `.env.test` → base de **prueba** (el día a día).
   - `.env` → base **real** de producción.
3. `npm install`
4. `npm run db:migrate` — crea/actualiza las tablas en la base de prueba.
5. `npm run db:seed` — crea el usuario admin, los dos locales y un banner inicial de Portada
   (solo si está vacía). Servicios, productos, categorías, promociones y opiniones se cargan desde el panel.
6. `npm run dev` → API en `http://localhost:4000`, conectada a la base de prueba.

## Comandos según la base

El código no lee ningún `.env` por su cuenta: cada comando elige el archivo.

| Base de **prueba** (`.env.test`) | Base **real** (`.env`) | Qué hace |
|---|---|---|
| `npm run dev` | `npm run dev:prod` | Levanta la API |
| `npm run db:migrate` | — | Crea una migración nueva (solo en prueba) |
| — | `npm run prod:deploy` | Aplica las migraciones ya creadas |
| `npm run db:seed` | `npm run prod:seed` | Datos iniciales (no duplica) |
| `npm run db:studio` | `npm run prod:studio` | Ver/editar la base en el navegador |
| `npm run admin:password -- "clave"` | `npm run prod:admin:password -- "clave"` | Cambia la contraseña del panel |

En el hosting no hay archivos `.env`: las variables se cargan en su panel y se usan `npm start` y `npm run db:deploy`.

⚠️ Nunca correr `prisma migrate dev` ni `prisma migrate reset` contra la base real.

## Variables de entorno

| Variable | Para qué |
|---|---|
| `DATABASE_URL` / `DIRECT_URL` | Conexión a Postgres. En Neon: la URL *pooled* y la *direct*. |
| `FRONTEND_URL` | Origen(es) del frontend para CORS (separados por coma). |
| `PUBLIC_SITE_URL` | URL pública del sitio, se usa en los links de opinión. |
| `JWT_SECRET` | Texto largo y aleatorio para firmar la sesión. |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Usuario del panel (lo crea el seed). Usuario: de 3 a 30 caracteres, sin espacios (letras, números, `.` `-` `_`). La clave se puede cambiar después desde *Ajustes*. |
| `WHATSAPP_CENTRO` / `WHATSAPP_YERBA_BUENA` | Números iniciales (549 + característica + número). Se editan luego desde *Ajustes*. |
| `CLOUDINARY_*` | Cuenta de Cloudinary para las fotos (se achican solas a máx. 1600px en WebP). |
| `GA4_PROPERTY_ID` / `GA4_CREDENTIALS_JSON` | Lectura de Google Analytics para *Estadísticas*. |

### Google Analytics (Estadísticas)

1. En Google Cloud: crear un proyecto, habilitar **Google Analytics Data API** y crear una **cuenta de servicio** con clave JSON.
2. En GA4 → Administrar → Acceso a la propiedad: agregar el email de la cuenta de servicio como **Lector**.
3. En GA4 → Administrar → Definiciones personalizadas: crear la dimensión **`item_name`** (alcance: evento). Sin esto no aparece “Más consultados por WhatsApp”.
4. Cargar `GA4_PROPERTY_ID` (número de la propiedad) y `GA4_CREDENTIALS_JSON` (el JSON en una línea, o en base64).

El frontend envía los eventos `page_view`, `view_item` (ficha de producto) y `whatsapp_click` (con `item_name` y `branch`).

## Estructura

```
prisma/schema.prisma     Modelo de datos
prisma/seed.js           Datos iniciales
src/app.js               Express: middlewares y rutas
src/modules/*            Un router por recurso
src/utils/pricing.js     Precio final con promociones (la promo no toca el precio base)
```

## Endpoints

- `GET /api/public/*` — catálogo (solo lo visible): `home`, `branches`, `categories`, `products`, `products/:slug`, `services`, `reviews`, `review-invites/:token` (GET y POST).
- `POST /api/auth/login | logout`, `GET /api/auth/me`, `POST /api/auth/password`.
- `/api/admin/*` (requiere sesión): `products` (+ `/:id/images`), `categories`, `promotions`, `banners`, `services`, `prices/preview|apply`, `reviews` (+ `/invites`), `stats`, `branches`.

## Notas

- Las promociones se calculan al leer: cuando vencen, el producto vuelve solo a su precio.
- Los links de opinión sirven una sola vez. Desde el panel solo se publica/oculta una opinión; su texto no se puede editar.
- En producción con frontend y API en dominios distintos, la cookie de sesión usa `SameSite=None; Secure` (requiere HTTPS).
