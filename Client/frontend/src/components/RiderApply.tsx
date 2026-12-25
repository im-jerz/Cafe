import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { API_BASE } from "../lib/api";

type Form = {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  phone: string;
  birthdate: string;
  address: string;
  vehicleType: string;
  licenseNumber: string;
  availability: string;
  message: string;
};
type Errors = Partial<Record<keyof Form | "licenseFile", string>>;

const empty: Form = {
  firstName: "",
  middleName: "",
  lastName: "",
  email: "",
  phone: "",
  birthdate: "",
  address: "",
  vehicleType: "",
  licenseNumber: "",
  availability: "",
  message: "",
};

const vehicleTypes = ["Motorcycle", "Bicycle", "Car"];
const availabilityOptions = ["Full-time", "Part-time", "Weekends only"];
const DRAFT_KEY = "hiraya_rider_apply_draft_v1";
const LICENSE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const LICENSE_MAX_BYTES = 2 * 1024 * 1024;

function capFirst(value: string) {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function sanitizeNameInput(value: string) {
  let v = value.replace(/[^A-Za-z'. ]/g, "");
  v = v.replace(/^ +/, "");
  const parts = v.split(" ");
  if (parts.length > 2) v = parts[0] + " " + parts.slice(1).join("");
  let quote = 0;
  let dot = 0;
  v = v
    .split("")
    .filter((ch) => {
      if (ch === "'") { quote++; return quote <= 1; }
      if (ch === ".") { dot++; return dot <= 1; }
      return true;
    })
    .join("");
  v = v.slice(0, 30);
  return capFirst(v);
}

function validateName(value: string, label: string, required: boolean): string | undefined {
  const v = value.trim();
  if (!required && !v) return undefined;
  if (required && !v) return `${label} is required.`;
  if (v.length <= 3) return `${label} must be more than 3 characters.`;
  if (v.length > 30) return `${label} must be 30 characters or less.`;
  if (/^[ ]/.test(value)) return `${label} cannot start with a space.`;
  if (/\s{2,}/.test(value) || (value.match(/ /g) || []).length > 1) return `${label} can contain only one space.`;
  if (/[0-9]/.test(v)) return `${label} cannot contain numbers.`;
  if (/[^A-Za-z'. ]/.test(v)) return `${label} can only contain letters, a single quote, or a period.`;
  if ((v.match(/'/g) || []).length > 1) return `${label} can contain only one single quote.`;
  if ((v.match(/\./g) || []).length > 1) return `${label} can contain only one period.`;
  if (!/^[A-Z]/.test(v)) return `${label} must start with a capital letter.`;
  return undefined;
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

function validate(form: Form, licenseFile: File | null): Errors {
  const e: Errors = {};
  const fn = validateName(form.firstName, "First name", true);
  const mn = validateName(form.middleName, "Middle name", false);
  const ln = validateName(form.lastName, "Last name", true);
  if (fn) e.firstName = fn;
  if (mn) e.middleName = mn;
  if (ln) e.lastName = ln;

  const email = form.email.trim().toLowerCase();
  if (!email) e.email = "Email is required.";
  else if (email.length > 254) e.email = "Email must be 254 characters or less.";
  else if (/\s/.test(email)) e.email = "Email cannot contain spaces.";
  else if ((email.match(/@/g) || []).length !== 1) e.email = "Email must contain exactly one @ symbol.";
  else if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) e.email = "Please enter a valid email address.";

  const phone = form.phone.trim();
  if (!phone || phone === "09") e.phone = "Phone number is required.";
  else if (!/^09\d{9}$/.test(phone)) e.phone = "Phone number must start with 09 and be exactly 11 digits.";

  if (!form.birthdate) e.birthdate = "Birthdate is required.";
  else {
    const age = calcAge(form.birthdate);
    if (age < 0) e.birthdate = "Please enter a valid birthdate.";
    else if (age < 18) e.birthdate = "Applicant must be at least 18 years old.";
    else if (age > 60) e.birthdate = "Applicant must be 60 years old or below.";
  }

  const address = form.address.trim();
  if (!address) e.address = "Address is required.";
  else if (address.length < 10) e.address = "Please enter your complete address.";
  else if (address.length > 200) e.address = "Address must be 200 characters or less.";

  if (!form.vehicleType) e.vehicleType = "Please select a vehicle type.";
  if (!form.licenseNumber.trim()) e.licenseNumber = "License number is required.";
  else if (!/^[A-Za-z0-9-]{5,20}$/.test(form.licenseNumber.trim())) e.licenseNumber = "License number must be 5-20 characters (letters, numbers, or hyphens only).";
  if (!form.availability) e.availability = "Please select your availability.";
  if (form.message.length > 300) e.message = "Message must be 300 characters or less.";

  if (!licenseFile) e.licenseFile = "Driver's license photo is required.";
  else if (!LICENSE_TYPES.includes(licenseFile.type)) e.licenseFile = "Driver's license must be a JPG, PNG, or WEBP image.";
  else if (licenseFile.size > LICENSE_MAX_BYTES) e.licenseFile = "Driver's license image must be 2MB or smaller.";

  return e;
}

function loadDraft(): Partial<Form> {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { data?: Partial<Form>; savedAt?: number };
    if (!parsed || typeof parsed !== "object" || !parsed.data) return {};
    // expire drafts after 7 days
    if (parsed.savedAt && Date.now() - parsed.savedAt > 7 * 24 * 60 * 60 * 1000) {
      localStorage.removeItem(DRAFT_KEY);
      return {};
    }
    const d = parsed.data;
    const out: Partial<Form> = {};
    for (const k of Object.keys(empty) as (keyof Form)[]) {
      if (typeof d[k] === "string") out[k] = d[k] as string;
    }
    return out;
  } catch {
    return {};
  }
}

function saveDraft(form: Form) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: form, savedAt: Date.now() }));
  } catch {
    // ignore storage errors
  }
}

function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
}

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  if (file.size <= 900 * 1024) return file; // already small enough

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read the selected image."));
      el.src = objectUrl;
    });

    const maxDim = 1600;
    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      const scale = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const targetType = file.type === "image/png" ? "image/jpeg" : file.type;
    let quality = 0.82;
    let blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, targetType, quality));
    while (blob && blob.size > LICENSE_MAX_BYTES && quality > 0.5) {
      quality -= 0.08;
      blob = await new Promise((resolve) => canvas.toBlob(resolve, targetType, quality));
    }
    if (!blob) return file;
    if (blob.size > file.size) return file;
    const ext = targetType === "image/png" ? "png" : targetType === "image/webp" ? "webp" : "jpg";
    const name = file.name.replace(/\.[^.]+$/, "") + `.${ext}`;
    return new File([blob], name, { type: targetType, lastModified: Date.now() });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type Toast = { kind: "success" | "error" | "info"; message: string } | null;

