import { useEffect, useRef } from "react";
import type { Seat } from "../../shared/types";
import type { ClientNet } from "../net/reducer";
import { prefersReducedMotion } from "../board/motion/reducedMotion";
import { getAppAudio } from "./instance";
import { soundsForBatch } from "./schedule";

/** Thin bridge: server event batches and emoji messages to the audio engine. */
export function useGameSounds(
  net: ClientNet,
  viewerSeat: Seat | null,
  droppedCaptureIds?: { current: Set<string> },
): void {
  const events = net.events;
  const snap = net.snap;
  const emojiSeq = net.emojiSeq;
  const emojis = net.emojis;
  const ownSeat = net.server?.you.seat ?? null;
  const lastBatchSeq = useRef(0);
  const lastEmojiSeq = useRef(emojiSeq);

  useEffect(() => {
    const audio = getAppAudio();
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    if (events === null) {
      lastBatchSeq.current = 0;
      return;
    }
    if (events.seq <= lastBatchSeq.current) return;
    lastBatchSeq.current = events.seq;
    if (snap || (typeof document !== "undefined" && document.visibilityState === "hidden")) return;
    const cues = soundsForBatch(events, {
      viewerSeat,
      reducedMotion: prefersReducedMotion(window),
    }, droppedCaptureIds?.current);
    const audio = getAppAudio();
    for (const cue of cues) audio.play(cue.sound, { delayMs: cue.atMs, variant: cue.variant });
  }, [events, snap, viewerSeat, droppedCaptureIds]);

  useEffect(() => {
    if (emojiSeq < lastEmojiSeq.current) {
      lastEmojiSeq.current = emojiSeq;
      return;
    }
    if (emojiSeq <= lastEmojiSeq.current) return;
    lastEmojiSeq.current = emojiSeq;
    const latest = emojis[emojis.length - 1];
    if (latest && latest.seat !== ownSeat) getAppAudio().play("emoji");
  }, [emojiSeq, emojis, ownSeat]);
}
