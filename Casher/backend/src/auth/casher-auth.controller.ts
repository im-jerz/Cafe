import { BadRequestException, Body, Controller, Post, UnauthorizedException } from "@nestjs/common";
import { existsSync, readFileSync } from "fs";
import { join } from "path";

type CasherAccount = {
  id: string;
  name: string;
  username: string;
  password: string;
  role: string;
  status: "Active" | "Archived";
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const dbFile = join(dbDir, "casher_account.json");

function readAll(): CasherAccount[] {
  try {
    if (!existsSync(dbFile)) return [];
    const raw = readFileSync(dbFile, "utf-8").replace(/^\uFEFF/, "");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CasherAccount[]) : [];
  } catch {
    return [];
  }
}

@Controller("api/casher-auth")
export class CasherAuthController {
  @Post("login")
  login(@Body() body: any) {
    const username = String(body?.username ?? "").trim();
    const password = String(body?.password ?? "");

    if (!username || !password) {
      throw new BadRequestException("Username and password are required.");
    }

    const accounts = readAll();
    const account = accounts.find((a) => a.username === username && a.password === password);

    if (!account) {
      throw new UnauthorizedException("Invalid username or password.");
    }
    if (account.status !== "Active") {
      throw new UnauthorizedException("This casher account is archived and cannot be used.");
    }

    return {
      ok: true,
      account: {
        id: account.id,
        name: account.name,
        username: account.username,
        role: account.role,
        status: account.status,
      },
    };
  }
}
