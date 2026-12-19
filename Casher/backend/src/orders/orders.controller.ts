import { Body, Controller, Get, Param, Patch } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

type Order = {
  id: string;
  status: string;
  [key: string]: any;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const dbFile = join(dbDir, "orders.json");

function ensure() {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(dbFile)) writeFileSync(dbFile, "[]", "utf-8");
}

function readAll(): Order[] {
  ensure();
  try {
    const raw = readFileSync(dbFile, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: Order[]) {
  ensure();
  writeFileSync(dbFile, JSON.stringify(items, null, 2), "utf-8");
}

@Controller("api/orders")
export class OrdersController {
  @Get()
  list() {
    return readAll().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  @Patch(":id/status")
  updateStatus(@Param("id") id: string, @Body() body: { status?: string }) {
    const allowed = ["Pending", "Confirmed", "Completed"];
    const status = String(body?.status || "");
    const items = readAll();
    const idx = items.findIndex((o) => o.id === id);
    if (idx === -1) return { ok: false, message: "Order not found." };
    if (!allowed.includes(status)) return { ok: false, message: "Invalid status." };
    items[idx].status = status;
    writeAll(items);
    return { ok: true, order: items[idx] };
  }
}
