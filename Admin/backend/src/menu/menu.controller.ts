import { Body, Controller, Delete, Get, Param, Post, Put } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

export type MenuStatus = "Available" | "Unavailable";
export type MenuCategory = "Coffee" | "Pastries" | "Non-Coffee" | "Other";

export type MenuItem = {
  id: string;
  name: string;
  category: MenuCategory;
  price: number;
  status: MenuStatus;
  description: string;
  image: string;
  createdAt: string;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const dbFile = join(dbDir, "menu.json");

function ensureDb() {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(dbFile)) writeFileSync(dbFile, JSON.stringify(seed(), null, 2), "utf-8");
}

function seed(): MenuItem[] {
  const now = Date.now();
  const items: Array<Omit<MenuItem, "id" | "createdAt"> & { mins: number }> = [
    { name: "Espresso", category: "Coffee", price: 140, status: "Available", description: "Double shot, rich and bold.", image: "", mins: 60 },
    { name: "Café Latte", category: "Coffee", price: 170, status: "Available", description: "Velvety steamed milk with latte art.", image: "", mins: 55 },
    { name: "Cappuccino", category: "Coffee", price: 165, status: "Available", description: "Equal parts espresso, milk, and foam.", image: "", mins: 50 },
    { name: "Pour Over", category: "Coffee", price: 180, status: "Available", description: "Single origin, hand-brewed.", image: "", mins: 45 },
    { name: "Iced Spanish Latte", category: "Coffee", price: 190, status: "Available", description: "Sweet, creamy, house-made.", image: "", mins: 40 },
    { name: "Butter Croissant", category: "Pastries", price: 120, status: "Available", description: "Flaky, baked fresh at dawn.", image: "", mins: 35 },
    { name: "Banana Walnut Loaf", category: "Pastries", price: 140, status: "Available", description: "Toasted, served with whipped butter.", image: "", mins: 30 },
    { name: "Calamansi Cheesecake", category: "Pastries", price: 180, status: "Available", description: "Bright, creamy, local citrus.", image: "", mins: 25 },
  ];
  return items.map((it, i) => ({
    id: `seed-${i + 1}`,
    name: it.name,
    category: it.category,
    price: it.price,
    status: it.status,
    description: it.description,
    image: it.image,
    createdAt: new Date(now - it.mins * 60_000).toISOString(),
  }));
}

function readAll(): MenuItem[] {
  ensureDb();
  try {
    const raw = readFileSync(dbFile, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MenuItem[]) : seed();
  } catch {
    const s = seed();
    writeFileSync(dbFile, JSON.stringify(s, null, 2), "utf-8");
    return s;
  }
}

function writeAll(items: MenuItem[]) {
  ensureDb();
  writeFileSync(dbFile, JSON.stringify(items, null, 2), "utf-8");
}

function toRelativeUploadPath(value: string): string {
  const image = String(value ?? "").trim();
  if (!image) return "";
  try {
    const url = new URL(image);
    if (url.pathname.startsWith("/uploads/")) return `${url.pathname}${url.search}`;
  } catch {
    // Already relative or not a URL; keep as-is.
  }
  return image;
}

function normalize(item: Partial<MenuItem>): MenuItem {
  const name = String(item.name ?? "").trim();
  const category = String(item.category ?? "") as MenuCategory;
  const price = Number(item.price);
  const status = (item.status === "Unavailable" ? "Unavailable" : "Available") as MenuStatus;
  const description = String(item.description ?? "").trim();
  const image = toRelativeUploadPath(String(item.image ?? ""));
  const allowed = ["Coffee", "Pastries", "Non-Coffee", "Other"];
  if (!name || name.length < 2 || name.length > 60) throw new Error("Invalid name.");
  if (!allowed.includes(category)) throw new Error("Invalid category.");
  if (!Number.isFinite(price) || price <= 0 || price > 99999) throw new Error("Invalid price.");
  if (description.length > 160) throw new Error("Invalid description.");
  return {
    id: String(item.id || `menu-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    name,
    category,
    price: Math.round(price * 100) / 100,
    status,
    description,
    image,
    createdAt: item.createdAt || new Date().toISOString(),
  };
}

@Controller("api/menu")
export class MenuController {
  @Get()
  list() {
    return readAll().map((item) => ({ ...item, image: toRelativeUploadPath(item.image) }));
  }

  @Post()
  create(@Body() body: Partial<MenuItem>) {
    const items = readAll();
    const item = normalize({ ...body, id: `menu-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date().toISOString() });
    items.unshift(item);
    writeAll(items);
    return item;
  }

  @Put(":id")
  update(@Param("id") id: string, @Body() body: Partial<MenuItem>) {
    const items = readAll();
    const idx = items.findIndex((i) => i.id === id);
    if (idx === -1) return { error: "Not found" };
    const updated = normalize({ ...items[idx], ...body, id: items[idx].id, createdAt: items[idx].createdAt });
    items[idx] = updated;
    writeAll(items);
    return updated;
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    const items = readAll();
    const next = items.filter((i) => i.id !== id);
    writeAll(next);
    return { ok: true };
  }
}
