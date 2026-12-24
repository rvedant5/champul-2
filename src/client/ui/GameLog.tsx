import { useEffect, useRef, useState } from "react";
import type { LogLine } from "../game/useGameLog";

interface Props {
  lines: LogLine[];
}

export function GameLog({ lines }: Props) {
  const [open, setOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth > 700 : false,
  );
  const listRef = useRef<HTMLDivElement | null>(null);
  const latest = lines.length > 0 ? lines[lines.length - 1].text : "No moves yet.";
  const lastFinish = lines.slice(-3).reverse().find((line) => line.finish);

  useEffect(() => {
    const node = listRef.current;
    if (node === null) return;
    const nearBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
    if (nearBottom) node.scrollTop = node.scrollHeight;
  }, [lines.length, open]);

  return (
    <div className="panel game-log">
      <button type="button" className="log-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="roll-bank-title">Game log</span>
        <span className="muted">{open ? "Hide" : "Show"}</span>
      </button>
      <div
        key={lastFinish ? `finish-${lastFinish.id}` : "ticker"}
        className={`log-ticker${lastFinish ? " finish-flash" : ""}`}
        data-testid={lastFinish ? "finish-flash" : undefined}
        aria-live="polite"
      >{latest}</div>
      {open ? (
        <div className="log-list" ref={listRef} aria-label="Game log">
          {lines.length === 0 ? <div className="muted">Nothing has happened yet.</div> : null}
          {lines.map((line) => <div key={line.id} className="log-line" data-testid="log-line">{line.text}</div>)}
        </div>
      ) : null}
    </div>
  );
}
