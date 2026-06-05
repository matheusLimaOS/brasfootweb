/**
 * URL absoluta para chamadas à API.
 * Configure `VITE_API_BASE_URL` no `.env` da pasta `frontend` (veja `.env.example`).
 */
export function apiUrl(path: string): string {
  const base = import.meta.env.VITE_API_BASE_URL;
  if (base === undefined || String(base).trim() === "") {
    throw new Error(
      "Defina VITE_API_BASE_URL no .env do frontend (ex.: http://localhost:4000). Copie frontend/.env.example para frontend/.env.",
    );
  }
  const normalizedBase = String(base).replace(/\/$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}
