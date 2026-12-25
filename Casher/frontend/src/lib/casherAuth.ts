export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3003";

const SESSION_KEY = "hiraya_casher_session";
const RATE_KEY = "hiraya_casher_login_rate";

const MAX_ATTEMPTS = 5;
const LOCK_MS = 60_000;

type RateState = {
  attempts: number;
  lockedUntil: number;
};

function readRate(): RateState {
  try {
    const raw = localStorage.getItem(RATE_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<RateState>;
    return {
      attempts: typeof parsed.attempts === "number" ? parsed.attempts : 0,
      lockedUntil: typeof parsed.lockedUntil === "number" ? parsed.lockedUntil : 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function writeRate(state: RateState) {
  localStorage.setItem(RATE_KEY, JSON.stringify(state));
}

export function isCasherLoggedIn(): boolean {
  return localStorage.getItem(SESSION_KEY) === "1";
}

function markSuccess() {
  localStorage.setItem(SESSION_KEY, "1");
  writeRate({ attempts: 0, lockedUntil: 0 });
}

function markFailure() {
  const rate = readRate();
  const now = Date.now();
  const attempts = rate.lockedUntil > 0 && rate.lockedUntil <= now ? 0 : rate.attempts;
  const nextAttempts = attempts + 1;
  if (nextAttempts >= MAX_ATTEMPTS) {
    const lockedUntil = now + LOCK_MS;
    writeRate({ attempts: nextAttempts, lockedUntil });
    return { locked: true as const, retryAfterMs: LOCK_MS };
  }
  writeRate({ attempts: nextAttempts, lockedUntil: 0 });
  return { locked: false as const, retryAfterMs: 0 };
}

export async function loginCasher(
  username: string,
  password: string
): Promise<{ ok: true } | { ok: false; reason: "locked" | "invalid" | "error"; retryAfterMs?: number; message?: string }> {
  const rate = readRate();
  const now = Date.now();

  if (rate.lockedUntil > now) {
    return { ok: false, reason: "locked", retryAfterMs: rate.lockedUntil - now };
  }

  try {
    const res = await fetch(`${API_BASE}/api/casher-auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => null);

    if (res.ok && data?.ok) {
      markSuccess();
      return { ok: true };
    }

    const failure = markFailure();
    const message = (data && (data.message || data.error)) || "The username or password you entered is incorrect.";
    if (failure.locked) return { ok: false, reason: "locked", retryAfterMs: failure.retryAfterMs, message };
    return { ok: false, reason: "invalid", message };
  } catch {
    // Network/server error: do not count as credential failure, but report error.
    return { ok: false, reason: "error", message: "Could not connect to the server. Please try again." };
  }
}

export function getLoginLockRemainingMs(): number {
  const rate = readRate();
  const remaining = rate.lockedUntil - Date.now();
  if (remaining <= 0) {
    // clean up expired lock but keep attempts reset
    if (rate.lockedUntil > 0) writeRate({ attempts: 0, lockedUntil: 0 });
    return 0;
  }
  return remaining;
}

export function logoutCasher() {
  localStorage.removeItem(SESSION_KEY);
}
