import { Body, Controller, Get, Param, Patch } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

type Order = {
  id: string;
  status: string;
  assignedRiderId?: string;
  assignedRiderName?: string;
  assignedRiderPhone?: string;
  assignedAt?: string;
  [key: string]: any;
};

type RiderPresence = {
  riderId: string;
  name: string;
  phone: string;
  status: "online" | "offline";
  lastSeenAt: string;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const dbFile = join(dbDir, "orders.json");
const presenceFile = join(dbDir, "rider_presence.json");

function ensure(file: string) {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(file)) writeFileSync(file, "[]", "utf-8");
}

function readAll(): Order[] {
  ensure(dbFile);
  try {
    const raw = readFileSync(dbFile, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: Order[]) {
  ensure(dbFile);
  writeFileSync(dbFile, JSON.stringify(items, null, 2), "utf-8");
}

function readPresence(): RiderPresence[] {
  try {
    ensure(presenceFile);
    const p = JSON.parse(readFileSync(presenceFile, "utf-8"));
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

@Controller("api/orders")
export class OrdersController {
  @Get()
  list() {
    return readAll().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  @Patch(":id/status")
  updateStatus(@Param("id") id: string, @Body() body: { status?: string }) {
    // "Completed" is set by the rider (with delivery proof), not by the casher.
    const allowed = ["Pending", "Confirmed", "Out for Delivery"];
    const status = String(body?.status || "");
    const items = readAll();
    const idx = items.findIndex((o) => o.id === id);
    if (idx === -1) return { ok: false, message: "Order not found." };
    if (status === "Completed") {
      return { ok: false, message: "Only the rider can mark an order as completed with delivery proof." };
    }
    if (!allowed.includes(status)) return { ok: false, message: "Invalid status." };
    items[idx].status = status;
    writeAll(items);
    return { ok: true, order: items[idx] };
  }

  @Patch(":id/assign-rider")
  assignRider(@Param("id") id: string, @Body() body: { riderId?: string | null }) {
    const items = readAll();
    const idx = items.findIndex((o) => o.id === id);
    if (idx === -1) return { ok: false, message: "Order not found." };

    const riderId = body?.riderId ? String(body.riderId) : "";
    if (!riderId) {
      // Unassign
      delete items[idx].assignedRiderId;
      delete items[idx].assignedRiderName;
      delete items[idx].assignedRiderPhone;
      delete items[idx].assignedAt;
      writeAll(items);
      return { ok: true, order: items[idx] };
    }

    const presence = readPresence();
    const rider = presence.find((r) => r.riderId === riderId);
    if (!rider) return { ok: false, message: "Rider not found." };

    const last = Date.parse(rider.lastSeenAt || "");
    const fresh = rider.status === "online" && Number.isFinite(last) && Date.now() - last <= 90_000;
    if (!fresh) return { ok: false, message: "Selected rider is not online." };

    items[idx].assignedRiderId = rider.riderId;
    items[idx].assignedRiderName = rider.name;
    items[idx].assignedRiderPhone = rider.phone || "";
    items[idx].assignedAt = new Date().toISOString();
    // When a rider is assigned, move to Confirmed (ready/assigned) if still Pending.
    if (items[idx].status === "Pending") items[idx].status = "Confirmed";
    writeAll(items);
    return { ok: true, order: items[idx] };
  }
}
