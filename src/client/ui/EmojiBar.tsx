import { useEffect, useState } from "react";
import { emojiCooldownLeft } from "../screens/lobby";
import { defaultSkin } from "../skin/skin";

interface Props {
  lastSentAt: number | null;
  onSend: (id: number) => void;
}

export function EmojiBar({ lastSentAt, onSend }: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const stamp = Date.now();
    setNow(stamp);
    const left = emojiCooldownLeft(lastSentAt, stamp);
    if (left <= 0) return;
    const timer = window.setTimeout(() => setNow(Date.now()), left);
    return () => window.clearTimeout(timer);
  }, [lastSentAt]);

  const disabled = emojiCooldownLeft(lastSentAt, now) > 0;

  return (
    <div className="panel emoji-bar" role="group" aria-label="Emoji chat">
      {defaultSkin.emojis.map((glyph, id) => (
        <button
          key={id}
          className="btn emoji-btn"
          disabled={disabled}
          onClick={() => onSend(id)}
          aria-label={`Send ${glyph}`}
        >
          {glyph}
        </button>
      ))}
    </div>
  );
}
