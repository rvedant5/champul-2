import { useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";

export interface StageSize {
  ref: RefObject<HTMLDivElement | null>;
  width: number;
  height: number;
  size: number;
}

export function useStageSize(): StageSize {
  const ref = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;

    const update = () => {
      const rect = node.getBoundingClientRect();
      setBox({ width: rect.width, height: rect.height });
    };

    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }

    const observer = new ResizeObserver(() => update());
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return { ref, width: box.width, height: box.height, size: Math.floor(Math.min(box.width, box.height)) };
}
