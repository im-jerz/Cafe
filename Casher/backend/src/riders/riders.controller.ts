import { Controller, Get } from "@nestjs/common";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

type RiderPresence = {
  riderId: string;
  name: string;
  email: string;
  phone: string;
  status: "online" | "offline";
  lastSeenAt: string;
  loggedInAt: string;
};

const dbDir = join(__dirname, "..", "..", "..", "..", "database");
const presenceFile = join(dbDir, "rider_presence.json");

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

@Controller("api/riders")
export class RidersController {
  @Get()
  list() {
    const list = readJson<RiderPresence>(presenceFile);
    const now = Date.now();
    // Consider a rider online only if they have a recent heartbeat (90s).
    // This prevents stale "online" riders from lingering after crashes.
    const normalized = list.map((r) => {
      const last = Date.parse(r.lastSeenAt || "");
      const fresh = Number.isFinite(last) && now - last <= 90_000;
      const status: "online" | "offline" = r.status === "online" && fresh ? "online" : "offline";
      return { ...r, status };
    });

    // Persist normalized statuses so other readers see the same state.
    const changed = normalized.some((r, i) => r.status !== list[i]?.status);
    if (changed) writeJson(presenceFile, normalized);

    return normalized.sort((a, b) => {
      if (a.status !== b.status) return a.status === "online" ? -1 : 1;
      return +new Date(b.lastSeenAt || 0) - +new Date(a.lastSeenAt || 0);
    });
  }
}
