export type InventoryCategory = "Coffee Beans" | "Dairy" | "Syrups" | "Pastries" | "Packaging" | "Other";
export type InventoryUnit = "g" | "kg" | "ml" | "L" | "pcs" | "bottle" | "pack" | "bag";
export type InventoryStatus = "In Stock" | "Low Stock" | "Out of Stock";
export type MovementType = "Stock In" | "Stock Out" | "Adjustment";
export type RiskLevel = "Critical" | "High" | "Medium" | "Low";

export type InventoryItem = {
  id: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  stock: number;
  reorderLevel: number;
  unitCost: number;
  supplier: string;
  notes: string;
  status: InventoryStatus;
  stockValue: number;
  createdAt: string;
  updatedAt: string;
};

export type InventoryMovement = {
  id: string;
  itemId: string;
  itemName: string;
  type: MovementType;
  quantity: number;
  reason: string;
  stockBefore: number;
  stockAfter: number;
  createdAt: string;
};

export type ForecastItem = {
  itemId: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  stock: number;
  reorderLevel: number;
  avgDailyUsage: number;
  usedInWindow: number;
  windowDays: number;
  daysUntilStockout: number | null;
  suggestedReorderQty: number;
  risk: RiskLevel;
  dailyUsage: Array<{ date: string; label: string; used: number }>;
  status: InventoryStatus;
};

export type ForecastSummary = {
  totalItems: number;
  outOfStock: number;
  lowStock: number;
  healthy: number;
  totalStockValue: number;
  atRisk: number;
};

export type ForecastResponse = {
  summary: ForecastSummary;
  items: ForecastItem[];
};

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data as { message?: string | string[] } | null)?.message;
    throw new Error(Array.isArray(msg) ? msg[0] : msg || "Request failed.");
  }
  return data as T;
}

export async function fetchInventory(): Promise<InventoryItem[]> {
  return request<InventoryItem[]>("/api/inventory");
}

export async function createInventoryItem(payload: Omit<InventoryItem, "id" | "createdAt" | "updatedAt" | "status" | "stockValue">): Promise<InventoryItem> {
  return request<InventoryItem>("/api/inventory", { method: "POST", body: JSON.stringify(payload) });
}

export async function updateInventoryItem(id: string, payload: Omit<InventoryItem, "id" | "createdAt" | "updatedAt" | "status" | "stockValue">): Promise<InventoryItem> {
  return request<InventoryItem>(`/api/inventory/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) });
}

export async function deleteInventoryItem(id: string): Promise<void> {
  await request<{ ok: boolean }>(`/api/inventory/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function bulkDeleteInventory(ids: string[]): Promise<void> {
  await request<{ ok: boolean }>("/api/inventory/bulk-delete", { method: "POST", body: JSON.stringify({ ids }) });
}

export async function moveInventoryStock(id: string, payload: { type: MovementType; quantity: number; reason: string }): Promise<{ item: InventoryItem; movement: InventoryMovement }> {
  return request(`/api/inventory/${encodeURIComponent(id)}/move`, { method: "POST", body: JSON.stringify(payload) });
}

export async function fetchInventoryMovements(): Promise<InventoryMovement[]> {
  return request<InventoryMovement[]>("/api/inventory/movements");
}

export async function fetchInventoryForecast(): Promise<ForecastResponse> {
  return request<ForecastResponse>("/api/inventory/forecast");
}

export function formatPeso(value: number) {
  return `PHP ${Number(value).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-PH", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function formatStock(value: number) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-PH", { maximumFractionDigits: 2 });
}
