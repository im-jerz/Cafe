import { useEffect } from "react";

/**
 * Observes elements with the .reveal or .line-grow class and adds .visible
 * when they enter the viewport. Runs once on mount and also watches for
 * newly added nodes (safe for simple single-page apps).
 */
export function useReveal() {
  useEffect(() => {
    const show = (el: Element) => el.classList.add("visible");

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            show(entry.target);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );

    const observeAll = () => {
      document.querySelectorAll(".reveal:not(.visible), .line-grow:not(.visible)").forEach((el) => io.observe(el));
    };

    observeAll();
    // catch any late-mounted nodes
    const mo = new MutationObserver(() => observeAll());
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);
}
