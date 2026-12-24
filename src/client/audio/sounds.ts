/** Pure sound recipes: synthesized Web Audio, zero audio files. */

export type SoundId =
  | "roll"
  | "hop"
  | "turn"
  | "emoji"
  | "capture"
  | "goal"
  | "merge"
  | "split"
  | "finish";

export interface SoundFilter {
  type: "lowpass" | "highpass" | "bandpass";
  freq: number;
  q?: number;
}

export interface SoundSegment {
  type: "sine" | "square" | "triangle" | "noise";
  freqStart: number;
  freqEnd: number;
  startMs: number;
  durMs: number;
  gain: number;
  filter?: SoundFilter;
}

export type SoundRecipe = SoundSegment[];

export const MASTER_GAIN = 0.35;

const noise = (startMs: number, durMs: number, gain: number, filter: SoundFilter): SoundSegment => ({
  type: "noise",
  freqStart: 0,
  freqEnd: 0,
  startMs,
  durMs,
  gain,
  filter,
});

/** Quiet, short, game-feel cues. M10b kill cutscene can reuse `capture`. */
export const SOUND_RECIPES: Record<SoundId, SoundRecipe> = {
  // Four quick filtered noise bursts: shells clattering (~350 ms).
  roll: [
    noise(0, 65, 0.55, { type: "bandpass", freq: 1400, q: 1.4 }),
    noise(80, 60, 0.65, { type: "bandpass", freq: 1750, q: 1.6 }),
    noise(160, 65, 0.5, { type: "bandpass", freq: 1250, q: 1.3 }),
    noise(245, 95, 0.6, { type: "bandpass", freq: 1600, q: 1.5 }),
  ],
  // Short rising blip (~90 ms); pitch rises slightly with the hop step index.
  hop: [{ type: "sine", freqStart: 280, freqEnd: 460, startMs: 0, durMs: 90, gain: 0.45 }],
  // Soft two-note ding when it becomes your turn.
  turn: [
    { type: "sine", freqStart: 660, freqEnd: 660, startMs: 0, durMs: 120, gain: 0.32 },
    { type: "sine", freqStart: 880, freqEnd: 880, startMs: 110, durMs: 190, gain: 0.28 },
  ],
  // Tiny pop for incoming emoji.
  emoji: [{ type: "triangle", freqStart: 520, freqEnd: 900, startMs: 0, durMs: 55, gain: 0.35 }],
  // Low thud + descending sweep.
  capture: [
    { type: "triangle", freqStart: 180, freqEnd: 60, startMs: 0, durMs: 190, gain: 0.7 },
    noise(0, 70, 0.4, { type: "lowpass", freq: 500 }),
    { type: "sine", freqStart: 340, freqEnd: 90, startMs: 60, durMs: 200, gain: 0.3 },
  ],
  // Three-note rising chime.
  goal: [
    { type: "sine", freqStart: 523, freqEnd: 523, startMs: 0, durMs: 140, gain: 0.34 },
    { type: "sine", freqStart: 659, freqEnd: 659, startMs: 110, durMs: 140, gain: 0.34 },
    { type: "sine", freqStart: 784, freqEnd: 784, startMs: 220, durMs: 220, gain: 0.38 },
  ],
  // Two soft clicks.
  merge: [
    { type: "sine", freqStart: 600, freqEnd: 400, startMs: 0, durMs: 45, gain: 0.32 },
    { type: "sine", freqStart: 600, freqEnd: 400, startMs: 70, durMs: 45, gain: 0.28 },
  ],
  // One click.
  split: [{ type: "sine", freqStart: 480, freqEnd: 320, startMs: 0, durMs: 60, gain: 0.32 }],
  // Short fanfare.
  finish: [
    { type: "triangle", freqStart: 523, freqEnd: 523, startMs: 0, durMs: 120, gain: 0.32 },
    { type: "triangle", freqStart: 659, freqEnd: 659, startMs: 110, durMs: 120, gain: 0.32 },
    { type: "triangle", freqStart: 784, freqEnd: 784, startMs: 220, durMs: 120, gain: 0.34 },
    { type: "sine", freqStart: 1047, freqEnd: 1047, startMs: 330, durMs: 320, gain: 0.38 },
  ],
};

export const SOUND_IDS = Object.keys(SOUND_RECIPES) as SoundId[];

export function recipeDurationMs(recipe: SoundRecipe): number {
  let max = 0;
  for (const seg of recipe) max = Math.max(max, seg.startMs + seg.durMs);
  return max;
}

/** Variant applies a small upward pitch step per walk hop (capped so it stays cozy). */
export function recipeFor(id: SoundId, variant?: number): SoundRecipe {
  const recipe = SOUND_RECIPES[id];
  if (id !== "hop" || variant === undefined || !Number.isFinite(variant)) return recipe;
  const pitch = 1 + Math.min(Math.max(0, Math.floor(variant)), 8) * 0.04;
  return recipe.map((seg) => ({ ...seg, freqStart: seg.freqStart * pitch, freqEnd: seg.freqEnd * pitch }));
}

/** Skin-provided file URLs override synthesized recipes per sound. */
export function soundFileFor(sounds: Partial<Record<SoundId, string>> | undefined, id: SoundId): string | undefined {
  const url = sounds?.[id];
  return typeof url === "string" && url.length > 0 ? url : undefined;
}
