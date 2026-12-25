import { BadRequestException, Body, Controller, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { diskStorage } from "multer";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { extname, join } from "path";

type RiderApplication = {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  birthdate: string;
  age: number;
  address: string;
  vehicleType: string;
  licenseNumber: string;
  availability: string;
  message: string;
  licenseProofUrl: string;
  licenseProofFilename: string;
  status: "Pending" | "Reviewed" | "Approved" | "Rejected";
  createdAt: string;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const dbFile = join(dbDir, "rider_applications.json");
const uploadsDir = join(__dirname, "..", "..", "..", "..", "uploads");

const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxLicenseSize = 2 * 1024 * 1024; // 2MB

function ensure() {
  if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true });
  if (!existsSync(dbFile)) writeFileSync(dbFile, "[]", "utf-8");
  if (!existsSync(uploadsDir)) mkdirSync(uploadsDir, { recursive: true });
}

function readAll(): RiderApplication[] {
  ensure();
  try {
    const raw = readFileSync(dbFile, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RiderApplication[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: RiderApplication[]) {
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

function calcAge(birthdate: string): number {
  const d = new Date(birthdate);
  if (Number.isNaN(d.getTime())) return -1;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

@Controller("api/rider-applications")
export class RiderApplicationsController {
  @Post("upload-license")
  @UseInterceptors(
    FileInterceptor("file", {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          ensure();
          cb(null, uploadsDir);
        },
        filename: (_req, file, cb) => {
          const ext = (extname(file.originalname) || ".jpg").toLowerCase();
          const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
          cb(null, `rider-license-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`);
        },
      }),
      limits: { fileSize: maxLicenseSize },
      fileFilter: (_req, file, cb) => {
        if (!allowedImageTypes.has(file.mimetype)) {
          return cb(new BadRequestException("Driver's license image must be a JPG, PNG, or WEBP file."), false);
        }
        cb(null, true);
      },
    }),
  )
  uploadLicense(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException("Driver's license image is required.");
    }
    if (!allowedImageTypes.has(file.mimetype)) {
      throw new BadRequestException("Driver's license image must be a JPG, PNG, or WEBP file.");
    }
    if (file.size > maxLicenseSize) {
      throw new BadRequestException("Driver's license image is too large. Maximum size is 2MB.");
    }
    return {
      ok: true,
      filename: file.filename,
      url: `/uploads/${file.filename}`,
    };
  }

  @Post()
  create(@Body() body: any) {
    const firstName = clean(body?.firstName);
    const middleName = clean(body?.middleName);
    const lastName = clean(body?.lastName);
    const email = clean(body?.email).toLowerCase();
    const phone = clean(body?.phone);
    const birthdate = clean(body?.birthdate);
    const address = clean(body?.address);
    const vehicleType = clean(body?.vehicleType);
    const licenseNumber = clean(body?.licenseNumber);
    const availability = clean(body?.availability);
    const message = clean(body?.message);
    const licenseProofUrl = clean(body?.licenseProofUrl);
    const licenseProofFilename = clean(body?.licenseProofFilename);

    const firstErr = validateName(firstName, "First name", true);
    const middleErr = validateName(middleName, "Middle name", false);
    const lastErr = validateName(lastName, "Last name", true);
    const nameErr = firstErr || middleErr || lastErr;
    if (nameErr) throw new BadRequestException(nameErr);

    if (!email) throw new BadRequestException("Email is required.");
    if (email.length > 254) throw new BadRequestException("Email must be 254 characters or less.");
    if (/\s/.test(email)) throw new BadRequestException("Email cannot contain spaces.");
    if ((email.match(/@/g) || []).length !== 1) throw new BadRequestException("Email must contain exactly one @ symbol.");
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) {
      throw new BadRequestException("Please enter a valid email address.");
    }

    if (!/^09\d{9}$/.test(phone)) {
      throw new BadRequestException("Phone number must start with 09 and be exactly 11 digits.");
    }

    if (!birthdate) throw new BadRequestException("Birthdate is required.");
    const age = calcAge(birthdate);
    if (age < 0) throw new BadRequestException("Please enter a valid birthdate.");
    if (age < 18) throw new BadRequestException("Applicant must be at least 18 years old.");
    if (age > 60) throw new BadRequestException("Applicant must be 60 years old or below.");

    if (address.length < 10) throw new BadRequestException("Please enter your complete address.");
    if (address.length > 200) throw new BadRequestException("Address must be 200 characters or less.");

    const allowedVehicles = ["Motorcycle", "Bicycle", "Car"];
    if (!allowedVehicles.includes(vehicleType)) throw new BadRequestException("Please select a valid vehicle type.");

    if (!licenseNumber) throw new BadRequestException("License number is required.");
    if (!/^[A-Za-z0-9-]{5,20}$/.test(licenseNumber)) {
      throw new BadRequestException("License number must be 5-20 characters and contain only letters, numbers, or hyphens.");
    }

    const allowedAvailability = ["Full-time", "Part-time", "Weekends only"];
    if (!allowedAvailability.includes(availability)) throw new BadRequestException("Please select a valid availability.");

    if (message.length > 300) throw new BadRequestException("Message must be 300 characters or less.");

    if (!licenseProofUrl) throw new BadRequestException("Driver's license photo is required.");
    if (!/^\/uploads\/rider-license-[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(licenseProofUrl)) {
      throw new BadRequestException("Invalid driver's license photo. Please upload a valid image.");
    }
    const proofPath = join(uploadsDir, licenseProofUrl.replace("/uploads/", ""));
    if (!existsSync(proofPath)) {
      throw new BadRequestException("Driver's license photo was not found. Please upload it again.");
    }

    const all = readAll();
    const duplicate = all.find((a) => a.email === email || a.phone === phone);
    if (duplicate) {
      throw new BadRequestException("An application with this email or phone number already exists.");
    }

    const application: RiderApplication = {
      id: `RDR-${Date.now()}`,
      firstName,
      middleName,
      lastName,
      fullName: [firstName, middleName, lastName].filter(Boolean).join(" "),
      email,
      phone,
      birthdate,
      age,
      address,
      vehicleType,
      licenseNumber: licenseNumber.toUpperCase(),
      availability,
      message,
      licenseProofUrl,
      licenseProofFilename: licenseProofFilename || licenseProofUrl.replace("/uploads/", ""),
      status: "Pending",
      createdAt: new Date().toISOString(),
    };

    all.push(application);
    writeAll(all);
    return { ok: true, application: { id: application.id, fullName: application.fullName, status: application.status, createdAt: application.createdAt } };
  }
}
