import { Controller, Get } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync } from "fs";
import { join } from "path";

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const dbFile = join(dbDir, "orders.json");

function readAll() {
  try {
    if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
    if (!existsSync(dbFile)) return [];
    const parsed = JSON.parse(readFileSync(dbFile, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

@Controller("api/orders")
export class OrdersController {
  @Get()
  list() {
    return readAll().sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }
}
