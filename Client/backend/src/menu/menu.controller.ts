import { Controller, Get } from "@nestjs/common";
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
    name: it.name, category: it.category, price: it.price, status: it.status,
    description: it.description, image: it.image,
    createdAt: new Date(now - it.mins * 60_000).toISOString(),
  }));
}

function readAll(): MenuItem[] {
  try {
    if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
    if (!existsSync(dbFile)) {
      const s = seed();
      writeFileSync(dbFile, JSON.stringify(s, null, 2), "utf-8");
      return s;
    }
    const raw = readFileSync(dbFile, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MenuItem[]) : seed();
  } catch {
    return seed();
  }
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

@Controller("api/menu")
export class MenuController {
  @Get()
  list() {
    return readAll().map((item) => ({ ...item, image: toRelativeUploadPath(item.image) }));
  }
}
