import type { Seat } from "../../shared/types";
import type { SoundId } from "../audio/sounds";
import { MOTION } from "../board/motion/config";

export type HexColor = `#${string}`;

export interface SeatColors {
  main: HexColor;
  dark: HexColor;
  light: HexColor;
}

export interface TokenAnim {
  file: string;
  frames: number;
  fps: number;
  loop: boolean;
}

export interface Skin {
  name: string;
  seats: Record<"red" | "blue" | "yellow" | "green", SeatColors>;
  tokens: {
    frame: { w: number; h: number };
    sheetRows: number;
    rowByColor: Record<"red" | "green" | "yellow" | "blue", number>;
    anims: { idle: TokenAnim; move: TokenAnim; die: TokenAnim };
    crop: { x: number; y: number; w: number; h: number };
  };
  board: {
    mode: "tiles";
    tileSize: number;
    tiles: {
      normal: string;
      inner: string;
      goal: string;
      home: Record<"red" | "green" | "yellow" | "blue", string>;
    };
    background: string;
    tokenShadow: string;
  };
  emojis: string[];
  cowries: { up: string; down: string } | null;
  killScene: {
    windowRadius: string;
    groundTile: string;
    scale: number;
    durationMs: number;
  };
  /** Optional file URL per sound; unset sounds use synthesized recipes. */
  sounds?: Partial<Record<SoundId, string>>;
}

export const defaultSkin: Skin = {
  name: "Slime Meadow",
  seats: {
    red: { main: "#cf573c", dark: "#a53030", light: "#da863e" },
    blue: { main: "#73bed3", dark: "#3c5e8b", light: "#a4dddb" },
    yellow: { main: "#de9e41", dark: "#884b2b", light: "#e8c170" },
    green: { main: "#a8ca58", dark: "#468232", light: "#d0da91" },
  },
  tokens: {
    frame: { w: 80, h: 72 },
    sheetRows: 7,
    rowByColor: { red: 1, green: 4, yellow: 2, blue: 3 },
    anims: {
      idle: { file: "/skin/default/slime_idle1.png", frames: 2, fps: 2, loop: true },
      move: { file: "/skin/default/slime_move.png", frames: 7, fps: 18, loop: false },
      die: { file: "/skin/default/slime_die.png", frames: 13, fps: 13, loop: false },
    },
    // Measured from all frames/rows (80x72): idle 23,33 21x15; move 24,30 22x18; die 17,33 33x15.
    // Union crop covers all three sheets including die splatter width.
    crop: { x: 17, y: 30, w: 33, h: 18 },
  },
  board: {
    mode: "tiles",
    tileSize: 32,
    tiles: {
      normal: "/skin/default/board/tile_normal.png",
      inner: "/skin/default/board/tile_inner.png",
      goal: "/skin/default/board/tile_goal.png",
      home: {
        red: "/skin/default/board/tile_home_red.png",
        green: "/skin/default/board/tile_home_green.png",
        yellow: "/skin/default/board/tile_home_yellow.png",
        blue: "/skin/default/board/tile_home_blue.png",
      },
    },
    background: "/skin/default/board/bg.png",
    tokenShadow: "/skin/default/board/shadow.png",
  },
  emojis: ["👍", "😂", "😮", "😡", "🎉", "👋"],
  cowries: {
    up: "/skin/default/cowries/cowrie_up.png",
    down: "/skin/default/cowries/cowrie_down.png",
  },
  killScene: {
    windowRadius: "12px",
    groundTile: "normal",
    scale: 4.5,
    durationMs: MOTION.KILL_SCENE_MS,
  },
};

export interface SpriteBox {
  width: number;
  height: number;
  backgroundX: number;
  backgroundY: number;
  backgroundWidth: number;
  backgroundHeight: number;
  /** Shift from frame 0 to the last valid frame (never one frame past the sheet). */
  backgroundShift: number;
}

/** Pixel-perfect crop and sheet geometry for one slime colour/animation/scale. */
export function spriteBox(
  skin: Skin,
  color: keyof Skin["seats"],
  anim: keyof Skin["tokens"]["anims"],
  scale: number,
): SpriteBox {
  const tokens = skin.tokens;
  const row = tokens.rowByColor[color];
  const frames = tokens.anims[anim].frames;

  return {
    width: tokens.crop.w * scale,
    height: tokens.crop.h * scale,
    backgroundX: -(tokens.crop.x * scale),
    backgroundY: -((row * tokens.frame.h + tokens.crop.y) * scale),
    backgroundWidth: tokens.frame.w * frames * scale,
    backgroundHeight: tokens.frame.h * tokens.sheetRows * scale,
    backgroundShift: -(frames - 1) * tokens.frame.w * scale,
  };
}

export const seatOrder: Seat[] = [0, 1, 2, 3];
