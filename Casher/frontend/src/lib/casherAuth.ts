export const CASHER_USERNAME = "0x123";
export const CASHER_PASSWORD = "Cardo123@";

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

export function loginCasher(username: string, password: string): { ok: true } | { ok: false; reason: "locked" | "invalid"; retryAfterMs?: number } {
  const rate = readRate();
  const now = Date.now();

  if (rate.lockedUntil > now) {
    return { ok: false, reason: "locked", retryAfterMs: rate.lockedUntil - now };
  }

  // lock expired -> reset attempts
  const attempts = rate.lockedUntil > 0 && rate.lockedUntil <= now ? 0 : rate.attempts;

  if (username === CASHER_USERNAME && password === CASHER_PASSWORD) {
    localStorage.setItem(SESSION_KEY, "1");
    writeRate({ attempts: 0, lockedUntil: 0 });
    return { ok: true };
  }

  const nextAttempts = attempts + 1;
  if (nextAttempts >= MAX_ATTEMPTS) {
    const lockedUntil = now + LOCK_MS;
    writeRate({ attempts: nextAttempts, lockedUntil });
    return { ok: false, reason: "locked", retryAfterMs: LOCK_MS };
  }

  writeRate({ attempts: nextAttempts, lockedUntil: 0 });
  return { ok: false, reason: "invalid" };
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
