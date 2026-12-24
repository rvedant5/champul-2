import { useEffect, useState } from "react";
import type { EventBatch, PublicState } from "../../shared/room/protocol";
import { describeBatch } from "./log";
import { hostChange } from "./podium";

export interface LogLine {
  id: number;
  text: string;
  finish?: boolean;
}

export interface LogState {
  lines: LogLine[];
  lastSeq: number;
  nextId: number;
  hostSeat: PublicState["hostSeat"] | null;
  phase: PublicState["phase"] | null;
  hasState: boolean;
}

const MAX_LINES = 40;

export const emptyLog = (): LogState => ({ lines: [], lastSeq: 0, nextId: 1, hostSeat: null, phase: null, hasState: false });

/** Pure: append one described batch, capping at 40 lines. */
export function appendBatch(
  lines: LogLine[],
  batch: EventBatch,
  state: PublicState,
  nextId: number,
): { lines: LogLine[]; nextId: number } {
  let id = nextId;
  const out = [...lines];
  for (const text of describeBatch(batch, state)) {
    const finish = /finished (1st|2nd|3rd|4th)\.$/.test(text);
    out.push(finish ? { id, text, finish: true } : { id, text });
    id += 1;
  }
  return { lines: out.slice(-MAX_LINES), nextId: id };
}

const appendText = (lines: LogLine[], text: string, nextId: number): { lines: LogLine[]; nextId: number } =>
  ({ lines: [...lines, { id: nextId, text }].slice(-MAX_LINES), nextId: nextId + 1 });

/** Pure: dedupe by seq; on snap add one reconnect line and do not replay. */
export function reduceLog(
  log: LogState,
  batch: EventBatch | null,
  state: PublicState | null,
  snap: boolean,
): LogState {
  if (state === null) return log;

  let lines = log.lines;
  let nextId = log.nextId;
  let lastSeq = log.lastSeq;

  const rematch = log.phase === "finished" && (state.phase === "lobby" || state.phase === "playing");
  if (rematch) {
    const cleared = appendText([], "Rematch started.", 1);
    lines = cleared.lines;
    nextId = cleared.nextId;
    lastSeq = batch?.seq ?? lastSeq;
  }

  const hostLine = hostChange(log.hostSeat, state, log.hasState);
  if (hostLine !== null) {
    const out = appendText(lines, hostLine, nextId);
    lines = out.lines;
    nextId = out.nextId;
  }

  if (batch !== null && batch.seq > lastSeq) {
    if (snap && !rematch) {
      const out = appendText(lines, "Reconnected - showing the latest board.", nextId);
      lines = out.lines;
      nextId = out.nextId;
    } else if (!snap || rematch) {
      const out = appendBatch(lines, batch, state, nextId);
      lines = out.lines;
      nextId = out.nextId;
    }
    lastSeq = batch.seq;
  }

  return { lines, lastSeq, nextId, hostSeat: state.hostSeat, phase: state.phase, hasState: true };
}

export function useGameLog(
  batch: EventBatch | null,
  state: PublicState | null,
  snap: boolean,
): LogLine[] {
  const [log, setLog] = useState<LogState>(emptyLog);

  useEffect(() => {
    setLog((current) => reduceLog(current, batch, state, snap));
  }, [batch, state, snap]);

  return log.lines;
}
