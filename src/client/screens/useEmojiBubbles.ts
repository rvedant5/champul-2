import { useEffect, useState } from "react";
import type { ClientNet, NetEmoji } from "../net/reducer";
import { pruneBubbles } from "./lobby";

export const EMOJI_BUBBLE_MS = 3000;

/** One timer per emoji batch; no per-frame rendering loop. */
export function useEmojiBubbles(net: ClientNet): NetEmoji[] {
  const [visible, setVisible] = useState<NetEmoji[]>(() =>
    pruneBubbles(net.emojis, Date.now(), EMOJI_BUBBLE_MS),
  );

  useEffect(() => {
    const tick = () => setVisible(pruneBubbles(net.emojis, Date.now(), EMOJI_BUBBLE_MS));
    tick();
    if (net.emojis.length === 0) return;
    const timer = window.setTimeout(tick, EMOJI_BUBBLE_MS);
    return () => window.clearTimeout(timer);
  }, [net.emojis]);

  return visible;
}
