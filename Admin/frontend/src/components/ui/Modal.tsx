import { useEffect } from "react";

type Props = {
  open: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
};

export function Modal({ open, title, children, onClose, wide }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center px-4 py-6" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 bg-[#2F2A26]/25 backdrop-blur-[3px]" aria-label="Close modal" onClick={onClose} />
      <div className={`relative w-full ${wide ? "max-w-[760px]" : "max-w-[520px]"} max-h-[calc(100vh-3rem)] overflow-auto rounded-2xl bg-white border border-line/80 shadow-[0_24px_60px_rgba(47,42,38,0.16)]`}>
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-line/70">
          <h3 className="text-[18px] font-semibold leading-snug tracking-[-0.01em] text-espresso">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-bark/55 hover:bg-[#F4F1EC] hover:text-espresso text-[20px] leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
