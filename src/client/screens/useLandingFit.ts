import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { computeLandingScale, viewportSize } from "./landingFit";
import type { ViewportSize } from "./landingFit";

function readViewportSize(): ViewportSize {
  return viewportSize({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    visualViewport: window.visualViewport,
  });
}

/** Dynamic safety net: uniformly scale the natural landing layout to stay inside the visible viewport. */
export function useLandingFit() {
  const centerRef = useRef<HTMLDivElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<ViewportSize>(() => readViewportSize());

  useEffect(() => {
    const update = () => {
      const next = readViewportSize();
      setViewport((prev) => (prev.width === next.width && prev.height === next.height ? prev : next));
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    const visual = window.visualViewport;
    visual?.addEventListener("resize", update);
    visual?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      visual?.removeEventListener("resize", update);
      visual?.removeEventListener("scroll", update);
    };
  }, []);

  useLayoutEffect(() => {
    const center = centerRef.current;
    const fit = fitRef.current;
    if (!center || !fit) return;

    const applyScale = () => {
      const style = window.getComputedStyle(center);
      const padX = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
      const padY = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
      const scale = computeLandingScale(
        center.clientWidth - padX,
        center.clientHeight - padY,
        fit.offsetWidth,
        fit.offsetHeight,
      );
      fit.style.setProperty("--landing-scale", String(scale));
    };

    applyScale();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(applyScale);
    observer.observe(center);
    observer.observe(fit);
    return () => observer.disconnect();
  }, [viewport.width, viewport.height]);

  return { centerRef, fitRef, viewport };
}
