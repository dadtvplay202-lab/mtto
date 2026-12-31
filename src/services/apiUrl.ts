const apiOrigin = import.meta.env.VITE_API_ORIGIN as string | undefined;

export function apiUrl(path: string): string {
  return apiOrigin ? new URL(path, apiOrigin).toString() : path;
}
