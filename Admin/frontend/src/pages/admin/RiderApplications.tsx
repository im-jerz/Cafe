import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { Modal } from "../../components/ui/Modal";
import { ToastViewport, useToast } from "../../components/ui/Toast";
import { isAdminLoggedIn } from "../../lib/adminAuth";
import { fetchRiderApplications, formatDate, formatDateTime, hireRiderApplication, rejectRiderApplication } from "../../lib/riderApplicationsStore";
import type { RiderApplication } from "../../lib/riderApplicationsStore";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001";

export function RiderApplications() {
  const loggedIn = isAdminLoggedIn();
  const { toasts, show, remove } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<RiderApplication[]>([]);
  const [search, setSearch] = useState("");
  const [vehicleFilter, setVehicleFilter] = useState("All");
  const [availabilityFilter, setAvailabilityFilter] = useState("All");
  const [selected, setSelected] = useState<RiderApplication | null>(null);
  const [confirmHire, setConfirmHire] = useState<RiderApplication | null>(null);
  const [confirmReject, setConfirmReject] = useState<RiderApplication | null>(null);
  const [hiringId, setHiringId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchRiderApplications();
      setRows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load rider applications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const hay = [r.id, r.fullName, r.firstName, r.middleName, r.lastName, r.email, r.phone, r.address, r.vehicleType, r.licenseNumber, r.availability, r.status].join(" ").toLowerCase();
      const matchQ = !q || hay.includes(q);
      const matchVehicle = vehicleFilter === "All" || r.vehicleType === vehicleFilter;
      const matchAvail = availabilityFilter === "All" || r.availability === availabilityFilter;
      return matchQ && matchVehicle && matchAvail;
    });
  }, [rows, search, vehicleFilter, availabilityFilter]);

  const doHire = async () => {
    if (!confirmHire || hiringId) return;
    setHiringId(confirmHire.id);
    try {
      const res = await hireRiderApplication(confirmHire.id);
      setRows((prev) => prev.map((r) => (r.id === confirmHire.id ? { ...r, ...res.application, status: "Hired" } : r)));
      setSelected((prev) => (prev && prev.id === confirmHire.id ? { ...prev, ...res.application, status: "Hired" } : prev));
      setConfirmHire(null);
      const preview = res.email?.previewUrl ? ` Preview: ${res.email.previewUrl}` : "";
      show("success", `Rider hired. Credentials email sent to ${res.email?.to || confirmHire.email}.${preview}`);
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not hire rider.");
    } finally {
      setHiringId(null);
    }
  };

  const doReject = async () => {
    if (!confirmReject || rejectingId) return;
    setRejectingId(confirmReject.id);
    try {
      const res = await rejectRiderApplication(confirmReject.id);
      setRows((prev) => prev.map((r) => (r.id === confirmReject.id ? { ...r, ...res.application, status: "Rejected" } : r)));
      setSelected((prev) => (prev && prev.id === confirmReject.id ? { ...prev, ...res.application, status: "Rejected" } : prev));
      setConfirmReject(null);
      show("success", `Application rejected for ${confirmReject.fullName || confirmReject.email}.`);
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not reject application.");
    } finally {
      setRejectingId(null);
    }
  };

  if (!loggedIn) return <Navigate to="/login" replace />;

  const input = "w-full rounded-[10px] border border-line bg-white px-3.5 py-2.5 font-body text-[15px] text-espresso outline-none transition-colors duration-200 placeholder:text-[#98A2B3] focus:border-[#C47A58] focus:bg-white";
  const th = "py-3 px-4 font-body text-[13px] font-medium text-[#667085]";
  const statusClass = (status?: string) => {
    if (status === "Hired") return "border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]";
    if (status === "Rejected") return "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]";
    return "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]";
  };
  const statusLabel = (status?: string) => {
    if (status === "Hired") return "Hired";
    if (status === "Rejected") return "Rejected";
    return "Pending review";
  };

  return (
    <AdminLayout title="Rider Applications" subtitle="Review rider applications submitted from the client website.">
      <ToastViewport toasts={toasts} onClose={remove} />
      <div className="flex flex-col gap-5">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <p className="text-[14px] font-medium text-[#667085]">Pending review</p>
            <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-espresso">
              {loading ? "—" : rows.filter((r) => r.status !== "Hired" && r.status !== "Rejected").length}
            </p>
            <p className="mt-1.5 text-[14px] text-[#667085]">Applications waiting for a decision</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <p className="text-[14px] font-medium text-[#667085]">Hired riders</p>
            <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-espresso">{loading ? "—" : rows.filter((r) => r.status === "Hired").length}</p>
            <p className="mt-1.5 text-[14px] text-[#667085]">Approved and emailed</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <p className="text-[14px] font-medium text-[#667085]">Total applications</p>
            <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-espresso">{loading ? "—" : rows.length}</p>
            <p className="mt-1.5 text-[14px] text-[#667085]">{loading ? "All rider submissions" : rows[0] ? `Latest: ${formatDate(rows[0].createdAt)}` : "No applications yet"}</p>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-white p-4 md:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div className="flex flex-col xl:flex-row xl:items-end gap-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 flex-1">
              <div>
                <label htmlFor="rider-search" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Search</label>
                <input id="rider-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email, phone, license..." className={input} />
              </div>
              <div>
                <label htmlFor="rider-vehicle" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Vehicle type</label>
                <select id="rider-vehicle" value={vehicleFilter} onChange={(e) => setVehicleFilter(e.target.value)} className={input}>
                  <option value="All">All vehicles</option>
                  <option value="Motorcycle">Motorcycle</option>
                  <option value="Bicycle">Bicycle</option>
                  <option value="Car">Car</option>
                </select>
              </div>
              <div>
                <label htmlFor="rider-avail" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Availability</label>
                <select id="rider-avail" value={availabilityFilter} onChange={(e) => setAvailabilityFilter(e.target.value)} className={input}>
                  <option value="All">All availability</option>
                  <option value="Full-time">Full-time</option>
                  <option value="Part-time">Part-time</option>
                  <option value="Weekends only">Weekends only</option>
                </select>
              </div>
            </div>
            <button type="button" onClick={() => void load()} className="inline-flex items-center justify-center rounded-[10px] border border-line bg-white px-4 py-2.5 font-body text-[15px] text-[#475467] hover:border-[#98A2B3] hover:bg-[#F9FAFB] hover:text-espresso shrink-0">Refresh</button>
          </div>
        </section>

        {error && <p className="font-body text-[15px] text-[#D92D20]">{error}</p>}

        <div className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[1050px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left bg-[#F9FAFB]">
                  <th className={th}>Applicant</th>
                  <th className={th}>Contact</th>
                  <th className={th}>Vehicle</th>
                  <th className={th}>Availability</th>
                  <th className={th}>Applied</th>
                  <th className={th}>Status</th>
                  <th className={th}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-line animate-pulse">
                      {Array.from({ length: 7 }).map((__, j) => <td key={j} className="py-4 px-4"><div className="h-4 rounded bg-[#F2F4F7] w-24" /></td>)}
                    </tr>
                  ))
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-14 px-6 text-center">
                      <p className="font-body text-[17px] font-medium text-espresso">{rows.length === 0 ? "No rider applications yet." : "No applications found."}</p>
                      <p className="mt-1.5 font-body text-[15px] text-[#667085]">{rows.length === 0 ? "Applications submitted from the client website will appear here." : "Try a different search or filter."}</p>
                    </td>
                  </tr>
                ) : filtered.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-b-0 hover:bg-[#F9FAFB] transition-colors">
                    <td className="py-3.5 px-4 cursor-pointer" onClick={() => setSelected(r)}>
                      <p className="font-body text-[15px] font-medium text-espresso">{r.fullName || `${r.firstName} ${r.lastName}`}</p>
                      <p className="mt-0.5 font-body text-[13px] text-[#667085]">{r.id}</p>
                    </td>
                    <td className="py-3.5 px-4 cursor-pointer" onClick={() => setSelected(r)}>
                      <p className="font-body text-[15px] text-[#344054]">{r.email}</p>
                      <p className="mt-0.5 font-body text-[14px] text-[#667085]">{r.phone}</p>
                    </td>
                    <td className="py-3.5 px-4 font-body text-[15px] text-[#475467]">{r.vehicleType}</td>
                    <td className="py-3.5 px-4 font-body text-[15px] text-[#475467]">{r.availability}</td>
                    <td className="py-3.5 px-4 font-body text-[14px] text-[#667085]">{formatDateTime(r.createdAt)}</td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-body text-[13px] font-medium ${statusClass(r.status)}`}>{statusLabel(r.status)}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      {r.status === "Hired" ? (
                        <span className="font-body text-[14px] text-[#067647] font-medium">Hired</span>
                      ) : r.status === "Rejected" ? (
                        <span className="font-body text-[14px] text-[#B42318] font-medium">Rejected</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmHire(r)}
                            disabled={hiringId === r.id || rejectingId === r.id}
                            className="inline-flex items-center justify-center rounded-lg bg-moss px-3.5 py-2 font-body text-[14px] font-medium text-white hover:bg-[#844C31] disabled:opacity-60"
                          >
                            {hiringId === r.id ? "Hiring..." : "Hire"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReject(r)}
                            disabled={hiringId === r.id || rejectingId === r.id}
                            className="inline-flex items-center justify-center rounded-lg border border-[#FECDCA] bg-white px-3.5 py-2 font-body text-[14px] font-medium text-[#B42318] hover:bg-[#FEF3F2] disabled:opacity-60"
                          >
                            {rejectingId === r.id ? "Rejecting..." : "Reject"}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden p-4 space-y-3">
            {loading ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="rounded-xl border border-line bg-white p-4 animate-pulse h-28" />)
            : filtered.length === 0 ? (
              <div className="py-10 text-center">
                <p className="font-body text-[17px] font-medium text-espresso">{rows.length === 0 ? "No rider applications yet." : "No applications found."}</p>
                <p className="mt-1.5 font-body text-[15px] text-[#667085]">{rows.length === 0 ? "Applications submitted from the client website will appear here." : "Try a different search or filter."}</p>
              </div>
            ) : filtered.map((r) => (
              <div key={r.id} className="w-full text-left rounded-xl border border-line bg-white p-4">
                <button type="button" className="w-full text-left" onClick={() => setSelected(r)}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-body text-[16px] font-medium text-espresso">{r.fullName || `${r.firstName} ${r.lastName}`}</p>
                      <p className="mt-0.5 font-body text-[14px] text-[#667085]">{r.email}</p>
                    </div>
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-body text-[13px] font-medium ${statusClass(r.status)}`}>{statusLabel(r.status)}</span>
                  </div>
                  <p className="mt-2 font-body text-[14px] text-[#667085]">{r.vehicleType} · {r.availability}</p>
                </button>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="font-body text-[14px] text-[#98A2B3]">{formatDateTime(r.createdAt)}</p>
                  {r.status !== "Hired" && r.status !== "Rejected" && (
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setConfirmHire(r)} disabled={hiringId === r.id || rejectingId === r.id} className="inline-flex items-center justify-center rounded-lg bg-moss px-3.5 py-2 font-body text-[14px] font-medium text-white hover:bg-[#844C31] disabled:opacity-60">
                        {hiringId === r.id ? "Hiring..." : "Hire"}
                      </button>
                      <button type="button" onClick={() => setConfirmReject(r)} disabled={hiringId === r.id || rejectingId === r.id} className="inline-flex items-center justify-center rounded-lg border border-[#FECDCA] bg-white px-3.5 py-2 font-body text-[14px] font-medium text-[#B42318] hover:bg-[#FEF3F2] disabled:opacity-60">
                        {rejectingId === r.id ? "Rejecting..." : "Reject"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal open={!!selected} title="Rider application details" onClose={() => setSelected(null)} wide>
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-body text-[15px]">
              <div><p className="text-[13px] text-[#667085] mb-0.5">Application ID</p><p className="text-espresso">{selected.id}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Status</p><p className="text-espresso">{statusLabel(selected.status)}</p></div>
              <div className="sm:col-span-2"><p className="text-[13px] text-[#667085] mb-0.5">Full name</p><p className="text-espresso">{selected.fullName || `${selected.firstName} ${selected.middleName || ""} ${selected.lastName}`.replace(/\s+/g, " ").trim()}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">First name</p><p className="text-espresso">{selected.firstName}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Middle name</p><p className="text-espresso">{selected.middleName || "-"}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Last name</p><p className="text-espresso">{selected.lastName}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Email</p><p className="text-espresso break-words">{selected.email}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Phone</p><p className="text-espresso">{selected.phone}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Birthdate / Age</p><p className="text-espresso">{formatDate(selected.birthdate)} ({selected.age})</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Vehicle type</p><p className="text-espresso">{selected.vehicleType}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">License number</p><p className="text-espresso">{selected.licenseNumber}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Availability</p><p className="text-espresso">{selected.availability}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Submitted</p><p className="text-espresso">{formatDateTime(selected.createdAt)}</p></div>
              <div className="sm:col-span-2"><p className="text-[13px] text-[#667085] mb-0.5">Address</p><p className="text-espresso">{selected.address}</p></div>
              <div className="sm:col-span-2"><p className="text-[13px] text-[#667085] mb-0.5">Message</p><p className="text-espresso whitespace-pre-wrap">{selected.message || "-"}</p></div>
              <div className="sm:col-span-2">
                <p className="text-[13px] text-[#667085] mb-1.5">Driver&apos;s license (proof)</p>
                {selected.licenseProofUrl ? (
                  <div className="space-y-3">
                    <a
                      href={`${API_BASE}${selected.licenseProofUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block"
                    >
                      <img
                        src={`${API_BASE}${selected.licenseProofUrl}`}
                        alt={`Driver's license of ${selected.fullName || "applicant"}`}
                        className="max-h-[260px] w-auto max-w-full rounded-lg border border-line object-contain bg-[#F9FAFB]"
                      />
                    </a>
                    <p className="text-[13px] text-[#667085]">
                      <a href={`${API_BASE}${selected.licenseProofUrl}`} target="_blank" rel="noreferrer" className="text-moss hover:underline">
                        Open image in new tab
                      </a>
                    </p>
                  </div>
                ) : (
                  <p className="text-espresso">No license photo uploaded.</p>
                )}
              </div>
            </div>
            {selected.status !== "Hired" && selected.status !== "Rejected" && (
              <div className="pt-2 border-t border-line flex justify-end gap-3">
                <button type="button" onClick={() => setConfirmReject(selected)} className="inline-flex items-center justify-center rounded-lg border border-[#FECDCA] bg-white px-4 py-2.5 font-body text-[15px] font-medium text-[#B42318] hover:bg-[#FEF3F2]">
                  Reject
                </button>
                <button type="button" onClick={() => setConfirmHire(selected)} className="inline-flex items-center justify-center rounded-lg bg-moss px-4 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31]">
                  Hire rider
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!confirmHire} title="Hire rider" onClose={() => { if (!hiringId) setConfirmHire(null); }}>
        {confirmHire && (
          <div className="space-y-5">
            <p className="font-body text-[15px] leading-[1.7] text-[#475467]">
              Hire <span className="font-medium text-espresso">{confirmHire.fullName || `${confirmHire.firstName} ${confirmHire.lastName}`}</span>? This will create a rider account and send login credentials to <span className="font-medium text-espresso">{confirmHire.email}</span>.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button type="button" onClick={() => setConfirmHire(null)} disabled={!!hiringId} className="rounded-lg border border-line bg-white px-4 py-2.5 font-body text-[14px] font-medium text-[#475467] hover:bg-[#F9FAFB] disabled:opacity-60">Cancel</button>
              <button type="button" onClick={() => void doHire()} disabled={!!hiringId} className="rounded-lg bg-moss px-4 py-2.5 font-body text-[14px] font-medium text-white hover:bg-[#844C31] disabled:opacity-60">
                {hiringId ? "Hiring..." : "Confirm hire"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!confirmReject} title="Reject application" onClose={() => { if (!rejectingId) setConfirmReject(null); }}>
        {confirmReject && (
          <div className="space-y-5">
            <p className="font-body text-[15px] leading-[1.7] text-[#475467]">
              Reject the application of <span className="font-medium text-espresso">{confirmReject.fullName || `${confirmReject.firstName} ${confirmReject.lastName}`}</span>? This will mark the application as rejected.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button type="button" onClick={() => setConfirmReject(null)} disabled={!!rejectingId} className="rounded-lg border border-line bg-white px-4 py-2.5 font-body text-[14px] font-medium text-[#475467] hover:bg-[#F9FAFB] disabled:opacity-60">Cancel</button>
              <button type="button" onClick={() => void doReject()} disabled={!!rejectingId} className="rounded-lg bg-[#D92D20] px-4 py-2.5 font-body text-[14px] font-medium text-white hover:bg-[#B42318] disabled:opacity-60">
                {rejectingId ? "Rejecting..." : "Confirm reject"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
