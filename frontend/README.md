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
Production deployments should set `VITE_API_URL` to the API base URL and
configure the hosting server to serve the frontend and API appropriately.
