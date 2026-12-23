// Temporary developer tool, remove before release (M12).
import { useEffect, useRef, useState } from "react";
import type { EventBatch, PublicState } from "../../shared/room/protocol";
import type { Seat, Token } from "../../shared/types";
import { Board } from "../board/Board";
import { buildDevBoardState } from "../board/devSample";
import { previewState } from "../board/lobbyPreview";

const SEATS: Array<{ label: string; value: Seat | null }> = [
  { label: "Red", value: 0 },
  { label: "Blue", value: 1 },
  { label: "Yellow", value: 2 },
  { label: "Green", value: 3 },
  { label: "Spectator", value: null },
];

const baseTok = (id: string, seat: Seat, zone: Token["zone"], pos: number): Token => ({ id, seat, zone, pos, unitId: null });

function demoState(tokens: Token[]): PublicState {
  const base = buildDevBoardState();
  return { ...base, phase: "playing", tokens, turn: 0 };
}

const startTokens = (): Token[] => [
  baseTok("0-0", 0, "outer", 12),
  baseTok("1-0", 1, "outer", 0),
  baseTok("2-0", 2, "outer", 4),
  baseTok("3-0", 3, "outer", 8),
  baseTok("2-v", 2, "outer", 14), // victim for capture demo
];

const movedTokens = (): Token[] => [
  baseTok("0-0", 0, "outer", 4),
  baseTok("1-0", 1, "outer", 8),
  baseTok("2-0", 2, "outer", 12),
  baseTok("3-0", 3, "outer", 0),
  baseTok("2-v", 2, "outer", 14),
];

const path = (start: number, steps: number): [number, number][] => {
  const coords: [number, number][] = [];
  // simple outer ring coords around 5x5 board in order (row,col)
  const ring: [number, number][] = [
    [4,2],[4,1],[4,0],[3,0],[2,0],[1,0],[0,0],[0,1],[0,2],[0,3],[0,4],[1,4],[2,4],[3,4],[4,4],[4,3]
  ];
  for (let i = 0; i <= steps; i += 1) coords.push(ring[(start + i) % 16]);
  return coords;
};

function useFps(enabled: boolean) {
  const [fps, setFps] = useState<{ avg: number; min: number }>({ avg: 0, min: 0 });
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    let last = performance.now();
    let lastPaint = 0;
    const samples: Array<{ t: number; fps: number }> = [];
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      if (dt > 0 && dt < 1000) samples.push({ t: now, fps: 1000 / dt });
      const cutoff = now - 5000;
      while (samples.length > 0 && samples[0].t < cutoff) samples.shift();
      if (samples.length > 0 && now - lastPaint >= 250) {
        lastPaint = now;
        const values = samples.map((s) => s.fps);
        const avg = values.reduce((a, b) => a + b, 0) / values.length;
        const min = Math.min(...values);
        setFps({ avg, min });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [enabled]);
  return fps;
}

