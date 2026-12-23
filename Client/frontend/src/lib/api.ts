const rawApiBase = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3002";

export const API_BASE = rawApiBase.replace(/\/+$/, "");

/**
 * Menu images are stored in the shared root `/uploads` folder and served by
 * each app's own backend. Normalize both relative paths and legacy absolute
 * Admin URLs (e.g. http://localhost:3001/uploads/...) to this backend.
 */
export function resolveMenuImageUrl(image?: string): string {
  if (!image) return "";
  const value = image.trim();
  if (!value || value.startsWith("data:") || value.startsWith("blob:")) return value;

  try {
    const url = new URL(value, API_BASE);
    if (url.pathname.startsWith("/uploads/")) {
      return `${API_BASE}${url.pathname}${url.search}`;
    }
  } catch {
    return value;
  }

  return value;
}
