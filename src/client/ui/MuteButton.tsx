import { useEffect, useState } from "react";
import { getAppAudio } from "../audio/instance";

interface Props {
  className?: string;
  iconOnly?: boolean;
}

/** 44 px on/off speaker toggle; muted state persists in localStorage. */
export function MuteButton({ className = "", iconOnly = false }: Props) {
  const [muted, setMuted] = useState(() => getAppAudio().isMuted());

  useEffect(() => {
    const audio = getAppAudio();
    const sync = () => setMuted(audio.isMuted());
    sync();
    return audio.subscribe(sync);
  }, []);

  const toggle = () => {
    const audio = getAppAudio();
    audio.setMuted(!audio.isMuted());
    audio.unlock();
  };

  if (iconOnly) {
    return (
      <button
        type="button"
        className={`mute-btn-icon${className ? ` ${className}` : ""}`}
        data-testid="mute-button"
        aria-label="Sound on/off"
        aria-pressed={!muted}
        title={muted ? "Sound off" : "Sound on"}
        onClick={toggle}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M11 5 6 9H3v6h3l5 4V5Z" />
          {muted ? (
            <path d="m16 9 5 6M21 9l-5 6" />
          ) : (
            <>
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              <path d="M18.5 5.5a9 9 0 0 1 0 13" />
            </>
          )}
        </svg>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`btn mute-btn${className ? ` ${className}` : ""}`}
      data-testid="mute-button"
      aria-label="Sound on/off"
      aria-pressed={!muted}
      title={muted ? "Sound off" : "Sound on"}
      onClick={toggle}
    >
      <span aria-hidden="true">{muted ? "×" : "♪"}</span>
      <span>{muted ? "Sound off" : "Sound on"}</span>
    </button>
  );
}
