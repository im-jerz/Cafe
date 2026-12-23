import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ToastViewport, useToast } from "../../components/ui/Toast";
import { getLoginLockRemainingMs, isAdminLoggedIn, loginAdmin } from "../../lib/adminAuth";

const DRAFT_KEY = "hiraya_admin_login_draft";
const DRAFT_TTL_MS = 30 * 60 * 1000;
type Draft = { email: string; savedAt: number };

function readDraft(): string {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw) as Partial<Draft>;
    if (typeof parsed.email !== "string" || typeof parsed.savedAt !== "number") return "";
    if (Date.now() - parsed.savedAt > DRAFT_TTL_MS) { localStorage.removeItem(DRAFT_KEY); return ""; }
    return parsed.email;
  } catch { return ""; }
}
function saveDraft(email: string) { localStorage.setItem(DRAFT_KEY, JSON.stringify({ email, savedAt: Date.now() } satisfies Draft)); }
function clearDraft() { localStorage.removeItem(DRAFT_KEY); }

export function AdminLogin() {
  const navigate = useNavigate();
  const { toasts, show, remove } = useToast();
  const [email, setEmail] = useState(() => readDraft());
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldError, setFieldError] = useState<{ email: boolean; password: boolean }>({ email: false, password: false });
  const [submitting, setSubmitting] = useState(false);
  const [lockRemainingMs, setLockRemainingMs] = useState(() => getLoginLockRemainingMs());
  const loggedIn = isAdminLoggedIn();

  useEffect(() => {
    if (lockRemainingMs <= 0) return;
    const t = window.setInterval(() => {
      const remaining = getLoginLockRemainingMs();
      setLockRemainingMs(remaining);
      if (remaining <= 0) window.clearInterval(t);
    }, 500);
    return () => window.clearInterval(t);
  }, [lockRemainingMs]);

  useEffect(() => {
    const t = window.setTimeout(() => { if (email) saveDraft(email); else clearDraft(); }, 400);
    return () => window.clearTimeout(t);
  }, [email]);

  const lockSeconds = useMemo(() => Math.ceil(lockRemainingMs / 1000), [lockRemainingMs]);
  if (loggedIn) return <Navigate to="/dashboard" replace />;

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    const remaining = getLoginLockRemainingMs();
    if (remaining > 0) {
      setLockRemainingMs(remaining);
      setFieldError({ email: true, password: true });
      show("error", `Too many failed attempts. Please try again in ${Math.ceil(remaining / 1000)} seconds.`);
      return;
    }
    setSubmitting(true);
    const result = loginAdmin(email, password);
    if (result.ok) {
      clearDraft();
      show("success", "Login successful. Welcome back.");
      window.setTimeout(() => navigate("/dashboard", { replace: true }), 350);
      return;
    }
    setFieldError({ email: true, password: true });
    if (result.reason === "locked") {
      const ms = result.retryAfterMs ?? getLoginLockRemainingMs();
      setLockRemainingMs(ms);
      show("error", `Too many failed attempts. Please try again in ${Math.ceil(ms / 1000)} seconds.`);
    } else {
      show("error", "The email or password you entered is incorrect.");
    }
    setSubmitting(false);
  };

  const inputBase = "w-full rounded-[10px] border bg-[#FCFAF7] px-3.5 py-3 text-[14px] text-espresso outline-none transition-colors duration-200 placeholder:text-bark/40 focus:bg-white focus:border-[#BEB5A9]";
  const inputError = "border-[#D98A7C] bg-[#FFF8F6]";
  const inputOk = "border-line";

  return (
    <div className="relative min-h-screen overflow-hidden bg-cream text-espresso font-body px-5 py-10 flex items-center justify-center">
      <div className="pointer-events-none absolute -top-40 -left-32 h-[360px] w-[360px] rounded-full bg-[#E4EBDF] opacity-70 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[380px] w-[380px] rounded-full bg-[#EDE3D6] opacity-70 blur-3xl" />
      <ToastViewport toasts={toasts} onClose={remove} />

      <div className="relative w-full max-w-[420px]">
        <div className="mb-6 px-1">
          <p className="font-display text-[30px] leading-none text-espresso">Hiraya</p>
          <p className="mt-2 text-[11.5px] text-bark/55">Cafe admin</p>
        </div>

        <div className="rounded-2xl border border-line/80 bg-white p-6 md:p-7 shadow-[0_16px_48px_rgba(47,42,38,0.07)]">
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.015em] text-espresso">Sign in</h1>
          <p className="mt-2 text-[13.5px] leading-[1.65] text-bark/70">Use your admin account to manage the menu, inventory, and sales.</p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-bark/80">Email</label>
              <input
                id="email" name="email" type="text" autoComplete="email" placeholder="Enter your email" value={email}
                onChange={(e) => { setEmail(e.target.value); if (fieldError.email || fieldError.password) setFieldError({ email: false, password: false }); }}
                className={`${inputBase} ${fieldError.email ? inputError : inputOk}`} aria-invalid={fieldError.email}
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-[13px] font-medium text-bark/80">Password</label>
              <div className="relative">
                <input
                  id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" value={password}
                  onChange={(e) => { setPassword(e.target.value); if (fieldError.email || fieldError.password) setFieldError({ email: false, password: false }); }}
                  className={`${inputBase} pr-11 ${fieldError.password ? inputError : inputOk}`} aria-invalid={fieldError.password}
                />
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-full text-bark/55 hover:bg-[#F4F1EC] hover:text-espresso" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>
                  {showPassword ? (
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18" /><path d="M10.58 10.58a2 2 0 102.83 2.83" /><path d="M9.88 5.09A9.77 9.77 0 0112 4.86c5 0 9.27 3.11 11 7.14a11.83 11.83 0 01-4.13 5.19M6.61 6.61A11.82 11.82 0 001 12c1.73 4.03 6 7.14 11 7.14 1.68 0 3.28-.35 4.72-.99" /></svg>
                  ) : (
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.64-7 10-7 10 7 10 7-3.64 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="2.7" /></svg>
                  )}
                </button>
              </div>
            </div>

            {lockRemainingMs > 0 && (
              <p className="rounded-[10px] border border-[#E8C9C2] bg-[#FDF6F4] px-3 py-2.5 text-[12.5px] leading-[1.6] text-[#8A4234]" role="alert">
                Too many failed attempts. Please wait {lockSeconds} second{lockSeconds === 1 ? "" : "s"} before trying again.
              </p>
            )}

            <button type="submit" disabled={submitting} className="w-full rounded-[10px] bg-espresso px-5 py-3 text-[14px] font-medium text-cream transition-colors hover:bg-[#3F3731] disabled:cursor-not-allowed disabled:opacity-60">
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="mt-5 text-[12px] leading-[1.65] text-bark/55">Authorized personnel only. Your email draft is saved locally for convenience; passwords are never stored.</p>
        </div>
      </div>
    </div>
  );
}
