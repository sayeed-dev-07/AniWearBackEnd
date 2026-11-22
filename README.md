# AniWear API

[![Node.js](https://img.shields.io/badge/Node.js-339933?logo=node.js&logoColor=white)](https://nodejs.org/) [![Express](https://img.shields.io/badge/Express-5-000000?logo=express)](https://expressjs.com/) [![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/) [![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma)](https://www.prisma.io/) [![Zod](https://img.shields.io/badge/Zod-4-3068B7)](https://zod.dev/) [![Cloudinary](https://img.shields.io/badge/Cloudinary-3448C5?logo=cloudinary)](https://cloudinary.com/) [![JWT](https://img.shields.io/badge/Auth-JWT-000000)](https://jwt.io/) [![Passport.js](https://img.shields.io/badge/Passport.js-OAuth-34E27A?logo=passport)](https://www.passportjs.org/)

AniWear is a production-minded, multi-variant e-commerce REST API for catalog browsing, secure account access, guest or signed-in checkout, wishlists, reviews, and storefront announcements. It is built with Node.js, Express, Prisma 7, and PostgreSQL, with transactional inventory controls and Cloudinary-backed product media.

## Engineering highlights

- **Concurrency-safe inventory and orders.** `POST /api/orders` uses a Prisma `$transaction` and conditional `updateMany` with `stock: { gte: requestedQty }`; it calculates discounted `priceAtPurchase` server-side and restores stock on cancellation.
- **Dual-mode checkout.** `optionalAuth` permits guest and authenticated checkout on one endpoint. No bearer token proceeds as guest; an expired token returns `401` so a client can refresh it.
- **Production auth and sessions.** JWT access tokens, HTTP-only refresh cookies, SHA-256 refresh-token hashes, JTI tracking, single-use rotation/reuse detection, Passport Google OAuth 2.0, and midnight cron cleanup of expired sessions.
- **Guest-to-user wishlist sync.** `POST /api/wishlist/sync` filters to active products and merges IDs with `createMany({ skipDuplicates: true })`.
- **Transactional rating aggregation.** Review create/update/delete recalculates `Product.averageRating` and `Product.reviewCount` in the same transaction.
- **Strict validation and media hygiene.** Strict Zod write contracts return field-level errors. Product uploads are memory-buffered, MIME- and signature-checked, then Cloudinary assets are cleaned up on relevant updates/deletes.

## Tech stack and architecture

| Area | Implementation |
| --- | --- |
| Runtime / framework | Node.js, Express 5, CORS, cookie-parser |
| Database / ORM | PostgreSQL, Prisma 7, `@prisma/adapter-pg` |
| Auth / security | JWT, bcryptjs, HTTP-only refresh cookie, Passport Google OAuth 2.0 |
| Validation | Zod 4, Multer and binary image checks |
| Media storage | Cloudinary |
| Background jobs | node-cron nightly refresh-session cleanup |

```text
.
├── config/        # Cloudinary, environment config, cron, Passport
├── controllers/   # Domain handlers and admin product handler
├── middlewares/   # Auth, validation, upload/image verification
├── routes/        # Express routers by domain
├── validators/    # Zod request contracts
├── lib/           # Prisma client and JWT helpers
├── prisma/        # schema.prisma and migrations
├── utils/         # Unique-slug helper
└── server.js      # Application composition
```

```mermaid
flowchart LR
  Client --> Parser[CORS / CookieParser / JSON]
  Parser --> Auth{verifyAuth / optionalAuth / verifyAdmin}
  Auth --> Zod[Zod validation]
  Zod --> Controller
  Controller --> Transaction[Prisma transaction]
  Transaction --> PostgreSQL[(PostgreSQL)]
  Controller --> Cloudinary
```

## Database schema overview

| Model | Purpose and notable constraints |
| --- | --- |
| `User` | Unique `email`; optional unique `username` and `googleId`; `USER`/`ADMIN` role and account relations. |
| `RefreshSession` | Unique SHA-256 `tokenHash` and `jti`; indexed `userId`/`expiresAt`; cascades with its user. |
| `Product` | Unique `slug`, category enum, images, catalog flags, `basePrice`, materialized ratings, and `isActive`. |
| `ProductVariant` | Purchasable size/color/SKU; unique `sku` and `@@unique([productId, sizeType, size, color])`. |
| `Order` | Signed-in or guest order; nullable `userId`, guest fields, status, total, address, and items. |
| `OrderItem` | Variant, quantity, immutable `priceAtPurchase`; cascades with its order. |
| `WishlistItem` | User/product join with `@@unique([userId, productId])`; cascades on either relation. |
| `review` | One review per user/product via `@@unique([productId, userId])`; cascades with product/user. |
| `announcement` | Storefront message with `isActive`. |

Products with order history are archived through `Product.isActive`; otherwise product deletion removes its dependent records according to relation cascades.

## API reference

All JSON write schemas are Zod `.strict()` objects: unknown fields are rejected. Protected requests use `Authorization: Bearer <access-token>`. Product writes are `multipart/form-data` using the `images` file field.

### Authentication

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Create a password account. |
| `POST` | `/auth/login` | Public | Return an access token and set a refresh-token cookie. |
| `POST` | `/auth/refresh` | Public (cookie) | Rotate the refresh token and return an access token. |
| `POST` | `/auth/logout` | Public (cookie optional) | Revoke presented refresh session and clear the cookie. |
| `GET` | `/auth/google` | Public | Begin Google OAuth (`profile`, `email`). |
| `GET` | `/auth/google/callback` | Public | OAuth callback; sets refresh cookie and redirects to `CLIENT_URL/`. |
| `GET` | `/getme` | User | Return authenticated user data. |

**Validated inputs**

- `POST /auth/register`: `{ username, email, password }` — username 3–20 characters (`[a-zA-Z0-9_]`), valid email (max 320), password 4–128 characters.
- `POST /auth/login`: `{ userNameOREmail, password }` — both required; identifier max 320 and password max 128.
- Refresh/logout use the `refreshToken` cookie. Google routes have no Zod body.

### Products and reviews read

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/products` | Public | List active products with filters, sorting, and pagination. |
| `GET` | `/api/products/:slug` | Public | Get active product, variants, and 10 newest reviews. |
| `POST` | `/api/products` | Admin | Create a product/variants with 1–6 images. |
| `PATCH` | `/api/products/:slug` | Admin | Update product fields, images, and/or variants. |
| `DELETE` | `/api/products/:slug` | Admin | Archive products with order items; otherwise delete product/media. |

**Inputs and filters**

- `GET /api/products`: `search`, repeatable `category`, repeatable `size`, `brand`, `minPrice`, `maxPrice`, `minRating`, `isHotSale`, `isFeatured`, `isNewArrival`, `sortBy` (`price`, `rating`, `name`), `sortOrder` (`asc`; otherwise `desc`), `page` (default 1), `limit` (default 12; max 100). Supported categories: `DRESS`, `SHIRT`, `TSHIRT`, `JACKET`, `PANTS`, `SHOES`, `JERSEY`.
- `:slug`: lowercase letters/numbers/hyphens only.
- `POST /api/products`: `name` (2–200), `category`, JSON `variants` (nonempty), optional `description`, `brand`, `isFeatured`, `isHotSale`, `isNewArrival`, `isActive`, and 1–6 `images`. Each variant requires `sizeType`, valid matching size, `price` > 0; it may include `color`, paired `discountType`/`discountValue`, and non-negative integer `stock`. `PANTS` uses `PANTS` sizes, `SHOES` uses `SHOES`, all other categories use `CLOTHING`.
- `PATCH /api/products/:slug`: the same optional fields, optional `deleteImages` (up to six existing HTTPS Cloudinary URLs), and replacement files. The controller requires at least a field or image. Existing variants include `id`; new variants omit it.

Images must be JPEG/JPG, PNG, or WebP, genuine by binary signature, no more than 5 MB each.

### Orders

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/orders` | Guest/User | Place an order, merging duplicate variants and decrementing inventory atomically. |
| `GET` | `/api/orders` | User | List current user orders (`page`, `limit`; max 50). |
| `GET` | `/api/orders/:id` | User | Get owned order; admins can view any. |
| `PATCH` | `/api/orders/:id/cancel` | User | Cancel caller’s pending order and restore stock. |
| `GET` | `/api/orders/all` | Admin | List orders by optional `status`, `page`, and `limit` (max 100). |
| `PATCH` | `/api/orders/:id/status` | Admin | Set order status; cancellation restores stock. |

**Validated inputs**

- `POST /api/orders`: `{ shippingAddress, items, guestName?, guestEmail?, guestPhone? }`. Address is 10–500 chars; `items` contains 1–50 `{ productVariantId: UUID, quantity: integer 1–100 }` entries. Guests must provide all three contact fields: name 2–100, valid email, and phone 7–20 using `+`, digits, spaces, parentheses, or hyphens.
- `:id` is a UUID. `PATCH /:id/status`: `{ status: "PENDING|PAID|SHIPPED|DELIVERED|CANCELLED" }`.

### Wishlist

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/wishlist` | User | List wishlist items and active product details. |
| `POST` | `/api/wishlist` | User | Add an active product. |
| `POST` | `/api/wishlist/sync` | User | Merge guest/local product IDs, skipping duplicates/inactive products. |
| `DELETE` | `/api/wishlist/:productId` | User | Remove a wishlist item. |

**Validated inputs:** add `{ productId: UUID }`; sync `{ productIds: UUID[] }` (maximum 100); `:productId` is UUID.

### Reviews

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/reviews` | User | Review an active product; one review per user/product. |
| `PATCH` | `/api/reviews/:id` | User | Update caller’s rating and/or comment. |
| `DELETE` | `/api/reviews/:id` | User | Delete caller’s review; admin may delete any review. |

**Validated inputs:** create `{ productId: UUID, rating: 1-5, comment?: string }` (comment max 2,000); update must contain rating and/or comment; `:id` is UUID.

### Announcements

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/announcements` | Public | List active announcements, newest first. |
| `GET` | `/api/announcements/all` | Admin | List all announcements, newest first. |
| `POST` | `/api/announcements` | Admin | Create announcement. |
| `PATCH` | `/api/announcements/:id` | Admin | Update announcement. |
| `DELETE` | `/api/announcements/:id` | Admin | Permanently delete announcement. |

**Validated inputs:** create `{ title, content, isActive? }`, with title 3–200 and content 10–10,000 characters. Update accepts one or more of those fields. `isActive` accepts boolean or form string `true`/`false`; `:id` is UUID.

### Examples

Guest checkout (without an `Authorization` header):

```json
POST /api/orders
{
  "shippingAddress": "42 Example Road, Dhaka 1212",
  "guestName": "Amina Rahman",
  "guestEmail": "amina@example.com",
  "guestPhone": "+880 1712 345678",
  "items": [{ "productVariantId": "550e8400-e29b-41d4-a716-446655440000", "quantity": 2 }]
}
```

Validation errors follow this shape:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "body.items.0.quantity", "message": "Quantity must be at least 1" }]
}
```

## Getting started

### Prerequisites

- Node.js 20+ (LTS)
- PostgreSQL
- Cloudinary account
- Google OAuth 2.0 web-client credentials (strategy loads at startup)

### Installation

1. Clone and install:

   ```bash
   git clone [https://github.com/sayeed-dev-07/AniWearBackEnd.git](https://github.com/sayeed-dev-07/AniWearBackEnd.git)
   cd AniWearBackEnd
   npm install
   ```

2. Copy `.env.example` to `.env` and set each environment variable used by the code:

   | Variable | Required | Purpose |
   | --- | --- | --- |
   | `DATABASE_URL` | Yes | PostgreSQL connection string. |
   | `JWT_SECRET` | Yes | JWT signing/verifying secret. |
   | `ACCESS_TOKEN_EXPIRES_IN` | Yes | Access-token duration. |
   | `REFRESH_TOKEN_EXPIRES_IN` | Yes | Refresh-token duration. |
   | `GOOGLE_CLIENT_ID` | Yes | Google OAuth client ID. |
   | `GOOGLE_CLIENT_SECRET` | Yes | Google OAuth client secret. |
   | `GOOGLE_CALLBACK_URL` | Yes | Registered Google callback URL. |
   | `CLOUDINARY_URL` | Yes for images | Cloudinary credentials URL. |
   | `PORT` | No | Server port; defaults to `5000`. |
   | `NODE_ENV` | No | `production` enables secure cookie; defaults to development. |
   | `CLIENT_URL` | No | CORS origin/Google redirect; code defaults to `http://localhost:3000`. |

   ```env
   DATABASE_URL="postgresql://postgres:password@localhost:5432/aniwear?schema=public"
   JWT_SECRET="replace-with-a-long-random-secret"
   ACCESS_TOKEN_EXPIRES_IN="15m"
   REFRESH_TOKEN_EXPIRES_IN="7d"
   GOOGLE_CLIENT_ID="your-google-client-id"
   GOOGLE_CLIENT_SECRET="your-google-client-secret"
   GOOGLE_CALLBACK_URL="http://localhost:5000/auth/google/callback"
   CLOUDINARY_URL="cloudinary://<api_key>:<api_secret>@<cloud_name>"
   PORT=5000
   NODE_ENV="development"
   CLIENT_URL="http://localhost:3000"
   ```

3. Set up the database and Prisma client:

   ```bash
   npx prisma migrate dev
   npx prisma generate
   ```

4. Start development server:

   ```bash
   npm run dev
   ```

   Default address: `http://localhost:5000`.

## Roadmap

- Integrate Stripe and/or SSLCommerz payment capture.
- Gate reviews behind verified purchases.
- Add secure guest order tracking.
- Add Vitest/Supertest integration coverage.

 **I will add this leter on time**

