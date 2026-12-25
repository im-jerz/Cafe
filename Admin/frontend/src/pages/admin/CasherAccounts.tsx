import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { Modal } from "../../components/ui/Modal";
import { ToastViewport, useToast } from "../../components/ui/Toast";
import { isAdminLoggedIn } from "../../lib/adminAuth";
import {
  archiveCasherAccount,
  createCasherAccount,
  deleteCasherAccount,
  fetchCasherAccounts,
  restoreCasherAccount,
  updateCasherAccount,
} from "../../lib/casherAccountStore";
import type { CasherAccount, CasherAccountInput } from "../../lib/casherAccountStore";

type FormState = {
  name: string;
  username: string;
  password: string;
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const emptyForm: FormState = { name: "", username: "", password: "" };

function isCommonPassword(pw: string) {
  const common = new Set(["password", "password1", "password123", "12345678", "123456789", "qwerty123", "admin123", "iloveyou", "welcome1", "letmein1", "abc12345"]);
  return common.has(pw.toLowerCase());
}

function validate(values: FormState, existing: CasherAccount[], currentId?: string): FormErrors {
  const errors: FormErrors = {};
  const name = values.name.trim();
  const username = values.username.trim();
  const password = values.password;

  if (!name) errors.name = "Name is required.";
  else if (name.length < 2) errors.name = "Name must be at least 2 characters.";
  else if (name.length > 60) errors.name = "Name must be at most 60 characters.";

  if (!username) errors.username = "Username is required.";
  else if (username.length < 3) errors.username = "Username must be at least 3 characters.";
  else if (username.length > 30) errors.username = "Username must be at most 30 characters.";
  else if (/\s/.test(username)) errors.username = "Username must not contain spaces.";
  else if (!/^[A-Za-z0-9._@-]+$/.test(username)) errors.username = "Username contains invalid characters.";
  else if (existing.some((a) => a.id !== currentId && a.username.toLowerCase() === username.toLowerCase())) {
    errors.username = "Username is already used.";
  }

  if (!password) errors.password = "Password is required.";
  else if (password.length < 8) errors.password = "Password must be at least 8 characters.";
  else if (password.length > 64) errors.password = "Password must be at most 64 characters.";
  else if (!/[A-Z]/.test(password)) errors.password = "Password must include a capital letter.";
  else if (!/[a-z]/.test(password)) errors.password = "Password must include a small letter.";
  else if (!/[0-9]/.test(password)) errors.password = "Password must include a number.";
  else if (!/[^A-Za-z0-9]/.test(password)) errors.password = "Password must include a special character.";
  else if (isCommonPassword(password)) errors.password = "Password is too common.";

  return errors;
}

export function CasherAccounts() {
  const loggedIn = isAdminLoggedIn();
  const { toasts, show, remove } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<CasherAccount[]>([]);
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({});

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CasherAccount | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [touched, setTouched] = useState<Partial<Record<keyof FormState, boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saving, setSaving] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<CasherAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CasherAccount | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchCasherAccounts();
      setRows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load casher accounts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const errors = useMemo(() => validate(form, rows, editing?.id), [form, rows, editing]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setTouched({});
    setSubmitAttempted(false);
    setFormOpen(true);
  };

  const openEdit = (account: CasherAccount) => {
    setEditing(account);
    setForm({ name: account.name, username: account.username, password: account.password });
    setTouched({});
    setSubmitAttempted(false);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setEditing(null);
    setForm(emptyForm);
    setTouched({});
    setSubmitAttempted(false);
  };

  const setField = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const markTouched = (key: keyof FormState) => setTouched((prev) => ({ ...prev, [key]: true }));
  const showError = (key: keyof FormState) => (submitAttempted || touched[key]) && errors[key];

  const onSave = async () => {
    if (saving) return;
    setSubmitAttempted(true);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    const payload: CasherAccountInput = {
      name: form.name.trim(),
      username: form.username.trim(),
      password: form.password,
      role: "Cashier",
    };

    try {
      if (editing) {
        const res = await updateCasherAccount(editing.id, payload);
        setRows((prev) => prev.map((r) => (r.id === editing.id ? res.account : r)));
        show("success", "Casher account updated.");
      } else {
        const res = await createCasherAccount(payload);
        setRows((prev) => [res.account, ...prev]);
        show("success", "Casher account added.");
      }
      closeForm();
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not save account.");
    } finally {
      setSaving(false);
    }
  };

  const doArchive = async () => {
    if (!archiveTarget || busyId) return;
    setBusyId(archiveTarget.id);
    try {
      const res = await archiveCasherAccount(archiveTarget.id);
      setRows((prev) => prev.map((r) => (r.id === archiveTarget.id ? res.account : r)));
      show("success", "Account archived. It can no longer be used for Casher login.");
      setArchiveTarget(null);
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not archive account.");
    } finally {
      setBusyId(null);
    }
  };

  const doRestore = async (account: CasherAccount) => {
    if (busyId) return;
    setBusyId(account.id);
    try {
      const res = await restoreCasherAccount(account.id);
      setRows((prev) => prev.map((r) => (r.id === account.id ? res.account : r)));
      show("success", "Account restored. It can now be used for Casher login.");
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not restore account.");
    } finally {
      setBusyId(null);
    }
  };

  const doDelete = async () => {
    if (!deleteTarget || busyId) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteCasherAccount(deleteTarget.id);
      setRows((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      show("success", "Archived account deleted.");
      setDeleteTarget(null);
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setBusyId(null);
    }
  };

  const inputBase = "w-full rounded-[10px] border bg-white px-3.5 py-2.5 font-body text-[15px] text-espresso outline-none transition-colors duration-200 placeholder:text-[#98A2B3] focus:border-[#C47A58]";
  const inputOk = "border-line";
  const inputErr = "border-[#FDA29B] bg-[#FFFBFA]";

  return (
    <AdminLayout
      title="Casher Account"
      subtitle="Manage the account used to log in to the Casher POS."
      actions={
        <button type="button" onClick={openAdd} className="inline-flex items-center justify-center rounded-[10px] bg-moss px-4 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31]">
          Add account
        </button>
      }
    >
      <ToastViewport toasts={toasts} onClose={remove} />

      <div className="flex flex-col gap-5">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <p className="text-[14px] font-medium text-[#667085]">Total accounts</p>
            <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-espresso">{loading ? "—" : rows.length}</p>
            <p className="mt-1.5 text-[14px] text-[#667085]">Casher POS accounts</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <p className="text-[14px] font-medium text-[#667085]">Active</p>
            <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-espresso">{loading ? "—" : rows.filter((r) => r.status === "Active").length}</p>
            <p className="mt-1.5 text-[14px] text-[#667085]">Can log in to Casher</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <p className="text-[14px] font-medium text-[#667085]">Archived</p>
            <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-espresso">{loading ? "—" : rows.filter((r) => r.status === "Archived").length}</p>
            <p className="mt-1.5 text-[14px] text-[#667085]">Cannot be used for login</p>
          </div>
        </section>

        {error && <p className="font-body text-[15px] text-[#D92D20]">{error}</p>}

        <section className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-line bg-[#F9FAFB] flex items-start justify-between gap-4">
            <div>
              <h2 className="text-[18px] font-semibold text-espresso">Account details</h2>
              <p className="mt-1 text-[14px] text-[#667085]">Active accounts can log in to Casher POS. Archived accounts cannot be used and can be deleted.</p>
            </div>
          </div>

          {loading ? (
            <div className="p-5 space-y-3 animate-pulse">
              <div className="h-4 w-40 rounded bg-[#F2F4F7]" />
              <div className="h-4 w-64 rounded bg-[#F2F4F7]" />
            </div>
          ) : rows.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <p className="font-body text-[17px] font-medium text-espresso">No casher account found.</p>
              <p className="mt-1.5 font-body text-[15px] text-[#667085]">Add an account so a cashier can log in to the POS.</p>
              <button type="button" onClick={openAdd} className="mt-4 inline-flex items-center justify-center rounded-[10px] bg-moss px-4 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31]">Add account</button>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {rows.map((account) => {
                const visible = !!showPassword[account.id];
                const busy = busyId === account.id;
                const isArchived = account.status === "Archived";
                return (
                  <div key={account.id} className="p-5 md:p-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#FBF1EC] text-moss text-[16px] font-semibold">
                          {(account.name || "C").charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <p className="text-[18px] font-semibold text-espresso">{account.name}</p>
                          <p className="mt-0.5 text-[14px] text-[#667085]">{account.id} · {account.role || "Cashier"}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-body text-[13px] font-medium ${isArchived ? "border-[#E4E7EC] bg-[#F9FAFB] text-[#667085]" : "border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]"}`}>
                          {account.status}
                        </span>
                        <button type="button" onClick={() => openEdit(account)} disabled={busy} className="inline-flex items-center justify-center rounded-lg border border-line bg-white px-3.5 py-2 font-body text-[14px] font-medium text-[#475467] hover:bg-[#F9FAFB] disabled:opacity-60">Edit</button>
                        {!isArchived ? (
                          <button type="button" onClick={() => setArchiveTarget(account)} disabled={busy} className="inline-flex items-center justify-center rounded-lg border border-[#FEDF89] bg-[#FFFAEB] px-3.5 py-2 font-body text-[14px] font-medium text-[#B54708] hover:bg-[#FFF6D8] disabled:opacity-60">Archive</button>
                        ) : (
                          <>
                            <button type="button" onClick={() => void doRestore(account)} disabled={busy} className="inline-flex items-center justify-center rounded-lg border border-[#ABEFC6] bg-[#ECFDF3] px-3.5 py-2 font-body text-[14px] font-medium text-[#067647] hover:bg-[#DCFCE7] disabled:opacity-60">Restore</button>
                            <button type="button" onClick={() => setDeleteTarget(account)} disabled={busy} className="inline-flex items-center justify-center rounded-lg border border-[#FECDCA] bg-white px-3.5 py-2 font-body text-[14px] font-medium text-[#B42318] hover:bg-[#FEF3F2] disabled:opacity-60">Delete</button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-line bg-[#F9FAFB] p-4">
                        <p className="text-[13px] text-[#667085] mb-1">Username</p>
                        <p className="font-body text-[16px] font-medium text-espresso break-words">{account.username}</p>
                      </div>
                      <div className="rounded-xl border border-line bg-[#F9FAFB] p-4">
                        <div className="flex items-center justify-between gap-3 mb-1">
                          <p className="text-[13px] text-[#667085]">Password</p>
                          <button type="button" onClick={() => setShowPassword((p) => ({ ...p, [account.id]: !p[account.id] }))} className="font-body text-[13px] font-medium text-[#9A5A3A] hover:text-[#7A452C]">
                            {visible ? "Hide" : "Show"}
                          </button>
                        </div>
                        <p className="font-body text-[16px] font-medium text-espresso break-words">{visible ? account.password : "•".repeat(Math.max(8, account.password.length))}</p>
                      </div>
                    </div>

                    <p className="mt-4 text-[13px] leading-[1.7] text-[#667085]">
                      {isArchived
                        ? "This account is archived. It cannot be used for Casher login. You can restore it or delete it permanently."
                        : "This account is active and can be used on the Casher POS login page (/login)."}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <Modal open={formOpen} title={editing ? "Edit casher account" : "Add casher account"} onClose={closeForm}>
        <div className="space-y-4">
          <div>
            <label htmlFor="casher-name" className="mb-1.5 block font-body text-[14px] font-medium text-[#344054]">Account name</label>
            <input id="casher-name" value={form.name} onChange={(e) => setField("name", e.target.value)} onBlur={() => markTouched("name")} placeholder="e.g. Cashier" className={`${inputBase} ${showError("name") ? inputErr : inputOk}`} />
            {showError("name") && <p className="mt-1.5 text-[13px] text-[#D92D20]">{errors.name}</p>}
          </div>
          <div>
            <label htmlFor="casher-username" className="mb-1.5 block font-body text-[14px] font-medium text-[#344054]">Username</label>
            <input id="casher-username" value={form.username} onChange={(e) => setField("username", e.target.value)} onBlur={() => markTouched("username")} placeholder="Enter username" className={`${inputBase} ${showError("username") ? inputErr : inputOk}`} autoComplete="off" />
            {showError("username") && <p className="mt-1.5 text-[13px] text-[#D92D20]">{errors.username}</p>}
          </div>
          <div>
            <label htmlFor="casher-password" className="mb-1.5 block font-body text-[14px] font-medium text-[#344054]">Password</label>
            <input id="casher-password" type="text" value={form.password} onChange={(e) => setField("password", e.target.value)} onBlur={() => markTouched("password")} placeholder="Enter password" className={`${inputBase} ${showError("password") ? inputErr : inputOk}`} autoComplete="off" />
            {showError("password") && <p className="mt-1.5 text-[13px] text-[#D92D20]">{errors.password}</p>}
            <p className="mt-1.5 text-[12px] leading-[1.6] text-[#667085]">Must have a capital letter, small letter, number, special character, and be 8-64 characters.</p>
          </div>
          <div className="flex items-center justify-end gap-3 pt-2">
            <button type="button" onClick={closeForm} disabled={saving} className="rounded-lg border border-line bg-white px-4 py-2.5 font-body text-[14px] font-medium text-[#475467] hover:bg-[#F9FAFB] disabled:opacity-60">Cancel</button>
            <button type="button" onClick={() => void onSave()} disabled={saving} className="rounded-lg bg-moss px-4 py-2.5 font-body text-[14px] font-medium text-white hover:bg-[#844C31] disabled:opacity-60">
              {saving ? "Saving..." : editing ? "Save changes" : "Add account"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={!!archiveTarget} title="Archive account" onClose={() => { if (!busyId) setArchiveTarget(null); }}>
        {archiveTarget && (
          <div className="space-y-5">
            <p className="font-body text-[15px] leading-[1.7] text-[#475467]">
              Archive <span className="font-medium text-espresso">{archiveTarget.name}</span> ({archiveTarget.username})? This account will no longer be able to log in to the Casher POS. You can delete it after archiving.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button type="button" onClick={() => setArchiveTarget(null)} disabled={!!busyId} className="rounded-lg border border-line bg-white px-4 py-2.5 font-body text-[14px] font-medium text-[#475467] hover:bg-[#F9FAFB] disabled:opacity-60">Cancel</button>
              <button type="button" onClick={() => void doArchive()} disabled={!!busyId} className="rounded-lg bg-[#B54708] px-4 py-2.5 font-body text-[14px] font-medium text-white hover:bg-[#93370D] disabled:opacity-60">
                {busyId ? "Archiving..." : "Archive account"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!deleteTarget} title="Delete account" onClose={() => { if (!busyId) setDeleteTarget(null); }}>
        {deleteTarget && (
          <div className="space-y-5">
            <p className="font-body text-[15px] leading-[1.7] text-[#475467]">
              Permanently delete <span className="font-medium text-espresso">{deleteTarget.name}</span> ({deleteTarget.username})? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={!!busyId} className="rounded-lg border border-line bg-white px-4 py-2.5 font-body text-[14px] font-medium text-[#475467] hover:bg-[#F9FAFB] disabled:opacity-60">Cancel</button>
              <button type="button" onClick={() => void doDelete()} disabled={!!busyId} className="rounded-lg bg-[#D92D20] px-4 py-2.5 font-body text-[14px] font-medium text-white hover:bg-[#B42318] disabled:opacity-60">
                {busyId ? "Deleting..." : "Delete account"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
