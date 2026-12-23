import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

export type InventoryCategory = "Coffee Beans" | "Dairy" | "Syrups" | "Pastries" | "Packaging" | "Other";
export type InventoryUnit = "g" | "kg" | "ml" | "L" | "pcs" | "bottle" | "pack" | "bag";
export type MovementType = "Stock In" | "Stock Out" | "Adjustment";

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

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const inventoryFile = join(dbDir, "inventory.json");
const movementsFile = join(dbDir, "inventory_movements.json");

const CATEGORIES: InventoryCategory[] = ["Coffee Beans", "Dairy", "Syrups", "Pastries", "Packaging", "Other"];
const UNITS: InventoryUnit[] = ["g", "kg", "ml", "L", "pcs", "bottle", "pack", "bag"];

function ensureDb() {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(inventoryFile)) writeFileSync(inventoryFile, JSON.stringify(seedInventory(), null, 2), "utf-8");
  if (!existsSync(movementsFile)) writeFileSync(movementsFile, JSON.stringify(seedMovements(), null, 2), "utf-8");
}

function nowIso() { return new Date().toISOString(); }
function daysAgo(n: number) { return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString(); }

function seedInventory(): InventoryItem[] {
  const now = Date.now();
  const items: Array<Omit<InventoryItem, "id" | "createdAt" | "updatedAt">> = [
    { name: "Espresso Beans (House Blend)", category: "Coffee Beans", unit: "kg", stock: 8, reorderLevel: 3, unitCost: 850, supplier: "Benguet Roasters", notes: "Medium-dark roast, main espresso blend." },
    { name: "Fresh Milk", category: "Dairy", unit: "L", stock: 12, reorderLevel: 10, unitCost: 95, supplier: "Local Dairy Co.", notes: "Whole milk for lattes and cappuccinos." },
    { name: "Oat Milk", category: "Dairy", unit: "L", stock: 4, reorderLevel: 5, unitCost: 160, supplier: "Local Dairy Co.", notes: "Non-dairy alternative." },
    { name: "Vanilla Syrup", category: "Syrups", unit: "bottle", stock: 6, reorderLevel: 2, unitCost: 320, supplier: "Sweet Craft", notes: "750ml bottle." },
    { name: "Caramel Syrup", category: "Syrups", unit: "bottle", stock: 2, reorderLevel: 3, unitCost: 320, supplier: "Sweet Craft", notes: "750ml bottle." },
    { name: "Butter Croissant (Frozen)", category: "Pastries", unit: "pcs", stock: 18, reorderLevel: 12, unitCost: 45, supplier: "Morning Bake Supply", notes: "Bake daily." },
    { name: "Takeaway Cups (12oz)", category: "Packaging", unit: "pcs", stock: 120, reorderLevel: 80, unitCost: 6, supplier: "PackPro", notes: "With lids." },
    { name: "Brown Sugar", category: "Other", unit: "kg", stock: 3, reorderLevel: 2, unitCost: 75, supplier: "Market", notes: "For Spanish latte and pastries." },
  ];
  return items.map((it, i) => ({
    id: `inv-${i + 1}`,
    ...it,
    createdAt: new Date(now - (items.length - i) * 3600_000).toISOString(),
    updatedAt: new Date(now - (items.length - i) * 3600_000).toISOString(),
  }));
}

