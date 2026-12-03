# Cafetería Fiores frontend

React application built with Vite. It authenticates against the Django API using
SimpleJWT and restricts the client and manager areas using the roles returned by
`/api/me/`.

## Local development

1. Start the Django API at `http://127.0.0.1:8000`.
2. Copy `.env.example` to `.env` if the API uses a different URL. The default
   `/api` path is proxied to Django by the Vite development server.
3. Install dependencies and start Vite:

   ```sh
   npm install
   npm run dev
   ```

The login accepts the Django username and password. Access and refresh tokens
are kept in `sessionStorage`; API requests include the access token, and a
single shared refresh request renews it after a 401 response.

The API users must belong to the Django groups `cliente` or `encargado`.
For a separate production API host, set `VITE_API_ORIGIN` to its origin; the
frontend appends `/api`. `VITE_API_URL` remains available for an explicit API
base path. The tracked `.env.production` provides the public Render API URL as
a fallback, while the Render Blueprint injects `VITE_API_ORIGIN` dynamically;
that value takes precedence. Do not put secrets in frontend environment files:
Vite embeds their values in the public build.

## Client workspace

The `/cliente` area loads the paginated product and category catalogs, with
search and availability/category filters. Clients can build a cart of up to 10
units, schedule pickup from 08:00 to 18:00 UTC at least 20 minutes ahead, review
their orders, and cancel orders that are still pending.

## Manager workspace

The `/encargado` area provides product create, edit, and delete actions, showing
API validation messages beside the corresponding fields. Its daily order panel
shows pickups scheduled for the current UTC date and advances orders through
preparation, ready, and delivered states.

Both areas use the existing Django endpoints under `/api/`, including
`products/`, `categories/`, and `pedidos/`; product and order lists follow all
pages returned by DRF pagination.
