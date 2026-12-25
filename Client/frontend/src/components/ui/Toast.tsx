import { useCallback, useEffect, useRef, useState } from "react";

export type ToastKind = "success" | "error" | "warning" | "info";
export type ToastItem = { id: number; kind: ToastKind; message: string; leaving?: boolean };

const styles: Record<ToastKind, string> = {
  success: "border-[#B9D2AA] bg-[#F3F8F1] text-[#3F5A34]",
  error: "border-[#E7B9B0] bg-[#FDF4F2] text-[#8F3D2E]",
  warning: "border-[#E6D7A8] bg-[#FBF8EE] text-[#7A6530]",
  info: "border-[#D8D1C8] bg-[#FAF7F2] text-[#5C3D2E]",
};

export function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  const timers = useRef<number[]>([]);
  const remove = useCallback((id: number) => {
    setToasts((p) => p.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 240);
  }, []);
  const show = useCallback((kind: ToastKind, message: string, ms = 3800) => {
    const id = ++idRef.current;
    setToasts((p) => [...p, { id, kind, message }]);
    const t = window.setTimeout(() => remove(id), ms);
    timers.current.push(t);
    return id;
  }, [remove]);
  useEffect(() => () => { timers.current.forEach((t) => window.clearTimeout(t)); }, []);
  return { toasts, show, remove };
}

export function ToastViewport({ toasts, onClose }: { toasts: ToastItem[]; onClose: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed top-5 right-5 z-[100] flex w-[min(360px,calc(100vw-2.5rem))] flex-col gap-3" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`pointer-events-auto rounded-[14px] border px-4 py-3 shadow-[0_10px_30px_rgba(44,30,18,0.08)] transition-all duration-300 ${styles[t.kind]} ${t.leaving ? "translate-x-3 opacity-0" : "translate-x-0 opacity-100"}`} role="status">
          <div className="flex items-start gap-3">
            <p className="flex-1 font-body text-[14px] leading-[1.6]">{t.message}</p>
            <button type="button" onClick={() => onClose(t.id)} className="text-[18px] leading-none opacity-50 hover:opacity-100" aria-label="Close notification">×</button>
          </div>
        </div>
      ))}
    </div>
  );
}
