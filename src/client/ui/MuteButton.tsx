import { useEffect, useState } from "react";
import { getAppAudio } from "../audio/instance";

interface Props {
  className?: string;
}

/** 44 px on/off speaker toggle; muted state persists in localStorage. */
export function MuteButton({ className = "" }: Props) {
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
