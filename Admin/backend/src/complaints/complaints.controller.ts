import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

type Complaint = {
  id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  fullName: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: "New" | "Reviewed" | "Resolved";
  createdAt: string;
  updatedAt?: string;
  adminNote?: string;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const dbFile = join(dbDir, "complaints.json");

function ensure() {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(dbFile)) writeFileSync(dbFile, "[]", "utf-8");
}

function readAll(): Complaint[] {
  ensure();
  try {
    const raw = readFileSync(dbFile, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Complaint[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: Complaint[]) {
  ensure();
  writeFileSync(dbFile, JSON.stringify(items, null, 2), "utf-8");
}

@Controller("api/complaints")
export class ComplaintsController {
  @Get()
  list() {
    return readAll().sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  @Patch(":id/status")
  updateStatus(@Param("id") id: string, @Body() body: any) {
    const status = String(body?.status ?? "").trim();
    const allowed = ["New", "Reviewed", "Resolved"];
    if (!allowed.includes(status)) {
      throw new BadRequestException("Invalid status.");
    }

    const all = readAll();
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) throw new NotFoundException("Complaint not found.");

    const adminNote = typeof body?.adminNote === "string" ? body.adminNote.trim().slice(0, 300) : all[idx].adminNote;
    all[idx] = { ...all[idx], status: status as Complaint["status"], adminNote, updatedAt: new Date().toISOString() };
    writeAll(all);
    return { ok: true, complaint: all[idx] };
  }
}
