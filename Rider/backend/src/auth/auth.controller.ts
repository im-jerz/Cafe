import { BadRequestException, Body, Controller, Get, Headers, HttpException, HttpStatus, Param, Post, UnauthorizedException } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { randomBytes, randomInt } from "crypto";

type RiderAccount = {
  id: string;
  applicationId?: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  status: string;
  createdAt: string;
};

type Session = { token: string; riderId: string; createdAt: string };

type RiderPresence = {
  riderId: string;
  name: string;
  email: string;
  phone: string;
  status: "online" | "offline";
  lastSeenAt: string;
  loggedInAt: string;
};

type Order = {
  id: string;
  status: string;
  assignedRiderId?: string;
  [key: string]: any;
};

type PasswordResetRecord = {
  id: string;
  riderId: string;
  email: string;
  token: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const ridersFile = join(dbDir, "riders.json");
const sessionsFile = join(dbDir, "rider_sessions.json");
const presenceFile = join(dbDir, "rider_presence.json");
const ordersFile = join(dbDir, "orders.json");
const resetsFile = join(dbDir, "rider_password_resets.json");

function ensure(file: string) {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(file)) writeFileSync(file, "[]", "utf-8");
}
function readJson<T>(file: string): T[] {
  try {
    ensure(file);
    const p = JSON.parse(readFileSync(file, "utf-8"));
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}
function writeJson(file: string, data: unknown[]) {
  ensure(file);
  writeFileSync(file, JSON.stringify(data, null, 2), "utf-8");
}

function sanitize(r: RiderAccount) {
  const { password: _pw, ...safe } = r;
  return safe;
}

function normalizeEmail(value: unknown) {
  return String(value ?? "").trim().toLowerCase();
}

function normalizePhone(value: unknown) {
  return String(value ?? "").replace(/[^\d+]/g, "").trim();
}

function isValidEmail(email: string) {
  // Basic, safe email check (not gmail-only). Keeps it simple for login/reset.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function upsertPresence(rider: RiderAccount, status: "online" | "offline") {
  const list = readJson<RiderPresence>(presenceFile);
  const now = new Date().toISOString();
  const idx = list.findIndex((p) => p.riderId === rider.id);
  const next: RiderPresence = {
    riderId: rider.id,
    name: rider.name,
    email: rider.email,
    phone: rider.phone || "",
    status,
    lastSeenAt: now,
    loggedInAt: status === "online" ? now : (idx >= 0 ? list[idx].loggedInAt : now),
  };
  if (idx >= 0) list[idx] = { ...list[idx], ...next };
  else list.push(next);
  writeJson(presenceFile, list);
  return next;
}

function getSessionRider(auth?: string) {
  const token = String(auth || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new UnauthorizedException("Missing token.");
  const sessions = readJson<Session>(sessionsFile);
  const session = sessions.find((s) => s.token === token);
  if (!session) throw new UnauthorizedException("Invalid session.");
  const riders = readJson<RiderAccount>(ridersFile);
  const rider = riders.find((r) => r.id === session.riderId);
  if (!rider) throw new UnauthorizedException("Rider not found.");
  return { token, rider, sessions };
}

const uploadsDir = join(__dirname, "..", "..", "..", "..", "uploads");
const ALLOWED_PROOF_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_PROOF_BYTES = 2 * 1024 * 1024; // 2MB

function saveDeliveryProofImage(dataUrlRaw: string): { filename: string; url: string } {
  const raw = String(dataUrlRaw || "").trim();
  const m = raw.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) {
    throw new BadRequestException("Proof image must be a JPG, PNG, or WEBP image.");
  }
  const mime = m[1].toLowerCase();
  const ext = ALLOWED_PROOF_MIME[mime];
  if (!ext) {
    throw new BadRequestException("Only JPG, PNG, or WEBP images are allowed.");
  }
  const base64 = m[2].replace(/\s+/g, "");
  let buf: Buffer;
  try {
    buf = Buffer.from(base64, "base64");
  } catch {
    throw new BadRequestException("Invalid proof image data.");
  }
  if (!buf || buf.length === 0) {
    throw new BadRequestException("Proof image is empty.");
  }
  if (buf.length > MAX_PROOF_BYTES) {
    throw new BadRequestException("Proof image is too large. Maximum size is 2MB.");
  }

  if (!existsSync(uploadsDir)) mkdirSync(uploadsDir, { recursive: true });
  const filename = `delivery-proof-${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  writeFileSync(join(uploadsDir, filename), buf);
  return { filename, url: `/uploads/${filename}` };
}

const COMMON_PASSWORDS = new Set([
  "password", "password1", "password123", "12345678", "123456789", "1234567890",
  "qwerty123", "qwertyui", "letmein1", "welcome1", "iloveyou", "admin123",
  "abc12345", "11111111", "00000000", "passw0rd", "p@ssword", "p@ssw0rd",
  "password!", "Password1", "Password123", "changeme", "qwerty12", "abcd1234",
]);

function validateNewPassword(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters long.";
  if (password.length > 128) return "Password must be at most 128 characters long.";
  if (!/[A-Z]/.test(password)) return "Password must include at least one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password must include at least one lowercase letter.";
  if (!/[0-9]/.test(password)) return "Password must include at least one number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Password must include at least one special character.";
  const normalized = password.toLowerCase();
  if (COMMON_PASSWORDS.has(normalized) || COMMON_PASSWORDS.has(password)) {
    return "Password is too common. Please choose a more secure password.";
  }
  return null;
}

// Simple in-memory rate limiter (per key). Good enough for this local app.
type RateEntry = { count: number; resetAt: number };
const rateMap = new Map<string, RateEntry>();

function checkRateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count += 1;
  if (entry.count > max) {
    const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    throw new HttpException(
      `Too many attempts. Please try again in ${retrySec} seconds.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

function clientKey(prefix: string, email: string, ipHint?: string) {
  return `${prefix}:${(ipHint || "local").slice(0, 80)}:${email.slice(0, 120)}`;
}

@Controller("api/rider/auth")
export class AuthController {
  @Post("login")
  login(@Body() body: any, @Headers("x-forwarded-for") xff?: string) {
    const email = normalizeEmail(body?.email);
    const password = String(body?.password ?? "");

    checkRateLimit(clientKey("login", email || "unknown", xff), 10, 10 * 60 * 1000);

    if (!email || !password) throw new BadRequestException("Email and password are required.");

    const riders = readJson<RiderAccount>(ridersFile);
    const rider = riders.find((r) => r.email.toLowerCase() === email && r.password === password);
    if (!rider) {
      // small extra delay-like penalty is not needed; rate limit covers brute force
      throw new UnauthorizedException("Invalid email or password.");
    }
    if (rider.status !== "Active") throw new UnauthorizedException("This rider account is not active.");

    const sessions = readJson<Session>(sessionsFile);
    const token = randomBytes(24).toString("hex");
    sessions.push({ token, riderId: rider.id, createdAt: new Date().toISOString() });
    writeJson(sessionsFile, sessions);

    // Mark rider as online so cashier can see and assign deliveries right away.
    const presence = upsertPresence(rider, "online");

    return { ok: true, token, rider: sanitize(rider), presence };
  }

  @Get("me")
  me(@Headers("authorization") auth?: string) {
    const { rider } = getSessionRider(auth);
    const presence = readJson<RiderPresence>(presenceFile).find((p) => p.riderId === rider.id) || null;
    return { ok: true, rider: sanitize(rider), presence };
  }

  @Post("heartbeat")
  heartbeat(@Headers("authorization") auth?: string) {
    const { rider } = getSessionRider(auth);
    const presence = upsertPresence(rider, "online");
    return { ok: true, presence };
  }

  @Get("my-orders")
  myOrders(@Headers("authorization") auth?: string) {
    const { rider } = getSessionRider(auth);
    const orders = readJson<Order>(ordersFile)
      .filter((o) => o.assignedRiderId === rider.id)
      .sort((a, b) => +new Date(b.createdAt || 0) - +new Date(a.createdAt || 0));
    return { ok: true, orders };
  }

  @Post("orders/:id/complete")
  completeOrder(
    @Headers("authorization") auth: string | undefined,
    @Param("id") id: string,
    @Body() body: any,
  ) {
    const { rider } = getSessionRider(auth);
    const orderId = String(id || "").trim();
    if (!orderId) throw new BadRequestException("Order ID is required.");

    // Accept 2 proof images (required). Keep backward compat with single proofImage.
    const rawImages = Array.isArray(body?.proofImages)
      ? body.proofImages
      : body?.proofImage
      ? [body.proofImage]
      : [];
    const proofImages = rawImages.map((x: any) => String(x ?? "").trim()).filter(Boolean);

    if (proofImages.length < 2) {
      throw new BadRequestException("Two delivery proof photos are required.");
    }
    if (proofImages.length > 2) {
      throw new BadRequestException("Only two delivery proof photos are allowed.");
    }

    const orders = readJson<Order>(ordersFile);
    const idx = orders.findIndex((o) => o.id === orderId);
    if (idx < 0) throw new BadRequestException("Order not found.");

    const order = orders[idx];
    if (order.assignedRiderId !== rider.id) {
      throw new UnauthorizedException("You are not assigned to this order.");
    }
    if (order.status === "Completed") {
      throw new BadRequestException("This order is already completed.");
    }
    if (order.status !== "Out for Delivery" && order.status !== "Confirmed") {
      throw new BadRequestException("This order is not ready to be marked as delivered.");
    }

    const savedProofs = proofImages.map((img: string) => saveDeliveryProofImage(img));

    orders[idx] = {
      ...order,
      status: "Completed",
      // Keep deliveryProof for backward compat (first image)
      deliveryProof: savedProofs[0].url,
      deliveryProofs: savedProofs.map((s) => s.url),
      deliveredAt: new Date().toISOString(),
      deliveredByRiderId: rider.id,
      deliveredByRiderName: rider.name,
    };
    writeJson(ordersFile, orders);

    return { ok: true, order: orders[idx] };
  }

  @Post("logout")
  logout(@Headers("authorization") auth?: string) {
    const token = String(auth || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return { ok: true };
    const sessions = readJson<Session>(sessionsFile);
    const session = sessions.find((s) => s.token === token);
    const remaining = sessions.filter((s) => s.token !== token);
    writeJson(sessionsFile, remaining);

    if (session) {
      const rider = readJson<RiderAccount>(ridersFile).find((r) => r.id === session.riderId);
      if (rider) upsertPresence(rider, "offline");
    }
    return { ok: true };
  }

  @Post("change-password")
  changePassword(@Headers("authorization") auth: string | undefined, @Body() body: any) {
    const { rider } = getSessionRider(auth);

    const currentPassword = String(body?.currentPassword ?? "");
    const newPassword = String(body?.newPassword ?? "");
    const confirmPassword = String(body?.confirmPassword ?? "");

    if (!currentPassword || !newPassword || !confirmPassword) {
      throw new BadRequestException("Current password, new password, and confirm password are required.");
    }

    if (currentPassword !== rider.password) {
      throw new BadRequestException("Current password is incorrect.");
    }

    const passwordError = validateNewPassword(newPassword);
    if (passwordError) {
      throw new BadRequestException(passwordError);
    }

    if (newPassword !== confirmPassword) {
      throw new BadRequestException("New password and confirm password do not match.");
    }

    if (newPassword === currentPassword) {
      throw new BadRequestException("New password must be different from the current password.");
    }

    const riders = readJson<RiderAccount>(ridersFile);
    const idx = riders.findIndex((r) => r.id === rider.id);
    if (idx < 0) throw new UnauthorizedException("Rider not found.");

    riders[idx] = { ...riders[idx], password: newPassword };
    writeJson(ridersFile, riders);

    return { ok: true, message: "Password changed successfully." };
  }

  // --- Forgot password (self-service) ---
  // Step 1: verify identity (email + phone must match an active rider) and issue a short-lived reset token.
  @Post("forgot-password/verify")
  verifyForgotPassword(@Body() body: any, @Headers("x-forwarded-for") xff?: string) {
    const email = normalizeEmail(body?.email);
    const phone = normalizePhone(body?.phone);

    checkRateLimit(clientKey("forgot-verify", email || "unknown", xff), 8, 10 * 60 * 1000);

    if (!email || !isValidEmail(email)) {
      throw new BadRequestException("Please enter a valid email address.");
    }
    if (!phone) {
      throw new BadRequestException("Phone number is required.");
    }

    const riders = readJson<RiderAccount>(ridersFile);
    const rider = riders.find((r) => normalizeEmail(r.email) === email && normalizePhone(r.phone) === phone);

    // Do not reveal whether the account exists beyond a generic failure.
    if (!rider || rider.status !== "Active") {
      throw new BadRequestException("The information provided does not match our records.");
    }

    const resets = readJson<PasswordResetRecord>(resetsFile);
    const now = new Date();
    const nowIso = now.toISOString();

    // Invalidate previous unused tokens for this rider.
    for (const rec of resets) {
      if (rec.riderId === rider.id && !rec.usedAt) {
        rec.usedAt = nowIso;
      }
    }

    const token = randomBytes(24).toString("hex");
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
    const record: PasswordResetRecord = {
      id: `rpr_${Date.now()}_${randomInt(1000, 9999)}`,
      riderId: rider.id,
      email: rider.email,
      token,
      createdAt: nowIso,
      expiresAt,
    };
    resets.push(record);
    writeJson(resetsFile, resets);

    return {
      ok: true,
      message: "Identity verified. You can now set a new password.",
      resetToken: token,
      expiresAt,
    };
  }

  // Step 2: reset the password using the verified reset token.
  @Post("forgot-password/reset")
  resetForgotPassword(@Body() body: any, @Headers("x-forwarded-for") xff?: string) {
    const resetToken = String(body?.resetToken ?? "").trim();
    const newPassword = String(body?.newPassword ?? "");
    const confirmPassword = String(body?.confirmPassword ?? "");

    checkRateLimit(clientKey("forgot-reset", resetToken || "unknown", xff), 10, 10 * 60 * 1000);

    if (!resetToken) {
      throw new BadRequestException("Reset token is missing. Please verify your identity again.");
    }
    if (!newPassword || !confirmPassword) {
      throw new BadRequestException("New password and confirm password are required.");
    }
    if (newPassword !== confirmPassword) {
      throw new BadRequestException("New password and confirm password do not match.");
    }

    const passwordError = validateNewPassword(newPassword);
    if (passwordError) {
      throw new BadRequestException(passwordError);
    }

    const resets = readJson<PasswordResetRecord>(resetsFile);
    const idx = resets.findIndex((r) => r.token === resetToken);
    if (idx < 0) {
      throw new BadRequestException("This reset request is invalid. Please verify your identity again.");
    }

    const record = resets[idx];
    if (record.usedAt) {
      throw new BadRequestException("This reset request has already been used. Please start again.");
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      throw new BadRequestException("This reset request has expired. Please start again.");
    }

    const riders = readJson<RiderAccount>(ridersFile);
    const riderIdx = riders.findIndex((r) => r.id === record.riderId);
    if (riderIdx < 0) {
      throw new BadRequestException("Rider account not found.");
    }
    if (riders[riderIdx].status !== "Active") {
      throw new BadRequestException("This rider account is not active.");
    }

    // Update password.
    riders[riderIdx] = { ...riders[riderIdx], password: newPassword };
    writeJson(ridersFile, riders);

    // Mark token used and invalidate any other unused tokens for this rider.
    const nowIso = new Date().toISOString();
    for (const rec of resets) {
      if (rec.riderId === record.riderId && !rec.usedAt) {
        rec.usedAt = nowIso;
      }
    }
    writeJson(resetsFile, resets);

    return { ok: true, message: "Password reset successfully. You can now sign in with your new password." };
  }
}
