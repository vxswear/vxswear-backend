# VXSWEAR API (v1)

REST API for **VXSWEAR**, a Pakistani luxury-streetwear store — Express + Mongoose,
with a zero-dependency **in-memory fallback** so the site works the moment the API
boots, even with no MongoDB installed.

- Base path: `/api/v1`
- Every response is wrapped: `{ "success": true, "data": <payload> }` or
  `{ "success": false, "message": "..." }`
- The storefront unwraps `body.data`.

## Requirements

- Node 18+ (ESM, `"type": "module"`)
- MongoDB is **optional**

## Setup

```bash
# from server/
# dependencies are already declared in package.json
npm install        # only if node_modules is missing
cp .env.example .env
```

`MONGODB_URI` is optional. Leave it blank to run on the in-memory seed data.

### Run

```bash
npm run dev        # node --watch src/server.js
# or
npm start          # node src/server.js
```

At boot you'll see the active backend:

```
[db] connected to mongodb
# or
[db] MongoDB unavailable — serving in-memory seed data
```

### Seed

```bash
npm run seed
```

Reseeds the active store. If MongoDB is unreachable it rebuilds the in-memory
demo dataset and says so. There is also a dev-only `POST /api/v1/seed` endpoint
(disabled when `NODE_ENV=production`).

## Environment variables

| Variable         | Default                 | Notes                                   |
| ---------------- | ----------------------- | --------------------------------------- |
| `PORT`           | `5000`                  |                                         |
| `NODE_ENV`       | `development`           |                                         |
| `MONGODB_URI`    | *(empty)*               | Blank ⇒ in-memory mode                  |
| `JWT_SECRET`     | *(dev only)*            | Required in production — server won't boot without it |
| `JWT_EXPIRES_IN` | `7d`                    | Token lifetime                          |
| `ADMIN_EMAIL`    | `admin@vxswear.pk`      | Seeded admin login                      |
| `ADMIN_PASSWORD` | *(dev only)*            | Required in production — server won't boot without it |
| `CORS_ORIGIN`    | `https://vxswear.com,https://www.vxswear.com` | Comma-separated storefront origins (localhost allowed in dev) |

## Admin credentials

Set `ADMIN_EMAIL` / `ADMIN_PASSWORD` in the server environment, then run `npm run seed`
to create the admin account. Production refuses to start without an explicit
`ADMIN_PASSWORD` (no default credential is shipped).

## Endpoints

### Public

| Method | Path                    | Description                                        |
| ------ | ----------------------- | -------------------------------------------------- |
| GET    | `/health`               | `{ status, db, uptime, timestamp }`                 |
| GET    | `/products`             | List products (see filters below)                   |
| GET    | `/products/:slug`       | Single product, `404` if missing                    |
| POST   | `/coupons/validate`     | `{ code, subtotal }` → `{ coupon, discount, message }` |
| POST   | `/orders`               | Guest checkout                                      |
| GET    | `/orders/track`         | `?orderNumber=&phone=`                              |
| POST   | `/auth/login`           | `{ email, password }` → `{ token, user }`           |

`GET /products` query params (all optional):

`vibe` (`old-money` \| `gen-z` \| `all`), `category`, `size` (returns only
products with stock > 0 in that size), `minPrice`, `maxPrice`, `search`,
`sort` (`price-asc` \| `price-desc` \| `rating` \| `newest`), `featured` (bool),
`limit`.

### Admin (require `Authorization: Bearer <token>`)

| Method | Path                        | Description                                      |
| ------ | --------------------------- | ------------------------------------------------ |
| GET    | `/admin/orders`             | All orders, newest first (optional `?status=`)   |
| PATCH  | `/admin/orders/:id/status`  | `{ status, trackingId? }` → appended to timeline |
| GET    | `/admin/products`           | All products                                     |
| POST   | `/admin/products`           | Create product                                   |
| PUT    | `/admin/products/:id`       | Update product                                   |
| DELETE | `/admin/products/:id`       | Delete product                                   |
| GET    | `/admin/stats`              | Dashboard aggregates                             |
| POST   | `/seed`                     | Dev-only reseed                                  |

## Order rules

- Prices are recomputed server-side from the catalogue — client prices are ignored.
- Shipping: **free** at subtotal ≥ Rs. 5,000, otherwise a flat **Rs. 250**.
- **Rs. 150** instant discount when `paymentMethod === 'online'`.
- Phone must match `03XXXXXXXXX` or `+923XXXXXXXXX`.
- `orderNumber` is generated as `VXS-XXXXX`; orders start `pending` with a timeline.

## Example

```bash
curl http://localhost:5000/api/v1/health
curl "http://localhost:5000/api/v1/products?vibe=gen-z&sort=price-desc"
curl -X POST http://localhost:5000/api/v1/coupons/validate \
  -H "Content-Type: application/json" \
  -d '{"code":"VXS10","subtotal":6000}'
```
