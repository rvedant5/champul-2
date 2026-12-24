import { useEffect, useRef } from "react";
import { toastText, type KillScene } from "../game/killScene";

export const KILL_TOAST_MS = 2500;

interface Props {
  toasts: KillScene[];
  onDismiss: (id: string) => void;
}

/** Collapsed kill scenes: small banner at the top of the stage, at most 2 stacked. */
export function KillToast({ toasts, onDismiss }: Props) {
  const ids = toasts.map((t) => t.id).join("|");
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((toast) => window.setTimeout(() => dismissRef.current(toast.id), KILL_TOAST_MS));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [ids]);

  if (toasts.length === 0) return null;
  return (
    <div className="kill-toasts" aria-live="polite">
      {toasts.slice(0, 2).map((toast) => (
        <div key={toast.id} className="kill-toast" data-testid="kill-toast" role="status">
          {toastText(toast)}
        </div>
      ))}
    </div>
  );
}
