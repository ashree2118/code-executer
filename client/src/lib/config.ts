const configuredApiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, "") ?? "";

export function getApiBaseUrl(): string {
  return configuredApiUrl;
}

export function apiUrl(path: string): string {
  const base = getApiBaseUrl();
  return base ? `${base}${path}` : path;
}

export function getWebSocketUrl(submissionId: string): string {
  const base = getApiBaseUrl();

  if (base) {
    const url = new URL(base);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.pathname = `/ws/${submissionId}`;
    url.search = "";
    url.hash = "";
    return url.toString();
  }

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/${submissionId}`;
}

export function assertApiConfigured(): void {
  if (import.meta.env.PROD && !getApiBaseUrl()) {
    throw new Error(
      "Backend API is not configured. Set VITE_API_URL in your Vercel project settings to your public API URL (for example, an ngrok tunnel to port 8080)."
    );
  }
}
