import { useEffect } from "react";

export function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let lenis: { destroy: () => void } | null = null;
    let cancelled = false;
    void import("lenis").then(({ default: Lenis }) => {
      if (cancelled) return;
      lenis = new Lenis({
        duration: 1.2,
        smoothWheel: true,
        syncTouch: false,
        autoRaf: true,
        anchors: { offset: -88 },
        stopInertiaOnNavigate: true,
        allowNestedScroll: true,
      });
    });
    return () => {
      cancelled = true;
      lenis?.destroy();
    };
  }, []);
}
