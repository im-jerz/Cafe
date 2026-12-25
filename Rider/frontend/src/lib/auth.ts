export type Rider = {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
};

const TOKEN_KEY = "hiraya_rider_token";
const RIDER_KEY = "hiraya_rider";

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3004";

export function getToken() { return localStorage.getItem(TOKEN_KEY) || ""; }
export function setSession(token: string, rider: Rider) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(RIDER_KEY, JSON.stringify(rider));
}
export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(RIDER_KEY);
}
export function getStoredRider(): Rider | null {
  try { const raw = localStorage.getItem(RIDER_KEY); return raw ? JSON.parse(raw) as Rider : null; } catch { return null; }
}
