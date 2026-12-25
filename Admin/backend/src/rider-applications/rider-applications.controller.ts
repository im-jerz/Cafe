import { BadRequestException, Controller, Get, NotFoundException, Param, Post } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { randomBytes } from "crypto";
import nodemailer from "nodemailer";

type RiderApplication = {
  id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  status?: string;
  hiredAt?: string;
  riderAccountId?: string;
  [key: string]: any;
};

type RiderAccount = {
  id: string;
  applicationId: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  status: "Active";
  createdAt: string;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const appsFile = join(dbDir, "rider_applications.json");
const ridersFile = join(dbDir, "riders.json");

function ensure(file: string) {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(file)) writeFileSync(file, "[]", "utf-8");
}

function readJson<T>(file: string): T[] {
  try {
    ensure(file);
    const parsed = JSON.parse(readFileSync(file, "utf-8"));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJson(file: string, data: unknown[]) {
  ensure(file);
  writeFileSync(file, JSON.stringify(data, null, 2), "utf-8");
}

function makePassword() {
  // Simple but readable temporary password.
  return `Hiraya${randomBytes(3).toString("hex")}!`;
}

async function sendHireEmail(to: string, name: string, password: string) {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || "no-reply@hirayacafe.local";
  const subject = "Hiraya Cafe Rider Application - Hired";
  const text = [
    `Hi ${name},`,
    "",
    "Congratulations! Your rider application has been approved.",
    "",
    "You can now log in to the Rider portal using these credentials:",
    `Email: ${to}`,
    `Password: ${password}`,
    "",
    "Please keep this information secure.",
    "",
    "Hiraya Cafe",
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1D2939">
      <h2 style="margin:0 0 12px">Hiraya Cafe Rider Application</h2>
      <p>Hi ${name},</p>
      <p>Congratulations! Your rider application has been approved.</p>
      <p>You can now log in to the Rider portal using these credentials:</p>
      <p><strong>Email:</strong> ${to}<br/><strong>Password:</strong> ${password}</p>
      <p>Please keep this information secure.</p>
      <p>Hiraya Cafe</p>
    </div>
  `;

  const hasSmtp = !!process.env.SMTP_HOST;
  let transporter;
  let usedEthereal = false;

  if (hasSmtp) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || "false") === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  } else {
    // Fallback for local/dev verification when no SMTP credentials are configured.
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    usedEthereal = true;
  }

  const info = await transporter.sendMail({ from, to, subject, text, html });
  const previewUrl = nodemailer.getTestMessageUrl(info) || null;
  return { messageId: info.messageId, previewUrl, usedEthereal };
}

@Controller("api/rider-applications")
export class RiderApplicationsController {
  @Get()
  list() {
    return readJson<RiderApplication>(appsFile).sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  @Post(":id/hire")
  async hire(@Param("id") id: string) {
    const apps = readJson<RiderApplication>(appsFile);
    const idx = apps.findIndex((a) => a.id === id);
    if (idx === -1) throw new NotFoundException("Rider application not found.");

    const app = apps[idx];
    if (app.status === "Hired") {
      throw new BadRequestException("This applicant is already hired.");
    }
    if (app.status === "Rejected") {
      throw new BadRequestException("This applicant is already rejected.");
    }

    const email = String(app.email || "").trim().toLowerCase();
    if (!email) throw new BadRequestException("Applicant email is missing.");

    const riders = readJson<RiderAccount>(ridersFile);
    const existing = riders.find((r) => r.email.toLowerCase() === email);
    const password = makePassword();

    let rider: RiderAccount;
    if (existing) {
      existing.password = password;
      existing.name = app.fullName || `${app.firstName} ${app.lastName}`.trim();
      existing.phone = app.phone || existing.phone;
      existing.applicationId = app.id;
      existing.status = "Active";
      rider = existing;
    } else {
      rider = {
        id: `RIDER-${Date.now()}`,
        applicationId: app.id,
        name: app.fullName || `${app.firstName} ${app.lastName}`.trim(),
        email,
        phone: String(app.phone || ""),
        password,
        status: "Active",
        createdAt: new Date().toISOString(),
      };
      riders.push(rider);
    }

    let mail: { messageId: string; previewUrl: string | null; usedEthereal: boolean };
    try {
      mail = await sendHireEmail(email, rider.name, password);
    } catch (err) {
      throw new BadRequestException(
        `Rider account was not created because email could not be sent. ${err instanceof Error ? err.message : "SMTP error."}`,
      );
    }

    writeJson(ridersFile, riders);
    apps[idx] = { ...app, status: "Hired", hiredAt: new Date().toISOString(), riderAccountId: rider.id };
    writeJson(appsFile, apps);

    return {
      ok: true,
      message: "Rider hired and credentials email sent.",
      application: apps[idx],
      rider: { id: rider.id, email: rider.email, name: rider.name },
      email: { sent: true, to: email, previewUrl: mail.previewUrl, usedEthereal: mail.usedEthereal },
    };
  }

  @Post(":id/reject")
  reject(@Param("id") id: string) {
    const apps = readJson<RiderApplication>(appsFile);
    const idx = apps.findIndex((a) => a.id === id);
    if (idx === -1) throw new NotFoundException("Rider application not found.");
    const app = apps[idx];
    if (app.status === "Hired") throw new BadRequestException("This applicant is already hired.");
    if (app.status === "Rejected") throw new BadRequestException("This applicant is already rejected.");

    apps[idx] = { ...app, status: "Rejected", rejectedAt: new Date().toISOString() };
    writeJson(appsFile, apps);
    return { ok: true, message: "Rider application rejected.", application: apps[idx] };
  }
}
