# Code Executer — Frontend

React + Vite client for the code-executer backend.

## Stack

- React + TypeScript
- Tailwind CSS v4
- shadcn/ui (Radix primitives)

## Development

Start the backend stack first (`docker compose up -d` from repo root), then:

```bash
cd client
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). API and WebSocket requests are proxied to `http://localhost:8080`.

## Production build

```bash
npm run build
npm run preview
```

With Docker Compose, the built client is served by Nginx at [http://localhost:8080](http://localhost:8080).

## Production (Vercel)

The Vercel deployment is frontend-only. Set this environment variable in the Vercel project:

| Variable | Example | Description |
|----------|---------|-------------|
| `VITE_API_URL` | `https://your-tunnel.ngrok-free.app` | Public URL of the backend API (port 8080 via nginx) |

Your backend must be reachable from the internet (for example via [ngrok](https://ngrok.com/) pointing at `localhost:8080`). Also set `CORS_ORIGIN=https://code-executer-green.vercel.app` on the backend.

After changing env vars in Vercel, redeploy the frontend.

## Environment

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_URL` | _(empty)_ | Backend base URL. Leave empty in local dev to use the Vite proxy. Required on Vercel. |
