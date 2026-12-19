import { useCallback, useEffect, useRef, useState } from "react";

export type ToastKind = "success" | "error" | "warning" | "info" | "loading";

export type ToastItem = {
  id: number;
  kind: ToastKind;
  message: string;
  leaving?: boolean;
};

const ICON: Record<ToastKind, string> = {
  success: "✓",
  error: "!",
  warning: "!",
  info: "i",
  loading: "…",
};

const STYLES: Record<ToastKind, string> = {
  success: "border-[#7A9A6A]/40 bg-[#F3F8F1] text-[#3F5A34]",
  error: "border-[#D89A8C]/60 bg-[#FDF4F2] text-[#8F3D2E]",
  warning: "border-[#D8C28A]/70 bg-[#FBF8EE] text-[#7A6530]",
  info: "border-[#C9C2B8] bg-[#FAF7F2] text-[#5C3D2E]",
  loading: "border-[#C9C2B8] bg-[#FAF7F2] text-[#5C3D2E]",
};

const DOT: Record<ToastKind, string> = {
  success: "bg-[#6F9360] text-white",
  error: "bg-[#C45A4A] text-white",
  warning: "bg-[#D2A84A] text-white",
  info: "bg-[#7A6A5A] text-white",
  loading: "bg-[#7A6A5A] text-white",
};

export function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  const timers = useRef<number[]>([]);

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 260);
  }, []);

  const show = useCallback((kind: ToastKind, message: string, ms = 3500) => {
    const id = ++idRef.current;
    setToasts((prev) => [...prev.filter((t) => t.kind !== "loading" || kind === "loading"), { id, kind, message }]);
    if (kind !== "loading" && ms > 0) {
      const timer = window.setTimeout(() => remove(id), ms);
      timers.current.push(timer);
    }
    return id;
  }, [remove]);

  const clear = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setToasts([]);
  }, []);

  useEffect(() => () => {
    timers.current.forEach((t) => window.clearTimeout(t));
  }, []);

  return { toasts, show, remove, clear };
}

export function ToastViewport({ toasts, onClose }: { toasts: ToastItem[]; onClose: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed top-5 right-5 z-[100] flex w-[min(360px,calc(100vw-2.5rem))] flex-col gap-3" aria-live="polite" aria-atomic="true">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-3 rounded-[14px] border px-4 py-3 shadow-[0_10px_30px_rgba(44,30,18,0.08)] backdrop-blur-sm transition-all duration-300 ${
            STYLES[t.kind]
          } ${t.leaving ? "translate-x-3 opacity-0" : "translate-x-0 opacity-100"}`}
          role="status"
        >
          <span className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${DOT[t.kind]} ${t.kind === "loading" ? "animate-pulse" : ""}`}>
            {ICON[t.kind]}
          </span>
          <p className="flex-1 font-body text-[14px] leading-[1.6]">{t.message}</p>
          <button
            type="button"
            onClick={() => onClose(t.id)}
            className="ml-1 text-[18px] leading-none opacity-50 transition hover:opacity-100"
            aria-label="Close notification"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