function seedMovements(): InventoryMovement[] {
  return [
    { id: "mv-1", itemId: "inv-1", itemName: "Espresso Beans (House Blend)", type: "Stock In", quantity: 10, reason: "Weekly delivery", stockBefore: 0, stockAfter: 10, createdAt: daysAgo(14) },
    { id: "mv-2", itemId: "inv-1", itemName: "Espresso Beans (House Blend)", type: "Stock Out", quantity: 0.5, reason: "Daily brewing", stockBefore: 10, stockAfter: 9.5, createdAt: daysAgo(12) },
    { id: "mv-3", itemId: "inv-1", itemName: "Espresso Beans (House Blend)", type: "Stock Out", quantity: 0.6, reason: "Daily brewing", stockBefore: 9.5, stockAfter: 8.9, createdAt: daysAgo(9) },
    { id: "mv-4", itemId: "inv-1", itemName: "Espresso Beans (House Blend)", type: "Stock Out", quantity: 0.4, reason: "Daily brewing", stockBefore: 8.9, stockAfter: 8.5, createdAt: daysAgo(6) },
    { id: "mv-5", itemId: "inv-1", itemName: "Espresso Beans (House Blend)", type: "Stock Out", quantity: 0.5, reason: "Daily brewing", stockBefore: 8.5, stockAfter: 8, createdAt: daysAgo(2) },
    { id: "mv-6", itemId: "inv-2", itemName: "Fresh Milk", type: "Stock In", quantity: 20, reason: "Delivery", stockBefore: 0, stockAfter: 20, createdAt: daysAgo(10) },
    { id: "mv-7", itemId: "inv-2", itemName: "Fresh Milk", type: "Stock Out", quantity: 2, reason: "Daily drinks", stockBefore: 20, stockAfter: 18, createdAt: daysAgo(8) },
    { id: "mv-8", itemId: "inv-2", itemName: "Fresh Milk", type: "Stock Out", quantity: 3, reason: "Daily drinks", stockBefore: 18, stockAfter: 15, createdAt: daysAgo(5) },
    { id: "mv-9", itemId: "inv-2", itemName: "Fresh Milk", type: "Stock Out", quantity: 3, reason: "Daily drinks", stockBefore: 15, stockAfter: 12, createdAt: daysAgo(1) },
    { id: "mv-10", itemId: "inv-3", itemName: "Oat Milk", type: "Stock In", quantity: 8, reason: "Delivery", stockBefore: 0, stockAfter: 8, createdAt: daysAgo(12) },
    { id: "mv-11", itemId: "inv-3", itemName: "Oat Milk", type: "Stock Out", quantity: 1, reason: "Daily drinks", stockBefore: 8, stockAfter: 7, createdAt: daysAgo(9) },
    { id: "mv-12", itemId: "inv-3", itemName: "Oat Milk", type: "Stock Out", quantity: 1, reason: "Daily drinks", stockBefore: 7, stockAfter: 6, createdAt: daysAgo(6) },
    { id: "mv-13", itemId: "inv-3", itemName: "Oat Milk", type: "Stock Out", quantity: 2, reason: "Weekend rush", stockBefore: 6, stockAfter: 4, createdAt: daysAgo(2) },
    { id: "mv-14", itemId: "inv-4", itemName: "Vanilla Syrup", type: "Stock In", quantity: 6, reason: "Restock", stockBefore: 0, stockAfter: 6, createdAt: daysAgo(14) },
    { id: "mv-15", itemId: "inv-4", itemName: "Vanilla Syrup", type: "Stock Out", quantity: 1, reason: "Used in drinks", stockBefore: 6, stockAfter: 5, createdAt: daysAgo(4) },
    { id: "mv-16", itemId: "inv-5", itemName: "Caramel Syrup", type: "Stock In", quantity: 6, reason: "Restock", stockBefore: 0, stockAfter: 6, createdAt: daysAgo(14) },
    { id: "mv-17", itemId: "inv-5", itemName: "Caramel Syrup", type: "Stock Out", quantity: 1, reason: "Used in drinks", stockBefore: 6, stockAfter: 5, createdAt: daysAgo(10) },
    { id: "mv-18", itemId: "inv-5", itemName: "Caramel Syrup", type: "Stock Out", quantity: 1, reason: "Used in drinks", stockBefore: 5, stockAfter: 4, createdAt: daysAgo(7) },
    { id: "mv-19", itemId: "inv-5", itemName: "Caramel Syrup", type: "Stock Out", quantity: 1, reason: "Used in drinks", stockBefore: 4, stockAfter: 3, createdAt: daysAgo(4) },
    { id: "mv-20", itemId: "inv-5", itemName: "Caramel Syrup", type: "Stock Out", quantity: 1, reason: "Used in drinks", stockBefore: 3, stockAfter: 2, createdAt: daysAgo(1) },
    { id: "mv-21", itemId: "inv-6", itemName: "Butter Croissant (Frozen)", type: "Stock In", quantity: 30, reason: "Delivery", stockBefore: 0, stockAfter: 30, createdAt: daysAgo(7) },
    { id: "mv-22", itemId: "inv-6", itemName: "Butter Croissant (Frozen)", type: "Stock Out", quantity: 4, reason: "Sold/baked", stockBefore: 30, stockAfter: 26, createdAt: daysAgo(5) },
    { id: "mv-23", itemId: "inv-6", itemName: "Butter Croissant (Frozen)", type: "Stock Out", quantity: 5, reason: "Sold/baked", stockBefore: 26, stockAfter: 21, createdAt: daysAgo(3) },
    { id: "mv-24", itemId: "inv-6", itemName: "Butter Croissant (Frozen)", type: "Stock Out", quantity: 3, reason: "Sold/baked", stockBefore: 21, stockAfter: 18, createdAt: daysAgo(1) },
    { id: "mv-25", itemId: "inv-7", itemName: "Takeaway Cups (12oz)", type: "Stock In", quantity: 200, reason: "Bulk order", stockBefore: 0, stockAfter: 200, createdAt: daysAgo(14) },
    { id: "mv-26", itemId: "inv-7", itemName: "Takeaway Cups (12oz)", type: "Stock Out", quantity: 30, reason: "Daily use", stockBefore: 200, stockAfter: 170, createdAt: daysAgo(10) },
    { id: "mv-27", itemId: "inv-7", itemName: "Takeaway Cups (12oz)", type: "Stock Out", quantity: 25, reason: "Daily use", stockBefore: 170, stockAfter: 145, createdAt: daysAgo(6) },
    { id: "mv-28", itemId: "inv-7", itemName: "Takeaway Cups (12oz)", type: "Stock Out", quantity: 25, reason: "Daily use", stockBefore: 145, stockAfter: 120, createdAt: daysAgo(2) },
    { id: "mv-29", itemId: "inv-8", itemName: "Brown Sugar", type: "Stock In", quantity: 5, reason: "Restock", stockBefore: 0, stockAfter: 5, createdAt: daysAgo(14) },
    { id: "mv-30", itemId: "inv-8", itemName: "Brown Sugar", type: "Stock Out", quantity: 1, reason: "Used in drinks", stockBefore: 5, stockAfter: 4, createdAt: daysAgo(8) },
    { id: "mv-31", itemId: "inv-8", itemName: "Brown Sugar", type: "Stock Out", quantity: 1, reason: "Used in drinks", stockBefore: 4, stockAfter: 3, createdAt: daysAgo(2) },
  ];
}

