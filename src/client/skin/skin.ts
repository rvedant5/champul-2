import type { Seat } from "../../shared/types";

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
  cowries: null;
  killScene?: { name: string };
  sounds?: { name: string };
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
    rowByColor: { red: 1, green: 4, yellow: 2, blue: 3 },
    anims: {
      idle: { file: "/skin/default/slime_idle1.png", frames: 2, fps: 2, loop: true },
      move: { file: "/skin/default/slime_move.png", frames: 7, fps: 18, loop: false },
      die: { file: "/skin/default/slime_die.png", frames: 13, fps: 13, loop: false },
    },
    // Safe estimate: small slime centered in the 80x72 frame. Real art not present in repo; verify when assets land.
    crop: { x: 24, y: 18, w: 32, h: 36 },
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
  cowries: null,
};

export const seatOrder: Seat[] = [0, 1, 2, 3];
