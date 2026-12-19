import { BadRequestException, Body, Controller, Get, Post } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

type OrderItem = { id: string; name: string; price: number; qty: number; category?: string };
type Order = {
  id: string;
  customerName: string;
  firstName: string;
  middleName: string;
  lastName: string;
  phone: string;
  address: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  downpayment: number;
  paymentRef: string;
  status: "Pending" | "Confirmed" | "Completed";
  createdAt: string;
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

function clean(v: unknown) {
  return String(v ?? "").trim();
}

function validateName(value: string, label: string, required: boolean): string | null {
  const v = value.trim();
  if (!required && !v) return null;
  if (required && !v) return `${label} is required.`;
  if (v.length <= 3) return `${label} must be more than 3 characters.`;
  if (v.length > 30) return `${label} must be 30 characters or less.`;
  if (/^\s/.test(value)) return `${label} cannot start with a space.`;
  if ((v.match(/ /g) || []).length > 1) return `${label} can contain only one space.`;
  if (/[0-9]/.test(v)) return `${label} cannot contain numbers.`;
  if (/[^A-Za-z'\. ]/.test(v)) return `${label} can only contain letters, a single quote, or a period.`;
  if ((v.match(/'/g) || []).length > 1) return `${label} can contain only one single quote.`;
  if ((v.match(/\./g) || []).length > 1) return `${label} can contain only one period.`;
  if (!/^[A-Z]/.test(v)) return `${label} must start with a capital letter.`;
  return null;
}

@Controller("api/orders")
export class OrdersController {
  @Get()
  list() {
    return readAll().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  @Post()
  create(@Body() body: any) {
    const firstName = clean(body?.firstName);
    const middleName = clean(body?.middleName);
    const lastName = clean(body?.lastName);
    const customerName = clean(body?.customerName) || [firstName, middleName, lastName].filter(Boolean).join(" ");
    const phone = clean(body?.phone);
    const address = clean(body?.address);
    const notes = clean(body?.notes);
    const paymentRef = clean(body?.paymentRef);
    const downpayment = Number(body?.downpayment);
    const itemsRaw = Array.isArray(body?.items) ? body.items : [];

    const firstErr = validateName(firstName, "First name", true);
    const middleErr = validateName(middleName, "Middle name", false);
    const lastErr = validateName(lastName, "Last name", true);
    const nameErr = firstErr || middleErr || lastErr;
    if (nameErr) throw new BadRequestException(nameErr);
    if (phone.length < 7) throw new BadRequestException("Phone number is required.");
    if (address.length < 10) throw new BadRequestException("Complete delivery address is required.");
    if (!paymentRef) throw new BadRequestException("Downpayment payment reference is required.");
    if (!Number.isFinite(downpayment) || downpayment <= 0) throw new BadRequestException("Downpayment amount is required.");

    const items: OrderItem[] = itemsRaw
      .map((it: any) => ({
        id: clean(it?.id),
        name: clean(it?.name),
        price: Number(it?.price),
        qty: Math.floor(Number(it?.qty)),
        category: clean(it?.category),
      }))
      .filter((it: OrderItem) => it.name && Number.isFinite(it.price) && it.price > 0 && Number.isFinite(it.qty) && it.qty > 0);

    if (items.length === 0) throw new BadRequestException("At least one order item is required.");

    const subtotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    const minDown = Math.ceil(subtotal * 0.5);
    if (downpayment < minDown) throw new BadRequestException(`Downpayment must be at least 50% of total (₱${minDown}).`);
    if (downpayment > subtotal) throw new BadRequestException("Downpayment cannot be greater than total.");

    const order: Order = {
      id: `ORD-${Date.now()}`,
      customerName,
      firstName,
      middleName,
      lastName,
      phone,
      address,
      notes,
      items,
      subtotal,
      downpayment,
      paymentRef,
      status: "Pending",
      createdAt: new Date().toISOString(),
    };

    const all = readAll();
    all.push(order);
    writeAll(all);
    return { ok: true, order };
  }
}

