export type RiderApplication = {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  birthdate: string;
  age: number;
  address: string;
  vehicleType: string;
  licenseNumber: string;
  availability: string;
  message: string;
  licenseProofUrl?: string;
  licenseProofFilename?: string;
  status: "Pending" | "Reviewed" | "Approved" | "Rejected" | string;
  createdAt: string;
};

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001";

export async function fetchRiderApplications(): Promise<RiderApplication[]> {
  const res = await fetch(`${API_BASE}/api/rider-applications`);
  if (!res.ok) throw new Error("Could not load rider applications.");
  const data = await res.json();
  return Array.isArray(data) ? (data as RiderApplication[]) : [];
}

export type HireRiderResponse = {
  ok: boolean;
  message: string;
  application: RiderApplication;
  email?: { sent: boolean; to: string; previewUrl?: string | null; usedEthereal?: boolean };
};

export async function hireRiderApplication(id: string): Promise<HireRiderResponse> {
  const res = await fetch(`${API_BASE}/api/rider-applications/${encodeURIComponent(id)}/hire`, {
    method: "POST",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && (data.message || data.error)) || "Could not hire rider.");
  return data as HireRiderResponse;
}

export async function rejectRiderApplication(id: string): Promise<{ ok: boolean; message: string; application: RiderApplication }> {
  const res = await fetch(`${API_BASE}/api/rider-applications/${encodeURIComponent(id)}/reject`, {
    method: "POST",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && (data.message || data.error)) || "Could not reject application.");
  return data;
}

export function formatDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}
