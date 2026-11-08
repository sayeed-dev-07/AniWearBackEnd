# Authentication Backend Template

An Express + PostgreSQL backend starter with local registration/login, rotating JWT refresh tokens, and Google OAuth through Passport. It uses Prisma 7 with the PostgreSQL driver adapter.

## Requirements

- Node.js 20.19+ (or a current Node.js LTS release supported by Prisma 7)
- PostgreSQL
- A Google OAuth 2.0 web-client credential (the server loads the Google strategy at startup, so these values are currently required even if you only use email/password login)

## Start a new project

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env` and fill in every required value.

3. Edit [prisma/schema.prisma](./prisma/schema.prisma) to define your models. The existing `User` and `RefreshSession` models are retained as the authentication baseline.

4. Create/update your database migration, then generate the client:

   ```bash
   npx prisma migrate dev --name init
   npx prisma generate
   ```

   If you want to apply the repository's existing migration history without creating a migration, use `npx prisma migrate dev` instead. For production deployments, use `npx prisma migrate deploy` followed by `npx prisma generate`.

5. Run the server:

   ```bash
   npm run dev
   ```

   The default address is `http://localhost:3000`.

## Environment variables

Create a local `.env` file at the repository root. It is ignored by Git; never commit real credentials.

| Variable | Required | Example / purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection URL, e.g. `postgresql://postgres:password@localhost:5432/app_db?schema=public` |
| `JWT_SECRET` | Yes | Long, random secret used to sign access and refresh tokens |
| `ACCESS_TOKEN_EXPIRES_IN` | Yes | Access-token lifespan accepted by `jsonwebtoken`, e.g. `15m` |
| `REFRESH_TOKEN_EXPIRES_IN` | Yes | Refresh-token lifespan, e.g. `7d` |
| `GOOGLE_CLIENT_ID` | Yes | Google OAuth web-client ID |
| `GOOGLE_CLIENT_SECRET` | Yes | Google OAuth web-client secret |
| `GOOGLE_CALLBACK_URL` | Yes | Registered Google redirect URL, normally `http://localhost:3000/auth/google/callback` |
| `PORT` | No | HTTP port; defaults to `3000` |
| `NODE_ENV` | No | Use `development` locally and `production` when deployed |
| `CLIENT_URL` | No | URL redirected to after Google authentication; defaults to `http://localhost:3000` |

Set the Google OAuth authorized redirect URI to exactly the same value as `GOOGLE_CALLBACK_URL`.

## Prisma workflow

The generated Prisma client lives in `generated/prisma` and is deliberately excluded from version control. It has been removed from this template, so run the following after cloning and whenever `schema.prisma` changes:

```bash
npx prisma generate
```

Use `npx prisma migrate dev --name <meaningful-name>` when a schema change also needs a new local development migration. Do not delete `prisma/schema.prisma` or `prisma/migrations` unless you intentionally want to replace the data model/history.

## Included authentication routes

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/auth/register` | Create an email/password account |
| `POST` | `/auth/login` | Return an access token and set an HTTP-only refresh-token cookie |
| `POST` | `/auth/refresh` | Rotate refresh token and return a new access token |
| `POST` | `/auth/logout` | Revoke the current refresh session and clear the cookie |
| `GET` | `/auth/google` | Start Google OAuth |
| `GET` | `/auth/google/callback` | Google OAuth callback |
| `GET` | `/getme` | Return the authenticated user; send `Authorization: Bearer <access-token>` |

The post and comment route files are scaffolds; implement their controllers and add corresponding Prisma models before treating them as production endpoints.
