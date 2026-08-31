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

## Environment

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_URL` | _(empty)_ | Optional API base URL. Leave empty to use the Vite proxy in dev or same-origin in production. |
