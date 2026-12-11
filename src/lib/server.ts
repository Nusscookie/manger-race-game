/** Adresse des eigenen Cloudflare-Servers (Echtzeit + Schulrangliste) – oder null im lokalen Testmodus. */
export function serverUrl(): string | null {
  const url = (import.meta.env.VITE_CLOUDFLARE_URL as string | undefined)?.trim().replace(/\/+$/, '');
  return url ? url : null;
}

/** Dieselbe Adresse für normale Abfragen (https statt wss). */
export function serverHttpUrl(): string | null {
  const url = serverUrl();
  return url ? url.replace(/^ws/, 'http') : null;
}
