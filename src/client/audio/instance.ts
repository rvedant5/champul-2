import { defaultSkin } from "../skin/skin";
import { createAudioEngine, type AudioEngine } from "./engine";

let instance: AudioEngine | null = null;

/** One lazy browser engine shared by the game hook and mute buttons. */
export function getAppAudio(): AudioEngine {
  if (instance) return instance;
  const storage = {
    getItem: (key: string) => window.localStorage.getItem(key),
    setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
  };
  instance = createAudioEngine({
    createContext: () => {
      const Ctor = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      return Ctor ? new Ctor() : null;
    },
    storage,
    now: () => Date.now(),
    sounds: defaultSkin.sounds,
  });
  return instance;
}
