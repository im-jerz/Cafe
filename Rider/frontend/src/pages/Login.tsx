import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE, setSession } from "../lib/auth";
import { ToastViewport } from "../components/ui/Toast";
import type { ToastItem, ToastKind } from "../components/ui/Toast";

type View = "login" | "forgot";
type ForgotStep = "verify" | "reset";

type ForgotDraft = {
  email: string;
  phone: string;
  step: ForgotStep;
  expiresAt: number; // epoch ms
  savedAt: number;
};

const FORGOT_DRAFT_KEY = "hiraya_rider_forgot_draft_v1";
const FORGOT_DRAFT_TTL_MS = 15 * 60 * 1000; // 15 minutes

function readForgotDraft(): ForgotDraft | null {
  try {
    const raw = sessionStorage.getItem(FORGOT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ForgotDraft>;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.expiresAt !== "number" || parsed.expiresAt < Date.now()) {
      sessionStorage.removeItem(FORGOT_DRAFT_KEY);
      return null;
    }
    return {
      email: typeof parsed.email === "string" ? parsed.email : "",
      phone: typeof parsed.phone === "string" ? parsed.phone : "",
      // Never restore a reset token from storage. If they were on step 2, they must verify again.
      step: "verify",
      expiresAt: parsed.expiresAt,
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function writeForgotDraft(draft: Omit<ForgotDraft, "savedAt">) {
  const payload: ForgotDraft = { ...draft, savedAt: Date.now() };
  sessionStorage.setItem(FORGOT_DRAFT_KEY, JSON.stringify(payload));
}

function clearForgotDraft() {
  sessionStorage.removeItem(FORGOT_DRAFT_KEY);
}

function EyeIcon({ off = false }: { off?: boolean }) {
  // Simple inline icon so we don't add dependencies.
  return off ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10.58 10.58a2 2 0 102.83 2.83" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9.88 5.09A9.77 9.77 0 0112 4.86c5.05 0 8.27 3.11 9.54 5.89a3.02 3.02 0 010 2.5 11.64 11.64 0 01-4.1 4.82M6.61 6.61C3.62 8.19 2.09 10.8 1.46 12.2a2.02 2.02 0 000 1.6C2.73 16.58 5.95 19.69 11 19.69c1.02 0 1.98-.13 2.88-.37" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.7" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

type PasswordRule = { label: string; ok: boolean };

function getPasswordRules(password: string): PasswordRule[] {
  return [
    { label: "At least 8 characters", ok: password.length >= 8 },
    { label: "At most 128 characters", ok: password.length <= 128 },
    { label: "At least one uppercase letter (A-Z)", ok: /[A-Z]/.test(password) },
    { label: "At least one lowercase letter (a-z)", ok: /[a-z]/.test(password) },
    { label: "At least one number (0-9)", ok: /[0-9]/.test(password) },
    { label: "At least one special character", ok: /[^A-Za-z0-9]/.test(password) },
  ];
}

function isPasswordValid(password: string) {
  return getPasswordRules(password).every((r) => r.ok);
}

export function Login() {
  const navigate = useNavigate();

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeq = useRef(0);
  const pushToast = (kind: ToastKind, message: string) => {
    toastSeq.current += 1;
    const id = toastSeq.current;
    setToasts((prev) => [...prev, { id, kind, message }]);
  };
  const dismissToast = (id: number) => setToasts((prev) => prev.filter((t) => t.id !== id));

  // Login form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState<{ email: boolean; password: boolean; message: string } | null>(null);

  // Forgot password
  const [view, setView] = useState<View>("login");
  const [forgotStep, setForgotStep] = useState<ForgotStep>("verify");
  const [fpEmail, setFpEmail] = useState("");
  const [fpPhone, setFpPhone] = useState("");
  const [fpNewPassword, setFpNewPassword] = useState("");
  const [fpConfirmPassword, setFpConfirmPassword] = useState("");
  const [showFpNew, setShowFpNew] = useState(false);
  const [showFpConfirm, setShowFpConfirm] = useState(false);
  const [fpLoading, setFpLoading] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [resetExpiresAt, setResetExpiresAt] = useState<number>(0);
  const [fpFieldErrors, setFpFieldErrors] = useState<{ email?: string; phone?: string; newPassword?: string; confirmPassword?: string; general?: string }>({});
  const [fpTouched, setFpTouched] = useState<{ email: boolean; phone: boolean; newPassword: boolean; confirmPassword: boolean }>({
    email: false,
    phone: false,
    newPassword: false,
    confirmPassword: false,
  });

  // Restore non-sensitive forgot-password draft (never passwords, never reset tokens).
  useEffect(() => {
    const draft = readForgotDraft();
    if (!draft) return;
    setView("forgot");
    setForgotStep(draft.step); // always "verify" on restore (token not persisted)
    setFpEmail(draft.email);
    setFpPhone(draft.phone);
  }, []);

  // Auto-save forgot-password draft (non-sensitive only). Passwords and reset tokens are never stored.
  useEffect(() => {
    if (view !== "forgot") return;
    const t = window.setTimeout(() => {
      const expiresAt = Date.now() + FORGOT_DRAFT_TTL_MS;
      writeForgotDraft({
        email: fpEmail,
        phone: fpPhone,
        step: forgotStep,
        expiresAt,
      });
    }, 400);
    return () => window.clearTimeout(t);
  }, [view, forgotStep, fpEmail, fpPhone]);

  const passwordRules = useMemo(() => getPasswordRules(fpNewPassword), [fpNewPassword]);

  const validateForgotVerify = () => {
    const errs: { email?: string; phone?: string } = {};
    const emailVal = fpEmail.trim().toLowerCase();
    if (!emailVal) errs.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) errs.email = "Please enter a valid email address.";
    const phoneVal = fpPhone.trim();
    if (!phoneVal) errs.phone = "Phone number is required.";
    else if (phoneVal.replace(/\D/g, "").length < 7) errs.phone = "Please enter a valid phone number.";
    return errs;
  };

  const validateForgotReset = () => {
    const errs: { newPassword?: string; confirmPassword?: string; general?: string } = {};
    if (!fpNewPassword) errs.newPassword = "New password is required.";
    else if (!isPasswordValid(fpNewPassword)) errs.newPassword = "Password does not meet the required rules.";
    if (!fpConfirmPassword) errs.confirmPassword = "Please confirm your new password.";
    else if (fpNewPassword !== fpConfirmPassword) errs.confirmPassword = "Passwords do not match.";
    if (!resetToken) errs.general = "Reset session is missing. Please verify your identity again.";
    if (resetExpiresAt && resetExpiresAt < Date.now()) errs.general = "Reset session has expired. Please verify your identity again.";
    return errs;
  };

  // Live validation for forgot-password form (only after touch / when typing).
  useEffect(() => {
    if (view !== "forgot") return;
    setFpFieldErrors((prev) => {
      const next = { ...prev };
      if (forgotStep === "verify") {
        const v = validateForgotVerify();
        if (fpTouched.email) next.email = v.email; else delete next.email;
        if (fpTouched.phone) next.phone = v.phone; else delete next.phone;
        delete next.newPassword;
        delete next.confirmPassword;
      } else {
        const v = validateForgotReset();
        if (fpTouched.newPassword) next.newPassword = v.newPassword; else delete next.newPassword;
        if (fpTouched.confirmPassword) next.confirmPassword = v.confirmPassword; else delete next.confirmPassword;
        // keep general only if set by submit
        if (!v.general && prev.general && prev.general.toLowerCase().includes("expired")) {
          // keep expiry/general message
        }
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, forgotStep, fpEmail, fpPhone, fpNewPassword, fpConfirmPassword, fpTouched, resetToken, resetExpiresAt]);

  const submitLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return; // prevent double submit
    setLoginError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/rider/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const message = (data && (data.message || data.error)) || "The email or password you entered is incorrect.";
        setLoginError({ email: true, password: true, message: String(message) });
        pushToast("error", String(message));
        return;
      }
      setSession(data.token, data.rider);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setLoginError({ email: true, password: true, message });
      pushToast("error", message);
    } finally {
      setLoading(false);
    }
  };

  const submitForgotVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (fpLoading) return; // prevent double submit
    setFpTouched({ email: true, phone: true, newPassword: false, confirmPassword: false });
    const v = validateForgotVerify();
    setFpFieldErrors((prev) => ({ ...prev, ...v, general: undefined }));
    if (Object.keys(v).length > 0) {
      pushToast("error", "Please fix the highlighted fields.");
      return;
    }
    setFpLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/rider/auth/forgot-password/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fpEmail.trim().toLowerCase(), phone: fpPhone.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const message = (data && (data.message || data.error)) || "Could not verify your information.";
        setFpFieldErrors((prev) => ({ ...prev, general: String(message), email: String(message), phone: String(message) }));
        pushToast("error", String(message));
        return;
      }
      const token = String(data?.resetToken || "");
      const exp = data?.expiresAt ? new Date(data.expiresAt).getTime() : Date.now() + FORGOT_DRAFT_TTL_MS;
      setResetToken(token);
      setResetExpiresAt(exp);
      setForgotStep("reset");
      setFpNewPassword("");
      setFpConfirmPassword("");
      setFpTouched({ email: true, phone: true, newPassword: false, confirmPassword: false });
      setFpFieldErrors({});
      pushToast("success", "Identity verified. You can now set a new password.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      pushToast("error", message);
    } finally {
      setFpLoading(false);
    }
  };

  const submitForgotReset = async (e: FormEvent) => {
    e.preventDefault();
    if (fpLoading) return; // prevent double submit
    setFpTouched((p) => ({ ...p, newPassword: true, confirmPassword: true }));
    const v = validateForgotReset();
    setFpFieldErrors((prev) => ({ ...prev, ...v }));
    if (Object.keys(v).length > 0) {
      pushToast("error", v.general || "Please fix the highlighted fields.");
      return;
    }
    setFpLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/rider/auth/forgot-password/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resetToken,
          newPassword: fpNewPassword,
          confirmPassword: fpConfirmPassword,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const message = (data && (data.message || data.error)) || "Could not reset your password.";
        setFpFieldErrors((prev) => ({ ...prev, general: String(message) }));
        pushToast("error", String(message));
        // If token expired/invalid, send them back to verify step.
        const lower = String(message).toLowerCase();
        if (lower.includes("expired") || lower.includes("invalid") || lower.includes("verify your identity again")) {
          setForgotStep("verify");
          setResetToken("");
          setResetExpiresAt(0);
        }
        return;
      }
      clearForgotDraft();
      setView("login");
      setForgotStep("verify");
      setFpEmail("");
      setFpPhone("");
      setFpNewPassword("");
      setFpConfirmPassword("");
      setResetToken("");
      setResetExpiresAt(0);
      setFpFieldErrors({});
      setFpTouched({ email: false, phone: false, newPassword: false, confirmPassword: false });
      setLoginError(null);
      setPassword("");
      pushToast("success", "Password reset successfully. You can now sign in with your new password.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      pushToast("error", message);
    } finally {
      setFpLoading(false);
    }
  };

  const openForgot = () => {
    setView("forgot");
    setLoginError(null);
    setShowPassword(false);
    // keep any existing draft; do not clear.
    if (!fpEmail && email) setFpEmail(email.trim().toLowerCase());
  };

  const backToLogin = () => {
    setView("login");
    setFpFieldErrors({});
    setFpTouched({ email: false, phone: false, newPassword: false, confirmPassword: false });
    setShowFpNew(false);
    setShowFpConfirm(false);
    // Keep draft (non-sensitive) so user can come back. Passwords are never stored.
  };

  const startOverForgot = () => {
    clearForgotDraft();
    setForgotStep("verify");
    setFpEmail("");
    setFpPhone("");
    setFpNewPassword("");
    setFpConfirmPassword("");
    setResetToken("");
    setResetExpiresAt(0);
    setFpFieldErrors({});
    setFpTouched({ email: false, phone: false, newPassword: false, confirmPassword: false });
  };

  const loginInputClass = (hasError: boolean) =>
    `w-full rounded-[10px] border ${hasError ? "border-[#F04438] bg-[#FFF5F5]" : "border-[#E4E7EC] bg-white"} px-3.5 py-3 text-[15px] text-[#1D2939] outline-none focus:border-[#C47A58]`;

  const forgotInputClass = (hasError: boolean) =>
    `w-full rounded-[10px] border ${hasError ? "border-[#F04438] bg-[#FFF5F5]" : "border-[#E4E7EC] bg-white"} px-3.5 py-3 text-[15px] text-[#1D2939] outline-none focus:border-[#C47A58]`;

  return (
    <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center px-5 py-10">
      <ToastViewport items={toasts} onDismiss={dismissToast} />

      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#9A5A3A] text-white text-[18px] font-semibold">H</span>
          <div>
            <p className="text-[24px] font-semibold leading-none text-[#1D2939]">Hiraya <span className="text-[#9A5A3A]">Rider</span></p>
            <p className="mt-1 text-[14px] text-[#667085]">Delivery rider portal</p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 md:p-7 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          {view === "login" ? (
            <>
              <h1 className="text-[28px] font-semibold tracking-[-0.02em] text-[#1D2939]">Sign in</h1>
              <p className="mt-2 text-[15px] leading-[1.7] text-[#667085]">Use the email and password sent to you after your application was approved.</p>

              <form onSubmit={submitLogin} className="mt-6 space-y-4" noValidate>
                <div>
                  <label htmlFor="email" className="block mb-1.5 text-[14px] font-medium text-[#344054]">Email</label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (loginError) setLoginError(null);
                    }}
                    placeholder="Enter your email"
                    autoComplete="email"
                    className={loginInputClass(!!loginError?.email)}
                  />
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label htmlFor="password" className="block text-[14px] font-medium text-[#344054]">Password</label>
                    <button
                      type="button"
                      onClick={openForgot}
                      className="text-[13px] font-medium text-[#9A5A3A] hover:text-[#844C31] underline-offset-2 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (loginError) setLoginError(null);
                      }}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className={`${loginInputClass(!!loginError?.password)} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#344054]"
                    >
                      <EyeIcon off={showPassword} />
                    </button>
                  </div>
                </div>

                {loginError && (
                  <p className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2.5 text-[14px] text-[#B42318]" role="alert">
                    {loginError.message}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-[10px] bg-[#9A5A3A] px-5 py-3 text-[15px] font-medium text-white hover:bg-[#844C31] disabled:opacity-60"
                >
                  {loading ? "Signing in..." : "Sign in"}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium text-[#9A5A3A]">Account recovery</p>
                  <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.02em] text-[#1D2939]">Forgot password</h1>
                </div>
              </div>

              {forgotStep === "verify" ? (
                <>
                  <p className="mt-2 text-[15px] leading-[1.7] text-[#667085]">
                    Enter the email and phone number on your rider account so we can verify your identity.
                  </p>

                  <form onSubmit={submitForgotVerify} className="mt-6 space-y-4" noValidate>
                    <div>
                      <label htmlFor="fp-email" className="block mb-1.5 text-[14px] font-medium text-[#344054]">Email</label>
                      <input
                        id="fp-email"
                        type="email"
                        value={fpEmail}
                        onChange={(e) => setFpEmail(e.target.value.toLowerCase())}
                        onBlur={() => setFpTouched((p) => ({ ...p, email: true }))}
                        placeholder="Enter your registered email"
                        autoComplete="email"
                        className={forgotInputClass(!!fpFieldErrors.email)}
                        aria-invalid={!!fpFieldErrors.email}
                        aria-describedby={fpFieldErrors.email ? "fp-email-error" : undefined}
                      />
                      {fpFieldErrors.email && (
                        <p id="fp-email-error" className="mt-1.5 text-[13px] text-[#B42318]" role="alert">{fpFieldErrors.email}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="fp-phone" className="block mb-1.5 text-[14px] font-medium text-[#344054]">Phone number</label>
                      <input
                        id="fp-phone"
                        type="tel"
                        value={fpPhone}
                        onChange={(e) => setFpPhone(e.target.value)}
                        onBlur={() => setFpTouched((p) => ({ ...p, phone: true }))}
                        placeholder="Enter your registered phone number"
                        autoComplete="tel"
                        className={forgotInputClass(!!fpFieldErrors.phone)}
                        aria-invalid={!!fpFieldErrors.phone}
                        aria-describedby={fpFieldErrors.phone ? "fp-phone-error" : undefined}
                      />
                      {fpFieldErrors.phone && (
                        <p id="fp-phone-error" className="mt-1.5 text-[13px] text-[#B42318]" role="alert">{fpFieldErrors.phone}</p>
                      )}
                    </div>

                    {fpFieldErrors.general && (
                      <p className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2.5 text-[14px] text-[#B42318]" role="alert">
                        {fpFieldErrors.general}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={fpLoading}
                      className="w-full rounded-[10px] bg-[#9A5A3A] px-5 py-3 text-[15px] font-medium text-white hover:bg-[#844C31] disabled:opacity-60"
                    >
                      {fpLoading ? "Verifying..." : "Verify identity"}
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <p className="mt-2 text-[15px] leading-[1.7] text-[#667085]">
                    Create a new password for <span className="font-medium text-[#344054]">{fpEmail}</span>.
                  </p>

                  <form onSubmit={submitForgotReset} className="mt-6 space-y-4" noValidate>
                    <div>
                      <label htmlFor="fp-new-password" className="block mb-1.5 text-[14px] font-medium text-[#344054]">New password</label>
                      <div className="relative">
                        <input
                          id="fp-new-password"
                          type={showFpNew ? "text" : "password"}
                          value={fpNewPassword}
                          onChange={(e) => setFpNewPassword(e.target.value)}
                          onBlur={() => setFpTouched((p) => ({ ...p, newPassword: true }))}
                          placeholder="Enter a new password"
                          autoComplete="new-password"
                          className={`${forgotInputClass(!!fpFieldErrors.newPassword)} pr-11`}
                          aria-invalid={!!fpFieldErrors.newPassword}
                          aria-describedby="fp-password-rules"
                        />
                        <button
                          type="button"
                          onClick={() => setShowFpNew((v) => !v)}
                          aria-label={showFpNew ? "Hide new password" : "Show new password"}
                          aria-pressed={showFpNew}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#344054]"
                        >
                          <EyeIcon off={showFpNew} />
                        </button>
                      </div>
                      {fpFieldErrors.newPassword && (
                        <p className="mt-1.5 text-[13px] text-[#B42318]" role="alert">{fpFieldErrors.newPassword}</p>
                      )}

                      <div id="fp-password-rules" className="mt-3 rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] px-3 py-3">
                        <p className="text-[12px] font-medium text-[#475467]">Password must include:</p>
                        <ul className="mt-2 space-y-1">
                          {passwordRules.map((rule) => (
                            <li key={rule.label} className={`flex items-start gap-2 text-[12px] ${rule.ok ? "text-[#067647]" : "text-[#667085]"}`}>
                              <span aria-hidden="true" className="mt-[1px] inline-block w-3">{rule.ok ? "✓" : "•"}</span>
                              <span>{rule.label}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="fp-confirm-password" className="block mb-1.5 text-[14px] font-medium text-[#344054]">Confirm new password</label>
                      <div className="relative">
                        <input
                          id="fp-confirm-password"
                          type={showFpConfirm ? "text" : "password"}
                          value={fpConfirmPassword}
                          onChange={(e) => setFpConfirmPassword(e.target.value)}
                          onBlur={() => setFpTouched((p) => ({ ...p, confirmPassword: true }))}
                          placeholder="Re-enter your new password"
                          autoComplete="new-password"
                          className={`${forgotInputClass(!!fpFieldErrors.confirmPassword)} pr-11`}
                          aria-invalid={!!fpFieldErrors.confirmPassword}
                        />
                        <button
                          type="button"
                          onClick={() => setShowFpConfirm((v) => !v)}
                          aria-label={showFpConfirm ? "Hide confirm password" : "Show confirm password"}
                          aria-pressed={showFpConfirm}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#344054]"
                        >
                          <EyeIcon off={showFpConfirm} />
                        </button>
                      </div>
                      {fpFieldErrors.confirmPassword && (
                        <p className="mt-1.5 text-[13px] text-[#B42318]" role="alert">{fpFieldErrors.confirmPassword}</p>
                      )}
                    </div>

                    {fpFieldErrors.general && (
                      <p className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2.5 text-[14px] text-[#B42318]" role="alert">
                        {fpFieldErrors.general}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={fpLoading}
                      className="w-full rounded-[10px] bg-[#9A5A3A] px-5 py-3 text-[15px] font-medium text-white hover:bg-[#844C31] disabled:opacity-60"
                    >
                      {fpLoading ? "Resetting password..." : "Reset password"}
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() => { setForgotStep("verify"); setResetToken(""); setResetExpiresAt(0); setFpNewPassword(""); setFpConfirmPassword(""); setFpFieldErrors({}); }}
                    className="mt-4 w-full text-center text-[13px] text-[#667085] hover:text-[#344054] underline-offset-2 hover:underline"
                  >
                    Use a different email or phone number
                  </button>
                </>
              )}

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#EAECF0] pt-4">
                <button
                  type="button"
                  onClick={backToLogin}
                  className="text-[14px] font-medium text-[#475467] hover:text-[#1D2939]"
                >
                  ← Back to sign in
                </button>
                <button
                  type="button"
                  onClick={startOverForgot}
                  className="text-[13px] text-[#667085] hover:text-[#344054] underline-offset-2 hover:underline"
                >
                  Start over
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
