import { useEffect, useState } from "react";
import { CONFIG } from "../../shared/config";
import type { ClientNet, NetEmoji } from "../net/reducer";
import { nextBubbleDelay, pruneBubbles } from "./lobby";

/** One timer per next bubble expiry; no per-frame rendering loop. */
export function useEmojiBubbles(net: ClientNet): NetEmoji[] {
  const [visible, setVisible] = useState<NetEmoji[]>(() =>
    pruneBubbles(net.emojis, Date.now(), CONFIG.EMOJI_BUBBLE_MS),
  );

  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const now = Date.now();
      const fresh = pruneBubbles(net.emojis, now, CONFIG.EMOJI_BUBBLE_MS);
      setVisible(fresh);
      const delay = nextBubbleDelay(fresh, now, CONFIG.EMOJI_BUBBLE_MS);
      if (delay === null) return;
      timer = window.setTimeout(tick, delay);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [net.emojis]);

  return visible;
}
