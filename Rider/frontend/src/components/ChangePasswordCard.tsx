import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { API_BASE, getToken } from "../lib/auth";
import type { ToastKind } from "./ui/Toast";

type Props = {
  open: boolean;
  onClose: () => void;
  onNotify: (kind: ToastKind, message: string, ms?: number) => void;
};

const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "qwertyui",
  "letmein1",
  "welcome1",
  "iloveyou",
  "admin123",
  "abc12345",
  "11111111",
  "00000000",
  "passw0rd",
  "p@ssword",
  "p@ssw0rd",
  "password!",
  "password1234",
  "changeme",
  "qwerty12",
  "abcd1234",
]);

const PASSWORD_MAX = 128;

type PasswordChecks = {
  minLen: boolean;
  maxLen: boolean;
  upper: boolean;
  lower: boolean;
  number: boolean;
  special: boolean;
  notCommon: boolean;
};

function evaluatePassword(password: string): PasswordChecks {
  const normalized = password.toLowerCase();
  return {
    minLen: password.length >= 8,
    maxLen: password.length <= PASSWORD_MAX,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
    notCommon:
      password.length === 0
        ? false
        : !COMMON_PASSWORDS.has(normalized) && !COMMON_PASSWORDS.has(password),
  };
}

function firstPasswordError(password: string): string | null {
  if (!password) return "New password is required.";
  const c = evaluatePassword(password);
  if (!c.minLen) return "Password must be at least 8 characters long.";
  if (!c.maxLen) return "Password must be at most 128 characters long.";
  if (!c.upper) return "Password must include at least one uppercase letter.";
  if (!c.lower) return "Password must include at least one lowercase letter.";
  if (!c.number) return "Password must include at least one number.";
  if (!c.special) return "Password must include at least one special character.";
  if (!c.notCommon) return "Password is too common. Please choose a more secure password.";
  return null;
}

type FieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  error?: string;
  hint?: string;
  autoComplete: string;
};