export function RiderApply() {
  const [form, setForm] = useState<Form>(() => ({ ...empty, ...loadDraft() }));
  const [touched, setTouched] = useState<Partial<Record<keyof Form | "licenseFile", boolean>>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [successId, setSuccessId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [licensePreview, setLicensePreview] = useState<string>("");
  const [licenseInputKey, setLicenseInputKey] = useState(0);
  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (Object.keys(touched).length > 0) setErrors(validate(form, licenseFile));
  }, [form, touched, licenseFile]);

  // auto-save draft (debounced)
  useEffect(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveDraft(form), 400);
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
  }, [form]);

  // warn on unload when there are unsaved draft changes
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      const hasData = Object.values(form).some((v) => String(v).trim() !== "") || !!licenseFile;
      if (hasData && !successId) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [form, licenseFile, successId]);

  useEffect(() => {
    return () => { if (licensePreview.startsWith("blob:")) URL.revokeObjectURL(licensePreview); };
  }, [licensePreview]);

  const age = useMemo(() => (form.birthdate ? calcAge(form.birthdate) : null), [form.birthdate]);

  const set = (k: keyof Form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const blur = (k: keyof Form | "licenseFile") => setTouched((t) => ({ ...t, [k]: true }));

  const onPhoneFocus = () => { setForm((f) => ({ ...f, phone: f.phone || "09" })); };
  const onPhoneChange = (value: string) => {
    let digits = value.replace(/\D/g, "");
    if (!digits.startsWith("09")) { digits = "09" + digits.replace(/^0+/, "").replace(/^9/, ""); }
    digits = digits.slice(0, 11);
    if (digits.length < 2) digits = "09";
    set("phone", digits);
  };
  const onPhoneBlur = () => {
    blur("phone");
    setForm((f) => ({ ...f, phone: f.phone === "09" ? "" : f.phone }));
  };

  const onLicenseChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setTouched((t) => ({ ...t, licenseFile: true }));
    if (!file) {
      setLicenseFile(null);
      setLicensePreview("");
      return;
    }
    if (!LICENSE_TYPES.includes(file.type)) {
      setLicenseFile(null);
      setLicensePreview("");
      setErrors((prev) => ({ ...prev, licenseFile: "Driver's license must be a JPG, PNG, or WEBP image." }));
      return;
    }
    if (file.size > LICENSE_MAX_BYTES) {
      // allow it to be picked but show error; compression may reduce it
      setLicenseFile(file);
      setLicensePreview((prev) => { if (prev.startsWith("blob:")) URL.revokeObjectURL(prev); return URL.createObjectURL(file); });
      setErrors((prev) => ({ ...prev, licenseFile: "Driver's license image must be 2MB or smaller. We'll try to compress it on submit." }));
      return;
    }
    setLicenseFile(file);
    setLicensePreview((prev) => { if (prev.startsWith("blob:")) URL.revokeObjectURL(prev); return URL.createObjectURL(file); });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setTouched({
      firstName: true, middleName: true, lastName: true, email: true, phone: true,
      birthdate: true, address: true, vehicleType: true, licenseNumber: true, availability: true, message: true, licenseFile: true,
    });
    const next = validate(form, licenseFile);
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setToast({ kind: "error", message: "Please fix the highlighted fields before submitting." });
      return;
    }
    if (!licenseFile) return;

    setSubmitting(true);
    try {
      // 1) compress then upload license image
      const compressed = await compressImage(licenseFile);
      if (!LICENSE_TYPES.includes(compressed.type)) throw new Error("Driver's license must be a JPG, PNG, or WEBP image.");
      if (compressed.size > LICENSE_MAX_BYTES) throw new Error("Driver's license image is too large. Please use an image 2MB or smaller.");

      const fd = new FormData();
      fd.append("file", compressed);
      const uploadRes = await fetch(`${API_BASE}/api/rider-applications/upload-license`, { method: "POST", body: fd });
      const uploadData = await uploadRes.json().catch(() => null);
      if (!uploadRes.ok) throw new Error((uploadData && (uploadData.message || uploadData.error)) || "Could not upload driver's license photo.");

      // 2) submit application
      const res = await fetch(`${API_BASE}/api/rider-applications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          licenseNumber: form.licenseNumber.trim().toUpperCase(),
          licenseProofUrl: uploadData.url,
          licenseProofFilename: uploadData.filename,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error((data && (data.message || data.error)) || "Could not submit application.");

      setSuccessId(data?.application?.id || "submitted");
      setForm(empty);
      setTouched({});
      setErrors({});
      setLicenseFile(null);
      setLicensePreview((prev) => { if (prev.startsWith("blob:")) URL.revokeObjectURL(prev); return ""; });
      setLicenseInputKey((k) => k + 1);
      clearDraft();
      setToast({ kind: "success", message: "Application submitted successfully. We'll review it soon." });
    } catch (err) {
      setToast({ kind: "error", message: err instanceof Error ? err.message : "Could not submit application." });
    } finally {
      setSubmitting(false);
    }
  };

  const input = "w-full border bg-white/75 px-4 py-3 font-body text-[14px] text-espresso outline-none transition-all duration-300 placeholder:text-bark/35 focus:border-bark focus:bg-white";
  const ok = "border-line";
  const bad = "border-[#D86A5A] bg-[#FFF8F7]";
  const label = "block mb-2 font-body text-[12px] tracking-[0.1em] uppercase text-bark/65";
  const errText = "mt-2 font-body text-[12px] text-[#A04A3A]";
  const maxBirthday = new Date(new Date().getFullYear() - 18, new Date().getMonth(), new Date().getDate()).toISOString().slice(0, 10);
  const minBirthday = new Date(new Date().getFullYear() - 60, new Date().getMonth(), new Date().getDate()).toISOString().slice(0, 10);

  return (
    <section id="apply-rider" className="bg-[#F3EEE8] text-espresso">
      <div className="mx-auto max-w-[1600px] px-6 md:px-10 py-16 md:py-24">
        <div className="max-w-[1280px] mx-auto grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-10 lg:gap-14 items-start">
          <div className="reveal">
            <p className="font-body text-[11px] tracking-[0.28em] uppercase text-clay mb-3">06 / Join the team</p>
            <h2 className="font-display text-[clamp(36px,5vw,62px)] leading-[0.96] tracking-[-0.02em] text-espresso">
              Deliver warmth,
              <span className="block italic text-clay">one cup at a time.</span>
            </h2>
            <p className="mt-6 font-body text-[15px] leading-[1.9] text-bark/72 max-w-[460px]">
              Want to be part of Hiraya Café? Apply as a rider and help us bring freshly made coffee and pastries to our customers.
            </p>
            <div className="mt-8 space-y-4 border-t border-line/80 pt-6">
              {[
                ["Flexible schedule", "Choose full-time, part-time, or weekends only."],
                ["Community-first", "Be part of a local cafe team that values care and reliability."],
                ["Simple application", "Fill out the form and upload your driver's license for verification."],
              ].map(([title, desc]) => (
                <div key={title}>
                  <p className="font-body text-[14px] text-espresso">{title}</p>
                  <p className="mt-1 font-body text-[13px] leading-[1.8] text-bark/65">{desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#FBF8F3] border border-line/80 p-6 md:p-8 reveal reveal-delay-1">
            <p className="font-body text-[11px] tracking-[0.28em] uppercase text-clay mb-3">Rider application</p>
            <h3 className="font-display text-[34px] leading-[1.1] text-espresso">Apply as a rider</h3>
            <p className="mt-3 font-body text-[14px] leading-[1.8] text-bark/70 max-w-[560px]">
              Complete the form below. Fields marked optional can be left blank. Your driver&apos;s license photo is required for verification.
            </p>

            {successId && (
              <div className="mt-6 border border-[#B9D2AA] bg-[#F3F8F1] px-5 py-4 text-[#3F5A34]">
                <p className="font-body text-[14px] leading-[1.8]">
                  <span className="font-medium">Application submitted.</span> Reference ID: <span className="font-mono">{successId}</span>. We&apos;ll contact you after review.
                </p>
              </div>
            )}

            <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={label} htmlFor="r-first">First name</label>
                  <input id="r-first" className={`${input} ${touched.firstName && errors.firstName ? bad : ok}`} value={form.firstName} onChange={(e) => set("firstName", sanitizeNameInput(e.target.value))} onBlur={() => blur("firstName")} placeholder="Juan" maxLength={30} />
                  {touched.firstName && errors.firstName && <p className={errText}>{errors.firstName}</p>}
                </div>
                <div>
                  <label className={label} htmlFor="r-middle">Middle name <span className="normal-case tracking-normal text-bark/40">(optional)</span></label>
                  <input id="r-middle" className={`${input} ${touched.middleName && errors.middleName ? bad : ok}`} value={form.middleName} onChange={(e) => set("middleName", sanitizeNameInput(e.target.value))} onBlur={() => blur("middleName")} placeholder="Santos" maxLength={30} />
                  {touched.middleName && errors.middleName && <p className={errText}>{errors.middleName}</p>}
                </div>
                <div>
                  <label className={label} htmlFor="r-last">Last name</label>
                  <input id="r-last" className={`${input} ${touched.lastName && errors.lastName ? bad : ok}`} value={form.lastName} onChange={(e) => set("lastName", sanitizeNameInput(e.target.value))} onBlur={() => blur("lastName")} placeholder="Dela Cruz" maxLength={30} />
                  {touched.lastName && errors.lastName && <p className={errText}>{errors.lastName}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={label} htmlFor="r-email">Email address</label>
                  <input id="r-email" type="email" className={`${input} ${touched.email && errors.email ? bad : ok}`} value={form.email} onChange={(e) => set("email", e.target.value.toLowerCase().replace(/\s/g, ""))} onBlur={() => blur("email")} placeholder="juan.delacruz@email.com" maxLength={254} autoComplete="email" />
                  {touched.email && errors.email && <p className={errText}>{errors.email}</p>}
                </div>
                <div>
                  <label className={label} htmlFor="r-phone">Phone number</label>
                  <input id="r-phone" inputMode="numeric" className={`${input} ${touched.phone && errors.phone ? bad : ok}`} value={form.phone} onFocus={onPhoneFocus} onChange={(e) => onPhoneChange(e.target.value)} onBlur={onPhoneBlur} placeholder="09XXXXXXXXX" maxLength={11} />
                  {touched.phone && errors.phone && <p className={errText}>{errors.phone}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={label} htmlFor="r-bday">Birthdate</label>
                  <input id="r-bday" type="date" className={`${input} ${touched.birthdate && errors.birthdate ? bad : ok}`} value={form.birthdate} onChange={(e) => set("birthdate", e.target.value)} onBlur={() => blur("birthdate")} min={minBirthday} max={maxBirthday} />
                  <p className="mt-2 font-body text-[11px] text-bark/50">Applicant must be 18 to 60 years old.{age !== null && age >= 0 ? ` (Age: ${age})` : ""}</p>
                  {touched.birthdate && errors.birthdate && <p className={errText}>{errors.birthdate}</p>}
                </div>
                <div>
                  <label className={label} htmlFor="r-vehicle">Vehicle type</label>
                  <select id="r-vehicle" className={`${input} ${touched.vehicleType && errors.vehicleType ? bad : ok}`} value={form.vehicleType} onChange={(e) => set("vehicleType", e.target.value)} onBlur={() => blur("vehicleType")}>
                    <option value="">Select vehicle type</option>
                    {vehicleTypes.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                  {touched.vehicleType && errors.vehicleType && <p className={errText}>{errors.vehicleType}</p>}
                </div>
              </div>

              <div>
                <label className={label} htmlFor="r-address">Complete address</label>
                <textarea id="r-address" rows={3} className={`${input} ${touched.address && errors.address ? bad : ok} resize-y`} value={form.address} onChange={(e) => set("address", e.target.value.slice(0, 200))} onBlur={() => blur("address")} placeholder="House no., street, barangay, city" maxLength={200} />
                <div className="mt-2 flex items-start justify-between gap-3">
                  {touched.address && errors.address ? <p className="font-body text-[12px] text-[#A04A3A]">{errors.address}</p> : <span />}
                  <span className="font-body text-[11px] text-bark/45 ml-auto">{form.address.length}/200</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={label} htmlFor="r-license">License number</label>
                  <input id="r-license" className={`${input} ${touched.licenseNumber && errors.licenseNumber ? bad : ok}`} value={form.licenseNumber} onChange={(e) => set("licenseNumber", e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20))} onBlur={() => blur("licenseNumber")} placeholder="e.g. D01-23-456789" maxLength={20} />
                  {touched.licenseNumber && errors.licenseNumber && <p className={errText}>{errors.licenseNumber}</p>}
                </div>
                <div>
                  <label className={label} htmlFor="r-avail">Availability</label>
                  <select id="r-avail" className={`${input} ${touched.availability && errors.availability ? bad : ok}`} value={form.availability} onChange={(e) => set("availability", e.target.value)} onBlur={() => blur("availability")}>
                    <option value="">Select availability</option>
                    {availabilityOptions.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                  {touched.availability && errors.availability && <p className={errText}>{errors.availability}</p>}
                </div>
              </div>

              <div>
                <label className={label} htmlFor="r-license-photo">Driver&apos;s license photo <span className="normal-case tracking-normal text-bark/40">(proof)</span></label>
                <div className={`border bg-white/75 p-4 ${touched.licenseFile && errors.licenseFile ? "border-[#D86A5A] bg-[#FFF8F7]" : "border-line"}`}>
                  <input
                    key={licenseInputKey}
                    id="r-license-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    onChange={onLicenseChange}
                    onBlur={() => blur("licenseFile")}
                    className="block w-full font-body text-[13px] text-bark file:mr-4 file:border file:border-line file:bg-cream file:px-3 file:py-2 file:font-body file:text-[12px] file:text-espresso hover:file:bg-sand"
                  />
                  <p className="mt-3 font-body text-[12px] leading-[1.7] text-bark/60">
                    Upload a clear photo of your driver&apos;s license. Accepted: JPG, PNG, WEBP. Max size: 2MB. The image will be compressed before upload.
                  </p>
                  {licensePreview && (
                    <div className="mt-4 border border-line bg-cream/40 p-3">
                      <p className="font-body text-[11px] tracking-[0.1em] uppercase text-bark/55 mb-2">Selected photo</p>
                      <img src={licensePreview} alt="Driver's license preview" className="max-h-[220px] w-auto max-w-full border border-line/80 object-contain bg-white" />
                      <p className="mt-2 font-body text-[12px] text-bark/60 break-all">{licenseFile?.name}</p>
                    </div>
                  )}
                </div>
                {touched.licenseFile && errors.licenseFile && <p className={errText}>{errors.licenseFile}</p>}
              </div>

              <div>
                <label className={label} htmlFor="r-msg">Message <span className="normal-case tracking-normal text-bark/40">(optional)</span></label>
                <textarea id="r-msg" rows={3} className={`${input} ${touched.message && errors.message ? bad : ok} resize-y`} value={form.message} onChange={(e) => set("message", e.target.value.slice(0, 300))} onBlur={() => blur("message")} placeholder="Tell us a bit about yourself or your riding experience." maxLength={300} />
                <div className="mt-2 flex items-start justify-between gap-3">
                  {touched.message && errors.message ? <p className="font-body text-[12px] text-[#A04A3A]">{errors.message}</p> : <span />}
                  <span className="font-body text-[11px] text-bark/45 ml-auto">{form.message.length}/300</span>
                </div>
              </div>

              <button type="submit" disabled={submitting} className="w-full bg-espresso px-6 py-4 font-body text-[13px] tracking-[0.18em] uppercase text-cream transition-all duration-300 hover:bg-bark disabled:cursor-not-allowed disabled:opacity-60">
                {submitting ? "Submitting application..." : "Submit rider application"}
              </button>
              <p className="font-body text-[11px] leading-[1.7] text-bark/50">By submitting, you confirm the information provided is accurate and complete.</p>
            </form>
          </div>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-6 right-6 z-[70] max-w-[340px]" role="status" aria-live="polite">
          <div className={`border px-4 py-3 shadow-[0_10px_30px_rgba(44,30,18,0.12)] font-body text-[14px] leading-[1.6] ${
            toast.kind === "success" ? "border-[#B9D2AA] bg-[#F3F8F1] text-[#3F5A34]" :
            toast.kind === "error" ? "border-[#D89A8C] bg-[#FDF4F2] text-[#8F3D2E]" :
            "border-[#C9C2B8] bg-[#FAF7F2] text-[#5C3D2E]"
          }`}>
            {toast.message}
          </div>
        </div>
      )}
    </section>
  );
}
