export type MenuStatus = "Available" | "Unavailable";
export type MenuCategory = "Coffee" | "Pastries" | "Non-Coffee" | "Other";

export type MenuItem = {
  id: string;
  name: string;
  category: MenuCategory;
  price: number;
  status: MenuStatus;
  description: string;
  image: string; // uploaded image URL (saved in root /uploads) or ""
  createdAt: string; // ISO
};

const rawApiBase = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001";
const API_BASE = rawApiBase.replace(/\/+$/, "");

/**
 * Resolve menu images (relative `/uploads/...` or legacy absolute URLs) against
 * the Admin backend. External image URLs are kept as-is.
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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data as { message?: string } | null)?.message;
    throw new Error(msg || "Request failed.");
  }
  return data as T;
}

export async function fetchMenuItems(): Promise<MenuItem[]> {
  return request<MenuItem[]>("/api/menu");
}

export async function createMenuItem(item: Omit<MenuItem, "id" | "createdAt">): Promise<MenuItem> {
  return request<MenuItem>("/api/menu", { method: "POST", body: JSON.stringify(item) });
}

export async function updateMenuItem(id: string, item: Omit<MenuItem, "id" | "createdAt">): Promise<MenuItem> {
  return request<MenuItem>(`/api/menu/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(item) });
}

export async function deleteMenuItem(id: string): Promise<void> {
  await request<{ ok: boolean }>(`/api/menu/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function formatPeso(value: number) {
  return `₱${Number(value).toFixed(2)}`;
}

export function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

/**
 * Compresses an image on the client, then uploads it to the backend.
 * The backend saves the file into the root /uploads folder and returns its URL.
 */
export async function uploadMenuImage(file: File): Promise<string> {
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) {
    throw new Error("Only JPG, PNG, or WEBP images are allowed.");
  }
  const maxBytes = 2 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error("Image is too large. Maximum size is 2MB.");
  }

  const compressed = await compressImageFile(file);

  const form = new FormData();
  form.append("file", compressed, compressed.name);

  const res = await fetch(`${API_BASE}/api/uploads/menu-image`, {
    method: "POST",
    body: form,
  });

  const data = (await res.json().catch(() => null)) as { url?: string; message?: string | string[] } | null;
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data?.message[0] : data?.message;
    throw new Error(msg || "Image upload failed.");
  }

  const url = data?.url;
  if (!url) throw new Error("Upload did not return a file URL.");
  // Store a backend-independent path; each app resolves it to its own backend.
  return url;
}

async function compressImageFile(file: File): Promise<File> {
  const dataUrl = await readAsDataUrl(file);
  const img = await loadImage(dataUrl);

  const maxDim = 1280;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process image.");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  // Compress to jpeg. Reduce quality if still big.
  let quality = 0.82;
  let blob = await canvasToBlob(canvas, quality);
  while (blob.size > 900_000 && quality > 0.45) {
    quality -= 0.08;
    blob = await canvasToBlob(canvas, quality);
  }

  const baseName = (file.name.replace(/\.[^.]+$/, "") || "menu-image").replace(/[^a-zA-Z0-9-_]/g, "_");
  return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error("Could not compress image."));
      else resolve(blob);
    }, "image/jpeg", quality);
  });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the image file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load the image file."));
    img.src = src;
  });
}
