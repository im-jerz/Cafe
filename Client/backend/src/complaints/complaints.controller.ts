import { BadRequestException, Body, Controller, HttpException, HttpStatus, Post } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

type Complaint = {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: "New" | "Reviewed" | "Resolved";
  createdAt: string;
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
  if (/[^A-Za-z'. ]/.test(v)) return `${label} can only contain letters, a single quote, or a period.`;
  if ((v.match(/'/g) || []).length > 1) return `${label} can contain only one single quote.`;
  if ((v.match(/\./g) || []).length > 1) return `${label} can contain only one period.`;
  if (!/^[A-Z]/.test(v)) return `${label} must start with a capital letter.`;
  return null;
}

// Simple in-memory rate limiter.
type RateEntry = { count: number; resetAt: number };
const rateMap = new Map<string, RateEntry>();
function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count += 1;
  if (entry.count > max) {
    const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    throw new HttpException(`Too many attempts. Please try again in ${retrySec} seconds.`, HttpStatus.TOO_MANY_REQUESTS);
  }
}

@Controller("api/complaints")
export class ComplaintsController {
  @Post()
  create(@Body() body: any) {
    const firstName = clean(body?.firstName);
    const middleName = clean(body?.middleName);
    const lastName = clean(body?.lastName);
    const email = clean(body?.email).toLowerCase();
    const phone = clean(body?.phone);
    const subject = clean(body?.subject);
    const message = clean(body?.message);

    rateLimit(`complaint:${email || "unknown"}`, 5, 10 * 60 * 1000);

    const firstErr = validateName(firstName, "First name", true);
    if (firstErr) throw new BadRequestException(firstErr);
    const middleErr = validateName(middleName, "Middle name", false);
    if (middleErr) throw new BadRequestException(middleErr);
    const lastErr = validateName(lastName, "Last name", true);
    if (lastErr) throw new BadRequestException(lastErr);

    if (!email) throw new BadRequestException("Email is required.");
    if (email.length > 254) throw new BadRequestException("Email must be 254 characters or less.");
    if (/\s/.test(email)) throw new BadRequestException("Email cannot contain spaces.");
    if ((email.match(/@/g) || []).length !== 1) throw new BadRequestException("Email must contain exactly one @ symbol.");
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) {
      throw new BadRequestException("Please enter a valid email address.");
    }

    if (phone && !/^09\d{9}$/.test(phone)) {
      throw new BadRequestException("Phone number must start with 09 and be exactly 11 digits.");
    }

    if (!subject) throw new BadRequestException("Subject is required.");
    if (subject.length < 4) throw new BadRequestException("Subject must be at least 4 characters.");
    if (subject.length > 80) throw new BadRequestException("Subject must be 80 characters or less.");

    if (!message) throw new BadRequestException("Message is required.");
    if (message.length < 10) throw new BadRequestException("Message must be at least 10 characters.");
    if (message.length > 1000) throw new BadRequestException("Message must be 1000 characters or less.");

    const all = readAll();
    const complaint: Complaint = {
      id: `CMP-${Date.now()}`,
      firstName,
      middleName,
      lastName,
      fullName: [firstName, middleName, lastName].filter(Boolean).join(" "),
      email,
      phone,
      subject,
      message,
      status: "New",
      createdAt: new Date().toISOString(),
    };

    all.push(complaint);
    writeAll(all);

    return { ok: true, complaint: { id: complaint.id, status: complaint.status, createdAt: complaint.createdAt } };
  }
}
