import { useEffect, useState } from "react";
import type { EventBatch, PublicState } from "../../shared/room/protocol";
import { describeBatch } from "./log";

export interface LogLine {
  id: number;
  text: string;
}

export interface LogState {
  lines: LogLine[];
  lastSeq: number;
  nextId: number;
}

const MAX_LINES = 40;

export const emptyLog = (): LogState => ({ lines: [], lastSeq: 0, nextId: 1 });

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
    out.push({ id, text });
    id += 1;
  }
  return { lines: out.slice(-MAX_LINES), nextId: id };
}

/** Pure: dedupe by seq; on snap add one reconnect line and do not replay. */
export function reduceLog(
  log: LogState,
  batch: EventBatch | null,
  state: PublicState | null,
  snap: boolean,
): LogState {
  if (batch === null || state === null) return log;
  if (batch.seq <= log.lastSeq) return log;
  if (snap) {
    const line = { id: log.nextId, text: "Reconnected - showing the latest board." };
    return { lines: [...log.lines, line].slice(-MAX_LINES), lastSeq: batch.seq, nextId: log.nextId + 1 };
  }
  const next = appendBatch(log.lines, batch, state, log.nextId);
  return { ...next, lastSeq: batch.seq };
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
