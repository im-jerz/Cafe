import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { API_BASE } from "../lib/api";
import { ToastViewport, useToast } from "./ui/Toast";

type FormState = {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
};

type Touched = Record<keyof FormState, boolean>;

const EMPTY: FormState = {
  firstName: "",
  middleName: "",
  lastName: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
};

const DRAFT_KEY = "hiraya_feedback_draft_v1";
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

function readDraft(): Partial<FormState> {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: Partial<FormState> };
    if (!parsed || typeof parsed.savedAt !== "number" || Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
      localStorage.removeItem(DRAFT_KEY);
      return {};
    }
    const d = parsed.data || {};
    const out: Partial<FormState> = {};
    (Object.keys(EMPTY) as (keyof FormState)[]).forEach((k) => {
      if (typeof d[k] === "string") out[k] = d[k] as string;
    });
    return out;
  } catch {
    return {};
  }
}

function saveDraft(data: FormState) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), data }));
}

function clearDraft() {
  localStorage.removeItem(DRAFT_KEY);
}

function capFirst(value: string) {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function validateName(value: string, label: string, required: boolean): string | null {
  const v = value.trim();
  if (!required && !v) return null;
  if (required && !v) return `${label} is required.`;
  if (/^\s/.test(value)) return `${label} cannot start with a space.`;
  if (v.length <= 3) return `${label} must be more than 3 characters.`;
  if (v.length > 30) return `${label} must be 30 characters or less.`;
  if ((v.match(/ /g) || []).length > 1) return `${label} can contain only one space.`;
  if (/[0-9]/.test(v)) return `${label} cannot contain numbers.`;
  if (/[^A-Za-z'. ]/.test(v)) return `${label} can only contain letters, a single quote, or a period.`;
  if ((v.match(/'/g) || []).length > 1) return `${label} can contain only one single quote.`;
  if ((v.match(/\./g) || []).length > 1) return `${label} can contain only one period.`;
  if (!/^[A-Z]/.test(v)) return `${label} must start with a capital letter.`;
  return null;
}

function validateEmail(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (!v) return "Email is required.";
  if (v.length > 254) return "Email must be 254 characters or less.";
  if (/\s/.test(v)) return "Email cannot contain spaces.";
  if ((v.match(/@/g) || []).length !== 1) return "Email must contain exactly one @ symbol.";
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(v)) return "Please enter a valid email address.";
  return null;
}

function validatePhone(value: string): string | null {
  const v = value.trim();
  if (!v) return null; // optional
  if (!/^09\d{9}$/.test(v)) return "Phone number must start with 09 and be exactly 11 digits.";
  return null;
}

function validateSubject(value: string): string | null {
  const v = value.trim();
  if (!v) return "Subject is required.";
  if (v.length < 4) return "Subject must be at least 4 characters.";
  if (v.length > 80) return "Subject must be 80 characters or less.";
  return null;
}

function validateMessage(value: string): string | null {
  const v = value.trim();
  if (!v) return "Message is required.";
  if (v.length < 10) return "Message must be at least 10 characters.";
  if (v.length > 1000) return "Message must be 1000 characters or less.";
  return null;
}

function getErrors(f: FormState) {
  return {
    firstName: validateName(f.firstName, "First name", true),
    middleName: validateName(f.middleName, "Middle name", false),
    lastName: validateName(f.lastName, "Last name", true),
    email: validateEmail(f.email),
    phone: validatePhone(f.phone),
    subject: validateSubject(f.subject),
    message: validateMessage(f.message),
  };
}

export function Feedback() {
  const { toasts, show, remove } = useToast();
  const [form, setForm] = useState<FormState>(() => ({ ...EMPTY, ...readDraft() }));
  const [touched, setTouched] = useState<Touched>({
    firstName: false, middleName: false, lastName: false, email: false, phone: false, subject: false, message: false,
  });
  const [submitting, setSubmitting] = useState(false);

  // Auto-save draft (debounced). No sensitive data.
  useEffect(() => {
    const t = window.setTimeout(() => saveDraft(form), 400);
    return () => window.clearTimeout(t);
  }, [form]);

  const errors = useMemo(() => getErrors(form), [form]);
  const hasErrors = Object.values(errors).some(Boolean);

  const setField = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  const touch = (key: keyof FormState) => setTouched((prev) => ({ ...prev, [key]: true }));

  const inputBase = "w-full rounded-none border bg-white/80 px-4 py-3.5 font-body text-[15px] text-espresso outline-none transition-all duration-300 placeholder:text-bark/35 focus:border-bark focus:bg-white";
  const inputOk = "border-line";
  const inputBad = "border-[#D86A5A] bg-[#FFF8F7]";

  const showErr = (key: keyof FormState) => touched[key] && errors[key];

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return; // prevent double submit

    setTouched({ firstName: true, middleName: true, lastName: true, email: true, phone: true, subject: true, message: true });
    const currentErrors = getErrors(form);
    if (Object.values(currentErrors).some(Boolean)) {
      show("error", "Please fix the highlighted fields before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/complaints`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          middleName: form.middleName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          subject: form.subject.trim(),
          message: form.message.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error((data && (data.message || data.error)) || "Could not submit your feedback.");
      }
      clearDraft();
      setForm({ ...EMPTY });
      setTouched({ firstName: false, middleName: false, lastName: false, email: false, phone: false, subject: false, message: false });
      show("success", "Thank you. Your feedback has been submitted.");
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="feedback" className="bg-[#F7F3EE] px-6 md:px-10 py-20 md:py-28">
      <ToastViewport toasts={toasts} onClose={remove} />
      <div className="mx-auto max-w-[1200px] grid grid-cols-1 lg:grid-cols-[0.95fr_1.05fr] gap-12 lg:gap-16 items-start">
        <div>
          <p className="font-body text-[11px] tracking-[0.32em] uppercase text-clay mb-4">Feedback & Complaints</p>
          <h2 className="font-display text-[clamp(34px,4.5vw,56px)] leading-[1.05] tracking-[-0.02em] text-espresso">
            Help us
            <span className="block italic text-bark/75">do better.</span>
          </h2>
          <p className="mt-6 font-body text-[16px] leading-[1.9] text-bark/80 max-w-[440px]">
            If something was not right, or if you have a suggestion, we want to hear it. Your feedback goes directly to our team and helps us improve the Hiraya experience.
          </p>
          <div className="mt-10 space-y-4 text-[14px] leading-[1.8] text-bark/75 font-body">
            <p><span className="text-espresso font-medium">What happens next?</span> Our admin team reviews every message and uses it to improve our service.</p>
            <p><span className="text-espresso font-medium">Need a quick answer?</span> You can also visit us or call during open hours.</p>
          </div>
        </div>

        <div className="bg-white/70 border border-line/80 p-6 md:p-8">
          <form onSubmit={onSubmit} className="space-y-5" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="fb-firstName" className="mb-2 block font-body text-[12px] tracking-[0.12em] uppercase text-bark/75">First name <span className="text-clay">*</span></label>
                <input id="fb-firstName" name="firstName" type="text" maxLength={30} placeholder="Juan"
                  value={form.firstName}
                  onChange={(e) => setField("firstName", capFirst(e.target.value.replace(/^\s+/, "")))}
                  onBlur={() => touch("firstName")}
                  className={`${inputBase} ${showErr("firstName") ? inputBad : inputOk}`}
                  aria-invalid={!!showErr("firstName")} />
                {showErr("firstName") && <p className="mt-1.5 text-[13px] text-[#B42318]">{errors.firstName}</p>}
              </div>
              <div>
                <label htmlFor="fb-middleName" className="mb-2 block font-body text-[12px] tracking-[0.12em] uppercase text-bark/75">Middle name <span className="text-bark/40 normal-case tracking-normal">(optional)</span></label>
                <input id="fb-middleName" name="middleName" type="text" maxLength={30} placeholder="Santos"
                  value={form.middleName}
                  onChange={(e) => setField("middleName", capFirst(e.target.value.replace(/^\s+/, "")))}
                  onBlur={() => touch("middleName")}
                  className={`${inputBase} ${showErr("middleName") ? inputBad : inputOk}`}
                  aria-invalid={!!showErr("middleName")} />
                {showErr("middleName") && <p className="mt-1.5 text-[13px] text-[#B42318]">{errors.middleName}</p>}
              </div>
              <div>
                <label htmlFor="fb-lastName" className="mb-2 block font-body text-[12px] tracking-[0.12em] uppercase text-bark/75">Last name <span className="text-clay">*</span></label>
                <input id="fb-lastName" name="lastName" type="text" maxLength={30} placeholder="Dela Cruz"
                  value={form.lastName}
                  onChange={(e) => setField("lastName", capFirst(e.target.value.replace(/^\s+/, "")))}
                  onBlur={() => touch("lastName")}
                  className={`${inputBase} ${showErr("lastName") ? inputBad : inputOk}`}
                  aria-invalid={!!showErr("lastName")} />
                {showErr("lastName") && <p className="mt-1.5 text-[13px] text-[#B42318]">{errors.lastName}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="fb-email" className="mb-2 block font-body text-[12px] tracking-[0.12em] uppercase text-bark/75">Email <span className="text-clay">*</span></label>
                <input id="fb-email" name="email" type="email" maxLength={254} placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => setField("email", e.target.value.toLowerCase().replace(/\s/g, ""))}
                  onBlur={() => touch("email")}
                  className={`${inputBase} ${showErr("email") ? inputBad : inputOk}`}
                  aria-invalid={!!showErr("email")} />
                {showErr("email") && <p className="mt-1.5 text-[13px] text-[#B42318]">{errors.email}</p>}
              </div>
              <div>
                <label htmlFor="fb-phone" className="mb-2 block font-body text-[12px] tracking-[0.12em] uppercase text-bark/75">Phone number <span className="text-bark/40 normal-case tracking-normal">(optional)</span></label>
                <input id="fb-phone" name="phone" type="tel" inputMode="numeric" maxLength={11} placeholder="09XXXXXXXXX"
                  value={form.phone}
                  onFocus={() => { if (!form.phone) setField("phone", "09"); }}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "");
                    // Keep 09 prefix format
                    let next = digits;
                    if (!next.startsWith("09")) {
                      if (next.startsWith("9")) next = "0" + next;
                      else if (next.startsWith("0")) next = "09" + next.slice(1);
                      else if (next.length > 0) next = "09" + next;
                    }
                    setField("phone", next.slice(0, 11));
                  }}
                  onBlur={() => {
                    touch("phone");
                    if (form.phone === "09") setField("phone", ""); // empty if user didn't type
                  }}
                  className={`${inputBase} ${showErr("phone") ? inputBad : inputOk}`}
                  aria-invalid={!!showErr("phone")} />
                {showErr("phone") && <p className="mt-1.5 text-[13px] text-[#B42318]">{errors.phone}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="fb-subject" className="mb-2 block font-body text-[12px] tracking-[0.12em] uppercase text-bark/75">Subject <span className="text-clay">*</span></label>
              <input id="fb-subject" name="subject" type="text" maxLength={80} placeholder="What is this about?"
                value={form.subject}
                onChange={(e) => setField("subject", e.target.value)}
                onBlur={() => touch("subject")}
                className={`${inputBase} ${showErr("subject") ? inputBad : inputOk}`}
                aria-invalid={!!showErr("subject")} />
              <div className="mt-1.5 flex items-start justify-between gap-3">
                {showErr("subject") ? <p className="text-[13px] text-[#B42318]">{errors.subject}</p> : <span />}
                <p className="text-[12px] text-bark/45 ml-auto">{form.subject.length}/80</p>
              </div>
            </div>

            <div>
              <label htmlFor="fb-message" className="mb-2 block font-body text-[12px] tracking-[0.12em] uppercase text-bark/75">Message <span className="text-clay">*</span></label>
              <textarea id="fb-message" name="message" rows={5} maxLength={1000} placeholder="Tell us what happened or how we can improve..."
                value={form.message}
                onChange={(e) => setField("message", e.target.value)}
                onBlur={() => touch("message")}
                className={`${inputBase} resize-y min-h-[140px] ${showErr("message") ? inputBad : inputOk}`}
                aria-invalid={!!showErr("message")} />
              <div className="mt-1.5 flex items-start justify-between gap-3">
                {showErr("message") ? <p className="text-[13px] text-[#B42318]">{errors.message}</p> : <span />}
                <p className="text-[12px] text-bark/45 ml-auto">{form.message.length}/1000</p>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4">
              <button type="submit" disabled={submitting}
                className="inline-flex items-center justify-center bg-espresso px-7 py-4 font-body text-[13px] tracking-[0.16em] uppercase text-cream transition-all duration-300 hover:bg-bark disabled:cursor-not-allowed disabled:opacity-60">
                {submitting ? "Submitting..." : "Submit feedback"}
              </button>
              <p className="text-[12px] leading-[1.7] text-bark/55">Your message will be reviewed by the admin team.</p>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