function readInventory(): InventoryItem[] {
  ensureDb();
  try {
    const parsed = JSON.parse(readFileSync(inventoryFile, "utf-8"));
    return Array.isArray(parsed) ? (parsed as InventoryItem[]) : seedInventory();
  } catch {
    const s = seedInventory();
    writeFileSync(inventoryFile, JSON.stringify(s, null, 2), "utf-8");
    return s;
  }
}

function writeInventory(items: InventoryItem[]) { ensureDb(); writeFileSync(inventoryFile, JSON.stringify(items, null, 2), "utf-8"); }
function readMovements(): InventoryMovement[] {
  ensureDb();
  try {
    const parsed = JSON.parse(readFileSync(movementsFile, "utf-8"));
    return Array.isArray(parsed) ? (parsed as InventoryMovement[]) : seedMovements();
  } catch {
    const s = seedMovements();
    writeFileSync(movementsFile, JSON.stringify(s, null, 2), "utf-8");
    return s;
  }
}
function writeMovements(items: InventoryMovement[]) { ensureDb(); writeFileSync(movementsFile, JSON.stringify(items, null, 2), "utf-8"); }
function num(value: unknown, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? n : fallback; }
function round2(n: number) { return Math.round(n * 100) / 100; }

function normalizeItem(body: Partial<InventoryItem>, existing?: InventoryItem): InventoryItem {
  const name = String(body.name ?? "").trim();
  const category = String(body.category ?? "").trim() as InventoryCategory;
  const unit = String(body.unit ?? "").trim() as InventoryUnit;
  const stock = round2(num(body.stock, existing?.stock ?? 0));
  const reorderLevel = round2(num(body.reorderLevel, existing?.reorderLevel ?? 0));
  const unitCost = round2(num(body.unitCost, existing?.unitCost ?? 0));
  const supplier = String(body.supplier ?? "").trim();
  const notes = String(body.notes ?? "").trim();

  if (!name) throw new BadRequestException("Item name is required.");
  if (name.length < 2) throw new BadRequestException("Item name must be at least 2 characters.");
  if (name.length > 60) throw new BadRequestException("Item name must be 60 characters or less.");
  if (!/^[A-Za-z0-9\s\-'()./&]+$/.test(name)) throw new BadRequestException("Item name contains invalid characters.");
  if (/\s{2,}/.test(name)) throw new BadRequestException("Item name must not contain multiple spaces.");
  if (!CATEGORIES.includes(category)) throw new BadRequestException("Please select a valid category.");
  if (!UNITS.includes(unit)) throw new BadRequestException("Please select a valid unit.");
  if (!Number.isFinite(stock) || stock < 0) throw new BadRequestException("Stock must be 0 or greater.");
  if (stock > 999999) throw new BadRequestException("Stock value is too large.");
  if (!Number.isFinite(reorderLevel) || reorderLevel < 0) throw new BadRequestException("Reorder level must be 0 or greater.");
  if (reorderLevel > 999999) throw new BadRequestException("Reorder level is too large.");
  if (!Number.isFinite(unitCost) || unitCost < 0) throw new BadRequestException("Unit cost must be 0 or greater.");
  if (unitCost > 999999) throw new BadRequestException("Unit cost is too large.");
  if (supplier.length > 60) throw new BadRequestException("Supplier name must be 60 characters or less.");
  if (notes.length > 200) throw new BadRequestException("Notes must be 200 characters or less.");

  return {
    id: existing?.id || String(body.id || `inv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    name,
    category,
    unit,
    stock,
    reorderLevel,
    unitCost,
    supplier,
    notes,
    createdAt: existing?.createdAt || String(body.createdAt || nowIso()),
    updatedAt: nowIso(),
  };
}

function computeStatus(item: InventoryItem) {
  if (item.stock <= 0) return "Out of Stock";
  if (item.stock <= item.reorderLevel) return "Low Stock";
  return "In Stock";
}
function decorate(item: InventoryItem) { return { ...item, status: computeStatus(item), stockValue: round2(item.stock * item.unitCost) }; }

@Controller("api/inventory")
export class InventoryController {
  @Get()
  list() { return readInventory().map(decorate); }

  @Get("movements")
  listMovements() { return readMovements().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)); }

  @Get("forecast")
  forecast() {
    const items = readInventory();
    const movements = readMovements();
    const now = Date.now();
    const windowDays = 14;
    const since = now - windowDays * 24 * 60 * 60 * 1000;

    const perItem = items.map((item) => {
      const itemMoves = movements.filter((m) => m.itemId === item.id).sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
      const outs = itemMoves.filter((m) => m.type === "Stock Out" && +new Date(m.createdAt) >= since);
      const usedInWindow = round2(outs.reduce((sum, m) => sum + m.quantity, 0));
      const avgDailyUsage = round2(usedInWindow / windowDays);
      const daysUntilStockout = avgDailyUsage > 0 ? round2(item.stock / avgDailyUsage) : null;
      const leadTimeDays = 3;
      const safetyDays = 2;
      const suggestedReorderQty = avgDailyUsage > 0
        ? Math.max(0, Math.ceil(avgDailyUsage * (leadTimeDays + safetyDays) - item.stock + item.reorderLevel))
        : (item.stock <= item.reorderLevel ? Math.ceil(item.reorderLevel * 1.5 || 1) : 0);

      const dailyUsage: Array<{ date: string; label: string; used: number }> = [];
      for (let d = 6; d >= 0; d--) {
        const dayStart = new Date(now - d * 24 * 60 * 60 * 1000);
        const key = dayStart.toISOString().slice(0, 10);
        const label = dayStart.toLocaleDateString("en-PH", { month: "short", day: "numeric" });
        const used = round2(itemMoves
          .filter((m) => m.type === "Stock Out" && m.createdAt.slice(0, 10) === key)
          .reduce((sum, m) => sum + m.quantity, 0));
        dailyUsage.push({ date: key, label, used });
      }

      let risk: "Critical" | "High" | "Medium" | "Low" = "Low";
      if (item.stock <= 0) risk = "Critical";
      else if (daysUntilStockout !== null && daysUntilStockout <= 2) risk = "Critical";
      else if (daysUntilStockout !== null && daysUntilStockout <= 5) risk = "High";
      else if (item.stock <= item.reorderLevel) risk = "Medium";

      return {
        itemId: item.id, name: item.name, category: item.category, unit: item.unit,
        stock: item.stock, reorderLevel: item.reorderLevel, avgDailyUsage, usedInWindow,
        windowDays, daysUntilStockout, suggestedReorderQty, risk, dailyUsage, status: computeStatus(item),
      };
    });

    const summary = {
      totalItems: items.length,
      outOfStock: items.filter((i) => computeStatus(i) === "Out of Stock").length,
      lowStock: items.filter((i) => computeStatus(i) === "Low Stock").length,
      healthy: items.filter((i) => computeStatus(i) === "In Stock").length,
      totalStockValue: round2(items.reduce((sum, i) => sum + i.stock * i.unitCost, 0)),
      atRisk: perItem.filter((p) => p.risk === "Critical" || p.risk === "High").length,
    };

    return { summary, items: perItem.sort((a, b) => {
      const rank: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
      return (rank[a.risk] - rank[b.risk]) || (a.daysUntilStockout ?? 9999) - (b.daysUntilStockout ?? 9999);
    }) };
  }

  @Post()
  create(@Body() body: Partial<InventoryItem>) {
    const items = readInventory();
    const item = normalizeItem({ ...body, createdAt: nowIso() });
    if (items.some((i) => i.name.toLowerCase() === item.name.toLowerCase())) {
      throw new BadRequestException("An inventory item with this name already exists.");
    }
    items.unshift(item);
    writeInventory(items);
    if (item.stock > 0) {
      const movements = readMovements();
      movements.unshift({
        id: `mv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        itemId: item.id, itemName: item.name, type: "Stock In", quantity: item.stock,
        reason: "Initial stock", stockBefore: 0, stockAfter: item.stock, createdAt: nowIso(),
      });
      writeMovements(movements);
    }
    return decorate(item);
  }

  @Put(":id")
  update(@Param("id") id: string, @Body() body: Partial<InventoryItem>) {
    const items = readInventory();
    const idx = items.findIndex((i) => i.id === id);
    if (idx === -1) throw new NotFoundException("Inventory item not found.");
    const updated = normalizeItem({ ...items[idx], ...body, id: items[idx].id, createdAt: items[idx].createdAt }, items[idx]);
    if (items.some((i) => i.id !== id && i.name.toLowerCase() === updated.name.toLowerCase())) {
      throw new BadRequestException("An inventory item with this name already exists.");
    }
    const before = items[idx].stock;
    items[idx] = updated;
    writeInventory(items);
    if (before !== updated.stock) {
      const movements = readMovements();
      const diff = round2(updated.stock - before);
      movements.unshift({
        id: `mv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        itemId: updated.id, itemName: updated.name, type: "Adjustment", quantity: Math.abs(diff),
        reason: diff > 0 ? "Manual stock adjustment (increase)" : "Manual stock adjustment (decrease)",
        stockBefore: before, stockAfter: updated.stock, createdAt: nowIso(),
      });
      writeMovements(movements);
    }
    return decorate(updated);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    const items = readInventory();
    const next = items.filter((i) => i.id !== id);
    if (next.length === items.length) throw new NotFoundException("Inventory item not found.");
    writeInventory(next);
    return { ok: true };
  }

  @Post("bulk-delete")
  bulkDelete(@Body() body: { ids?: string[] }) {
    const ids = Array.isArray(body?.ids) ? body.ids.map(String) : [];
    if (ids.length === 0) throw new BadRequestException("No items selected.");
    const items = readInventory();
    const next = items.filter((i) => !ids.includes(i.id));
    writeInventory(next);
    return { ok: true, deleted: items.length - next.length };
  }

  @Post(":id/move")
  move(@Param("id") id: string, @Body() body: { type?: MovementType; quantity?: number; reason?: string }) {
    const items = readInventory();
    const idx = items.findIndex((i) => i.id === id);
    if (idx === -1) throw new NotFoundException("Inventory item not found.");
    const type = body.type;
    if (type !== "Stock In" && type !== "Stock Out" && type !== "Adjustment") {
      throw new BadRequestException("Invalid movement type.");
    }
    const qty = round2(num(body.quantity));
    if (!Number.isFinite(qty) || qty <= 0) throw new BadRequestException("Quantity must be greater than 0.");
    if (qty > 999999) throw new BadRequestException("Quantity is too large.");
    const reason = String(body.reason ?? "").trim().slice(0, 120);
    if (reason.length > 120) throw new BadRequestException("Reason is too long.");
    const before = items[idx].stock;
    let after = before;
    if (type === "Stock In") after = round2(before + qty);
    if (type === "Stock Out") after = round2(before - qty);
    if (type === "Adjustment") after = round2(qty); // counted stock level
    if (after < 0) throw new BadRequestException("Stock out quantity exceeds current stock.");
    if (after > 999999) throw new BadRequestException("Resulting stock is too large.");

    items[idx] = { ...items[idx], stock: after, updatedAt: nowIso() };
    writeInventory(items);

    const movement: InventoryMovement = {
      id: `mv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      itemId: items[idx].id,
      itemName: items[idx].name,
      type,
      quantity: type === "Adjustment" ? round2(Math.abs(after - before)) : qty,
      reason: reason || (type === "Stock In" ? "Stock added" : type === "Stock Out" ? "Stock used" : "Stock counted"),
      stockBefore: before,
      stockAfter: after,
      createdAt: nowIso(),
    };
    const movements = readMovements();
    movements.unshift(movement);
    writeMovements(movements);
    return { item: decorate(items[idx]), movement };
  }
}
