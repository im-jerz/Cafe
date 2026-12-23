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
  success: "border-[#CFE0C8] bg-[#F5FAF3] text-[#47603F]",
  error: "border-[#E8C9C2] bg-[#FDF6F4] text-[#8A4234]",
  warning: "border-[#E9DBBD] bg-[#FCF8EF] text-[#7A6530]",
  info: "border-[#DDD6CC] bg-white text-[#4A4039]",
  loading: "border-[#DDD6CC] bg-white text-[#4A4039]",
};

const DOT: Record<ToastKind, string> = {
  success: "bg-[#6D9062] text-white",
  error: "bg-[#BF6554] text-white",
  warning: "bg-[#C9A252] text-white",
  info: "bg-[#7C6E62] text-white",
  loading: "bg-[#7C6E62] text-white",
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
          className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-[0_10px_28px_rgba(47,42,38,0.10)] backdrop-blur-sm transition-all duration-300 ${
            STYLES[t.kind]
          } ${t.leaving ? "translate-x-3 opacity-0" : "translate-x-0 opacity-100"}`}
          role="status"
        >
          <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${DOT[t.kind]} ${t.kind === "loading" ? "animate-pulse" : ""}`}>
            {ICON[t.kind]}
          </span>
          <p className="flex-1 font-body text-[13.5px] leading-[1.55]">{t.message}</p>
          <button
            type="button"
            onClick={() => onClose(t.id)}
            className="ml-1 text-[17px] leading-none opacity-50 transition hover:opacity-100"
            aria-label="Close notification"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
