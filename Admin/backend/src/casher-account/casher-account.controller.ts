import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Put } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

type CasherAccount = {
  id: string;
  name: string;
  username: string;
  password: string;
  role: string;
  status: "Active" | "Archived";
  createdAt: string;
  updatedAt: string;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const dbFile = join(dbDir, "casher_account.json");

function ensure() {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(dbFile)) writeFileSync(dbFile, "[]", "utf-8");
}

function readAll(): CasherAccount[] {
  try {
    ensure();
    const raw = readFileSync(dbFile, "utf-8").replace(/^\uFEFF/, "");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CasherAccount[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: CasherAccount[]) {
  ensure();
  writeFileSync(dbFile, JSON.stringify(items, null, 2), "utf-8");
}

function clean(value: unknown) {
  return String(value ?? "").trim();
}

function isCommonPassword(pw: string) {
  const common = new Set([
    "password", "password1", "password123", "12345678", "123456789", "qwerty123",
    "admin123", "iloveyou", "welcome1", "letmein1", "abc12345",
  ]);
  return common.has(pw.toLowerCase());
}

function validateAccount(input: any, existing: CasherAccount[], currentId?: string) {
  const name = clean(input?.name);
  const username = clean(input?.username);
  const password = String(input?.password ?? "");
  const role = clean(input?.role) || "Cashier";

  const errors: Record<string, string> = {};

  if (!name) errors.name = "Name is required.";
  else if (name.length < 2) errors.name = "Name must be at least 2 characters.";
  else if (name.length > 60) errors.name = "Name must be at most 60 characters.";

  if (!username) errors.username = "Username is required.";
  else if (username.length < 3) errors.username = "Username must be at least 3 characters.";
  else if (username.length > 30) errors.username = "Username must be at most 30 characters.";
  else if (/\s/.test(username)) errors.username = "Username must not contain spaces.";
  else if (!/^[A-Za-z0-9._@-]+$/.test(username)) errors.username = "Username contains invalid characters.";

  if (!password) errors.password = "Password is required.";
  else if (password.length < 8) errors.password = "Password must be at least 8 characters.";
  else if (password.length > 64) errors.password = "Password must be at most 64 characters.";
  else if (!/[A-Z]/.test(password)) errors.password = "Password must include a capital letter.";
  else if (!/[a-z]/.test(password)) errors.password = "Password must include a small letter.";
  else if (!/[0-9]/.test(password)) errors.password = "Password must include a number.";
  else if (!/[^A-Za-z0-9]/.test(password)) errors.password = "Password must include a special character.";
  else if (isCommonPassword(password)) errors.password = "Password is too common.";

  const duplicate = existing.find(
    (a) => a.id !== currentId && a.username.toLowerCase() === username.toLowerCase()
  );
  if (!errors.username && duplicate) errors.username = "Username is already used.";

  return { errors, value: { name, username, password, role } };
}

function id() {
  return `CASHER-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

@Controller("api/casher-account")
export class CasherAccountController {
  @Get()
  list() {
    return readAll().sort((a, b) => +new Date(b.createdAt || 0) - +new Date(a.createdAt || 0));
  }

  @Post()
  create(@Body() body: any) {
    const items = readAll();
    const { errors, value } = validateAccount(body, items);
    if (Object.keys(errors).length > 0) {
      throw new BadRequestException({ message: "Validation failed.", errors });
    }
    const now = new Date().toISOString();
    const account: CasherAccount = {
      id: id(),
      ...value,
      status: "Active",
      createdAt: now,
      updatedAt: now,
    };
    items.push(account);
    writeAll(items);
    return { ok: true, account };
  }

  @Put(":id")
  update(@Param("id") accountId: string, @Body() body: any) {
    const items = readAll();
    const idx = items.findIndex((a) => a.id === accountId);
    if (idx === -1) throw new BadRequestException("Account not found.");
    const { errors, value } = validateAccount(body, items, accountId);
    if (Object.keys(errors).length > 0) {
      throw new BadRequestException({ message: "Validation failed.", errors });
    }
    items[idx] = { ...items[idx], ...value, updatedAt: new Date().toISOString() };
    writeAll(items);
    return { ok: true, account: items[idx] };
  }

  @Patch(":id/archive")
  archive(@Param("id") accountId: string) {
    const items = readAll();
    const idx = items.findIndex((a) => a.id === accountId);
    if (idx === -1) throw new BadRequestException("Account not found.");
    items[idx].status = "Archived";
    items[idx].updatedAt = new Date().toISOString();
    writeAll(items);
    return { ok: true, account: items[idx] };
  }

  @Patch(":id/restore")
  restore(@Param("id") accountId: string) {
    const items = readAll();
    const idx = items.findIndex((a) => a.id === accountId);
    if (idx === -1) throw new BadRequestException("Account not found.");
    items[idx].status = "Active";
    items[idx].updatedAt = new Date().toISOString();
    writeAll(items);
    return { ok: true, account: items[idx] };
  }

  @Delete(":id")
  remove(@Param("id") accountId: string) {
    const items = readAll();
    const idx = items.findIndex((a) => a.id === accountId);
    if (idx === -1) throw new BadRequestException("Account not found.");
    if (items[idx].status !== "Archived") {
      throw new BadRequestException("Only archived accounts can be deleted.");
    }
    const [deleted] = items.splice(idx, 1);
    writeAll(items);
    return { ok: true, account: deleted };
  }
}
