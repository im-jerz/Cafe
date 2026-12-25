import { useEffect, useState } from "react";

export type ToastKind = "success" | "error" | "warning" | "info";

export type ToastItem = {
  id: number;
  kind: ToastKind;
  message: string;
};

const styles: Record<ToastKind, { wrap: string; icon: string; label: string }> = {
  success: {
    wrap: "border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]",
    icon: "✓",
    label: "Success",
  },
  error: {
    wrap: "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]",
    icon: "!",
    label: "Error",
  },
  warning: {
    wrap: "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]",
    icon: "!",
    label: "Warning",
  },
  info: {
    wrap: "border-[#B2DDFF] bg-[#EFF8FF] text-[#175CD3]",
    icon: "i",
    label: "Info",
  },
};

export function ToastViewport({
  items,
  onDismiss,
}: {
  items: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="pointer-events-none fixed top-4 right-4 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-3">
      {items.map((t) => (
        <ToastCard key={t.id} item={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    // enter animation
    const raf = window.requestAnimationFrame(() => setShown(true));
    // auto-dismiss after 4 seconds
    const timer = window.setTimeout(() => {
      setShown(false);
      window.setTimeout(() => onDismiss(item.id), 220);
    }, 4000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [item.id, onDismiss]);

  const s = styles[item.kind];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-[0_8px_24px_rgba(16,24,40,0.12)] transition-all duration-200 ${
        shown ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"
      } ${s.wrap}`}
    >
      <span
        aria-hidden="true"
        className="mt-0.5 inline-flex h-5 w-5 flex-none items-center justify-center rounded-full bg-white/70 text-[12px] font-bold"
      >
        {s.icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold leading-5">{s.label}</p>
        <p className="mt-0.5 text-[14px] leading-5 break-words">{item.message}</p>
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => {
          setShown(false);
          window.setTimeout(() => onDismiss(item.id), 180);
        }}
        className="ml-1 inline-flex h-6 w-6 flex-none items-center justify-center rounded-md text-[16px] leading-none opacity-70 hover:opacity-100"
      >
        ×
      </button>
    </div>
  );
}
