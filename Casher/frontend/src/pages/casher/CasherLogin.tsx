import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ToastViewport, useToast } from "../../components/ui/Toast";
import { getLoginLockRemainingMs, isCasherLoggedIn, loginCasher } from "../../lib/casherAuth";

const DRAFT_KEY = "hiraya_casher_login_draft";
const DRAFT_TTL_MS = 30 * 60 * 1000;

type Draft = { username: string; savedAt: number };

function readDraft(): string {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw) as Partial<Draft>;
    if (typeof parsed.username !== "string" || typeof parsed.savedAt !== "number") return "";
    if (Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
      localStorage.removeItem(DRAFT_KEY);
      return "";
    }
    return parsed.username;
  } catch {
    return "";
  }
}

function saveDraft(username: string) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ username, savedAt: Date.now() } satisfies Draft));
}

function clearDraft() {
  localStorage.removeItem(DRAFT_KEY);
}

export function CasherLogin() {
  const navigate = useNavigate();
  const { toasts, show, remove } = useToast();
  const [username, setUsername] = useState(() => readDraft());
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldError, setFieldError] = useState<{ username: boolean; password: boolean }>({ username: false, password: false });
  const [submitting, setSubmitting] = useState(false);
  const [lockRemainingMs, setLockRemainingMs] = useState(() => getLoginLockRemainingMs());

  const loggedIn = isCasherLoggedIn();

  useEffect(() => {
    if (lockRemainingMs <= 0) return;
    const t = window.setInterval(() => {
      const remaining = getLoginLockRemainingMs();
      setLockRemainingMs(remaining);
      if (remaining <= 0) window.clearInterval(t);
    }, 500);
    return () => window.clearInterval(t);
  }, [lockRemainingMs]);

  // auto-save username draft (never store password)
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (username) saveDraft(username);
      else clearDraft();
    }, 400);
    return () => window.clearTimeout(t);
  }, [username]);

  const lockSeconds = useMemo(() => Math.ceil(lockRemainingMs / 1000), [lockRemainingMs]);

  if (loggedIn) {
    return <Navigate to="/pos" replace />;
  }

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    const remaining = getLoginLockRemainingMs();
    if (remaining > 0) {
      setLockRemainingMs(remaining);
      setFieldError({ username: true, password: true });
      show("error", `Too many failed attempts. Please try again in ${Math.ceil(remaining / 1000)} seconds.`);
      return;
    }

    setSubmitting(true);
    const result = await loginCasher(username.trim(), password);

    if (result.ok) {
      clearDraft();
      show("success", "Login successful. Welcome back.");
      window.setTimeout(() => navigate("/pos", { replace: true }), 350);
      return;
    }

    setFieldError({ username: true, password: true });
    if (result.reason === "locked") {
      const ms = result.retryAfterMs ?? getLoginLockRemainingMs();
      setLockRemainingMs(ms);
      show("error", `Too many failed attempts. Please try again in ${Math.ceil(ms / 1000)} seconds.`);
    } else if (result.reason === "error") {
      show("error", result.message || "Could not connect to the server. Please try again.");
    } else {
      show("error", result.message || "The username or password you entered is incorrect.");
    }
    setSubmitting(false);
  };

  const inputBase =
    "w-full rounded-none border bg-white/70 px-4 py-3.5 font-body text-[15px] text-espresso outline-none transition-all duration-300 placeholder:text-bark/35 focus:border-bark focus:bg-white";
  const inputError = "border-[#D86A5A] bg-[#FFF8F7] text-[#8F3D2E]";
  const inputOk = "border-line";

  return (
    <div className="min-h-screen bg-[#F7F7F4] text-espresso font-body">
      <ToastViewport toasts={toasts} onClose={remove} />

      <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
        <div className="relative hidden lg:block overflow-hidden">
          <img
            src="https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1400&q=80"
            alt="Barista preparing coffee at a cafe counter"
            className="absolute inset-0 h-full w-full object-cover"
            fetchPriority="high"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-espresso/75 via-espresso/35 to-espresso/20" />
          <div className="relative z-10 flex h-full flex-col justify-between p-12">
            <a href="/" className="inline-flex flex-col items-start text-cream/95">
              <span className="font-display text-[34px] leading-none">Hiraya</span>
              <span className="mt-2 text-[10px] tracking-[0.32em] uppercase text-cream/70">Café</span>
            </a>
            <div className="max-w-[440px]">
              <p className="font-body text-[11px] tracking-[0.32em] uppercase text-cream/70 mb-5">Casher Portal</p>
              <h1 className="font-display text-[58px] leading-[0.95] tracking-[-0.02em] text-cream">
                A good day
                <span className="block italic text-[#E8D6C0]">starts here.</span>
              </h1>
              <p className="mt-6 font-body text-[16px] leading-[1.9] text-cream/78">
                Sign in to manage orders and keep the coffee flowing.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center px-6 py-12 md:px-12">
          <div className="w-full max-w-[460px]">
            <div className="lg:hidden mb-10">
              <a href="/" className="inline-flex flex-col items-start">
                <span className="font-display text-[34px] leading-none text-espresso">Hiraya</span>
                <span className="mt-2 text-[10px] tracking-[0.32em] uppercase text-bark/60">Café</span>
              </a>
            </div>

            <p className="font-body text-[11px] tracking-[0.3em] uppercase text-clay mb-4">Casher Login</p>
            <h2 className="font-display text-[clamp(36px,5vw,54px)] leading-[1.02] tracking-[-0.02em] text-espresso">
              Welcome back.
            </h2>
            <p className="mt-4 font-body text-[15px] leading-[1.85] text-bark/75 max-w-[360px]">
              Enter your account details to access the point of sale.
            </p>

            <form onSubmit={onSubmit} className="mt-10 space-y-6" noValidate>
              <div>
                <label htmlFor="username" className="mb-2 block font-body text-[12px] tracking-[0.14em] uppercase text-bark/75">
                  Username
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (fieldError.username || fieldError.password) setFieldError({ username: false, password: false });
                  }}
                  className={`${inputBase} ${fieldError.username ? inputError : inputOk}`}
                  aria-invalid={fieldError.username}
                />
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block font-body text-[12px] tracking-[0.14em] uppercase text-bark/75">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldError.username || fieldError.password) setFieldError({ username: false, password: false });
                    }}
                    className={`${inputBase} pr-12 ${fieldError.password ? inputError : inputOk}`}
                    aria-invalid={fieldError.password}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-bark/55 transition-colors duration-200 hover:text-espresso"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? (
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M3 3l18 18" />
                        <path d="M10.58 10.58a2 2 0 102.83 2.83" />
                        <path d="M9.88 5.09A9.77 9.77 0 0112 4.86c5 0 9.27 3.11 11 7.14a11.83 11.83 0 01-4.13 5.19M6.61 6.61A11.82 11.82 0 001 12c1.73 4.03 6 7.14 11 7.14 1.68 0 3.28-.35 4.72-.99" />
                      </svg>
                    ) : (
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M2 12s3.64-7 10-7 10 7 10 7-3.64 7-10 7-10-7-10-7z" />
                        <circle cx="12" cy="12" r="2.7" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {lockRemainingMs > 0 && (
                <p className="font-body text-[13px] leading-[1.7] text-[#A04A3A]" role="alert">
                  Too many failed attempts. Please wait {lockSeconds} second{lockSeconds === 1 ? "" : "s"} before trying again.
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 inline-flex w-full items-center justify-center bg-espresso px-6 py-4 font-body text-[13px] tracking-[0.18em] uppercase text-cream transition-all duration-300 hover:bg-bark disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Signing in..." : "Sign in"}
              </button>
            </form>

            <p className="mt-8 font-body text-[12px] leading-[1.8] text-bark/55">
              Authorized staff only. If you need access, please contact the manager.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

