import { Body, Controller, Get, Post } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

type SaleItem = { name: string; price: number; qty: number; category?: string };
type Sale = {
  id: string;
  type: "Walk-in";
  items: SaleItem[];
  total: number;
  cashier: string;
  status: "Completed";
  createdAt: string;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const dbFile = join(dbDir, "sales.json");

function ensure() {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(dbFile)) writeFileSync(dbFile, "[]", "utf-8");
}
function readAll(): Sale[] {
  ensure();
  try { const p = JSON.parse(readFileSync(dbFile, "utf-8")); return Array.isArray(p) ? p : []; } catch { return []; }
}
function writeAll(items: Sale[]) { ensure(); writeFileSync(dbFile, JSON.stringify(items, null, 2), "utf-8"); }

@Controller("api/sales")
export class SalesController {
  @Get()
  list() {
    return readAll().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  @Post()
  create(@Body() body: any) {
    const itemsRaw = Array.isArray(body?.items) ? body.items : [];
    const items: SaleItem[] = itemsRaw.map((it: any) => ({
      name: String(it?.name || "").trim(),
      price: Number(it?.price),
      qty: Math.floor(Number(it?.qty)),
      category: String(it?.category || "").trim(),
    })).filter((it: SaleItem) => it.name && it.price > 0 && it.qty > 0);
    const total = items.reduce((s, it) => s + it.price * it.qty, 0);
    if (items.length === 0 || total <= 0) return { ok: false, message: "Invalid sale." };
    const sale: Sale = {
      id: `SALE-${Date.now()}`,
      type: "Walk-in",
      items,
      total,
      cashier: String(body?.cashier || "Cashier").trim() || "Cashier",
      status: "Completed",
      createdAt: new Date().toISOString(),
    };
    const all = readAll();
    all.push(sale);
    writeAll(all);
    return { ok: true, sale };
  }
}