export function DevBoard() {
  const [viewSeat, setViewSeat] = useState<Seat | null>(0);
  const [lobby, setLobby] = useState(false);
  const [demo, setDemo] = useState<{ state: PublicState; events: EventBatch | null; snap: boolean }>({ state: demoState(startTokens()), events: null, snap: true });
  const seqRef = useRef(1);
  const fps = useFps(true);
  const base = buildDevBoardState();
  const state = lobby ? previewState({ ...base, phase: "lobby" }) : base;

  const run = (next: PublicState, events: EventBatch | null, snap = false) => {
    setDemo({ state: next, events, snap });
  };

  const moveAll = () => {
    const seq = seqRef.current++;
    run(movedTokens() ? demoState(movedTokens()) : demoState(startTokens()), {
      seq,
      events: [
        { type: "move", seat: 0, tokenIds: ["0-0"], from: { zone: "outer", pos: 12 }, to: { zone: "outer", pos: 4, loop: false }, path: path(12, 8) },
        { type: "move", seat: 1, tokenIds: ["1-0"], from: { zone: "outer", pos: 0 }, to: { zone: "outer", pos: 8, loop: false }, path: path(0, 8) },
        { type: "move", seat: 2, tokenIds: ["2-0"], from: { zone: "outer", pos: 4 }, to: { zone: "outer", pos: 12, loop: false }, path: path(4, 8) },
        { type: "move", seat: 3, tokenIds: ["3-0"], from: { zone: "outer", pos: 8 }, to: { zone: "outer", pos: 0, loop: false }, path: path(8, 8) },
      ],
    });
  };

  const chainOne = () => {
    const seq1 = seqRef.current++;
    const mid = demoState([
      baseTok("0-0", 0, "outer", 14), baseTok("1-0", 1, "outer", 0), baseTok("2-0", 2, "outer", 4), baseTok("3-0", 3, "outer", 8), baseTok("2-v", 2, "outer", 14),
    ]);
    run(mid, { seq: seq1, events: [
      { type: "move", seat: 0, tokenIds: ["0-0"], from: { zone: "outer", pos: 12 }, to: { zone: "outer", pos: 14, loop: false }, path: path(12, 2) },
      { type: "move", seat: 0, tokenIds: ["0-0"], from: { zone: "outer", pos: 14 }, to: { zone: "outer", pos: 1, loop: false }, path: path(14, 3) },
    ] });
  };

  const captureHold = () => {
    const seq = seqRef.current++;
    const next = demoState([
      baseTok("0-0", 0, "outer", 14), baseTok("1-0", 1, "outer", 0), baseTok("2-0", 2, "outer", 4), baseTok("3-0", 3, "outer", 8), baseTok("2-v", 2, "home", 8),
    ]);
    run(next, { seq, events: [
      { type: "move", seat: 0, tokenIds: ["0-0"], from: { zone: "outer", pos: 12 }, to: { zone: "outer", pos: 14, loop: false }, path: path(12, 2) },
      { type: "capture", seat: 0, victimIds: ["2-v"], victimSeats: [2] },
    ] });
  };

  const snap = () => {
    const seq = seqRef.current++;
    run(demoState(movedTokens()), { seq, events: [] }, true);
  };

  return (
    <div className="dev-page">
      <div className="panel dev-controls">
        <div className="card-title">Board dev</div>
        <div className="muted">Temporary developer tool, remove before release (M12).</div>
        <div className="dev-row">
          <span className="muted">View seat:</span>
          {SEATS.map((seat) => (
            <button key={seat.label} className={`btn ${viewSeat === seat.value ? "primary" : ""}`} onClick={() => setViewSeat(seat.value)}>{seat.label}</button>
          ))}
        </div>
        <label className="dev-toggle">
          <input type="checkbox" checked={lobby} onChange={(e) => setLobby(e.target.checked)} />
          Lobby preview
        </label>
        <div className="dev-row">
          <span className="muted">Walk demo:</span>
          <button className="btn" onClick={moveAll}>Move all 4 seats at once</button>
          <button className="btn" onClick={chainOne}>Chain two moves on one slime</button>
          <button className="btn" onClick={captureHold}>Capture hold</button>
          <button className="btn" onClick={snap}>Snap</button>
          <button className="btn" onClick={() => { seqRef.current = 1; run(demoState(startTokens()), null, true); }}>Reset demo</button>
        </div>
        <div className="muted">FPS (last ~5s): avg {fps.avg.toFixed(0)} / min {fps.min.toFixed(0)}</div>
      </div>
      <div className="dev-board-wrap">
        <Board state={state} viewSeat={viewSeat} />
      </div>
      <div className="dev-board-wrap">
        <div className="muted" style={{ marginBottom: 6 }}>Walk demo board</div>
        <Board state={demo.state} viewSeat={viewSeat} events={demo.events} snap={demo.snap} />
      </div>
    </div>
  );
}