function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder,
  error,
  hint,
  autoComplete,
}: FieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="block mb-2 font-body text-[12px] tracking-[0.08em] uppercase text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          maxLength={PASSWORD_MAX}
          className={`w-full rounded-none border bg-cream px-4 py-3 pr-14 font-body text-[15px] text-espresso placeholder:text-[#A89A8C] outline-none transition-colors duration-200 ${
            error
              ? "border-[#D89A8C] focus:border-[#C45C4A]"
              : "border-line focus:border-clay"
          }`}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 px-3 font-body text-[12px] tracking-[0.04em] text-muted hover:text-espresso transition-colors"
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          tabIndex={-1}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-2 font-body text-[13px] leading-[1.6] text-[#8F3D2E]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-2 font-body text-[13px] leading-[1.6] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

function Rule({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={`flex items-start gap-2 font-body text-[13px] ${ok ? "text-[#3F5A34]" : "text-muted"}`}>
      <span
        className={`mt-[2px] inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${
          ok ? "border-[#7A9A6A] bg-[#F3F8F1] text-[#3F5A34]" : "border-line bg-paper text-[#A89A8C]"
        }`}
        aria-hidden="true"
      >
        {ok ? "✓" : ""}
      </span>
      <span>{label}</span>
    </li>
  );
}

export function ChangePasswordCard({ open, onClose, onNotify }: Props) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [touched, setTouched] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const resetForm = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setTouched({ current: false, next: false, confirm: false });
    setFormError("");
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, submitting]); // eslint-disable-line react-hooks/exhaustive-deps

  const checks = useMemo(() => evaluatePassword(newPassword), [newPassword]);

  const currentError = useMemo(() => {
    if (!touched.current) return "";
    if (!currentPassword) return "Current password is required.";
    return "";
  }, [currentPassword, touched.current]);

  const newPasswordError = useMemo(() => {
    if (!touched.next) return "";
    return firstPasswordError(newPassword) || "";
  }, [newPassword, touched.next]);

  const confirmError = useMemo(() => {
    if (!touched.confirm) return "";
    if (!confirmPassword) return "Please confirm your new password.";
    if (confirmPassword !== newPassword) return "Passwords do not match.";
    return "";
  }, [confirmPassword, newPassword, touched.confirm]);

  const sameAsCurrent =
    newPassword.length > 0 && currentPassword.length > 0 && newPassword === currentPassword;

  const canSubmit =
    !submitting &&
    currentPassword.length > 0 &&
    !firstPasswordError(newPassword) &&
    confirmPassword.length > 0 &&
    confirmPassword === newPassword &&
    !sameAsCurrent;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setTouched({ current: true, next: true, confirm: true });
    setFormError("");

    if (!currentPassword) {
      setFormError("Please enter your current password.");
      return;
    }
    const pwError = firstPasswordError(newPassword);
    if (pwError) {
      setFormError(pwError);
      return;
    }
    if (!confirmPassword) {
      setFormError("Please confirm your new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setFormError("New password must be different from the current password.");
      return;
    }

    const token = getToken();
    if (!token) {
      setFormError("Your session has expired. Please log in again.");
      onNotify("error", "Your session has expired. Please log in again.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/rider/auth/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          (data && (data.message || data.error)) || "Could not change password. Please try again.";
        throw new Error(message);
      }

      resetForm();
      onClose();
      onNotify("success", "Password changed successfully.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not change password. Please try again.";
      setFormError(message);
      onNotify("error", message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Change password"
    >
      <button
        type="button"
        className="absolute inset-0 bg-espresso/35"
        aria-label="Close change password dialog"
        onClick={handleClose}
      />
      <section className="relative w-full sm:max-w-[620px] max-h-[calc(100vh-1.5rem)] overflow-y-auto border border-line bg-paper shadow-[0_24px_70px_rgba(44,30,18,0.22)]">
        <div className="px-5 md:px-6 py-5 border-b border-line flex items-start justify-between gap-4">
          <div>
            <p className="font-body text-[11px] tracking-[0.24em] uppercase text-clay mb-2">Security</p>
            <h2 className="font-display text-[28px] leading-[1.1] text-espresso">Change password</h2>
            <p className="mt-3 font-body text-[14px] leading-[1.8] text-muted max-w-[480px]">
              Update your account password. Choose a strong password you do not use elsewhere.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="shrink-0 inline-flex h-10 w-10 items-center justify-center border border-line bg-transparent text-muted hover:text-espresso hover:bg-sand/60 transition-colors disabled:opacity-50"
            aria-label="Close"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 md:px-6 py-6 space-y-5" noValidate>
          <PasswordField
            id="current-password"
            label="Current password"
            value={currentPassword}
            onChange={(v) => {
              setCurrentPassword(v);
              if (!touched.current) setTouched((t) => ({ ...t, current: true }));
              if (formError) setFormError("");
            }}
            placeholder="Enter your current password"
            error={currentError}
            autoComplete="current-password"
          />

          <div>
            <PasswordField
              id="new-password"
              label="New password"
              value={newPassword}
              onChange={(v) => {
                setNewPassword(v);
                if (!touched.next) setTouched((t) => ({ ...t, next: true }));
                if (formError) setFormError("");
              }}
              placeholder="Enter your new password"
              error={newPasswordError}
              autoComplete="new-password"
            />

            <div className="mt-3 border border-line bg-cream/70 p-4">
              <p className="font-body text-[12px] tracking-[0.06em] uppercase text-muted">Password must contain</p>
              <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                <Rule ok={checks.minLen} label="At least 8 characters" />
                <Rule ok={checks.upper} label="One uppercase letter (A-Z)" />
                <Rule ok={checks.lower} label="One lowercase letter (a-z)" />
                <Rule ok={checks.number} label="One number (0-9)" />
                <Rule ok={checks.special} label="One special character (!@#$...)" />
                <Rule ok={checks.notCommon} label="Not a common password" />
              </ul>
              <p className="mt-3 font-body text-[12px] text-[#A89A8C]">Maximum 128 characters.</p>
            </div>
          </div>

          <PasswordField
            id="confirm-password"
            label="Confirm new password"
            value={confirmPassword}
            onChange={(v) => {
              setConfirmPassword(v);
              if (!touched.confirm) setTouched((t) => ({ ...t, confirm: true }));
              if (formError) setFormError("");
            }}
            placeholder="Re-enter your new password"
            error={confirmError}
            hint={
              !confirmError && confirmPassword.length > 0 && confirmPassword === newPassword
                ? "Passwords match."
                : undefined
            }
            autoComplete="new-password"
          />

          {sameAsCurrent && !newPasswordError && (
            <p className="border border-[#E6D3A8] bg-[#FBF6E8] px-4 py-3 font-body text-[14px] leading-[1.7] text-[#7A5A1A]" role="alert">
              New password must be different from the current password.
            </p>
          )}

          {formError && (
            <p className="border border-[#D89A8C] bg-[#FDF4F2] px-4 py-3 font-body text-[14px] leading-[1.7] text-[#8F3D2E]" role="alert">
              {formError}
            </p>
          )}

          <div className="pt-1 flex items-center gap-3">
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex items-center justify-center rounded-none border border-espresso bg-espresso px-6 py-3 font-body text-[12px] tracking-[0.14em] uppercase text-cream transition-colors duration-200 hover:bg-bark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Updating password..." : "Update password"}
            </button>
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="inline-flex items-center justify-center rounded-none border border-line bg-transparent px-5 py-3 font-body text-[12px] tracking-[0.14em] uppercase text-espresso transition-colors duration-200 hover:bg-sand/60 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
