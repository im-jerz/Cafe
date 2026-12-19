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
      <button className="absolute inset-0 bg-espresso/35 backdrop-blur-[2px]" aria-label="Close modal" onClick={onClose} />
      <div className={`relative w-full ${wide ? "max-w-[760px]" : "max-w-[520px]"} max-h-[calc(100vh-3rem)] overflow-auto bg-[#FBF8F3] border border-line shadow-[0_20px_60px_rgba(44,30,18,0.18)]`}>
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-line/80">
          <h3 className="font-display text-[30px] leading-[1.1] text-espresso">{title}</h3>
          <button type="button" onClick={onClose} className="text-bark/50 hover:text-espresso transition-colors text-[24px] leading-none px-1" aria-label="Close">
            ×
          </button>
        </div>
        <div className="px-6 py-6">{children}</div>
      </div>
    </div>
  );
}
