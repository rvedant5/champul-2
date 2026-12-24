import { MASTER_GAIN, recipeDurationMs, recipeFor, soundFileFor, type SoundId, type SoundRecipe } from "./sounds";

export const MUTE_KEY = "champul2:muted";
export const MAX_VOICES = 6;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface FilePlayer {
  play(): Promise<void> | void;
  stop(): void;
}

export interface AudioEngineDeps {
  createContext: () => AudioContext | null;
  storage: StorageLike;
  now: () => number;
  sounds?: Partial<Record<SoundId, string>>;
  createFilePlayer?: (url: string) => FilePlayer;
}

export interface AudioEngine {
  play(id: SoundId, opts?: { delayMs?: number; variant?: number }): void;
  setMuted(m: boolean): void;
  isMuted(): boolean;
  unlock(): void;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

interface Voice {
  startedAt: number;
  stop: () => void;
  disconnect: () => void;
}

export function createAudioEngine(deps: AudioEngineDeps): AudioEngine {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let muted = false;
  try {
    const saved = deps.storage.getItem(MUTE_KEY);
    muted = saved === "1" || saved === "true";
  } catch (error) {
    console.error("audio mute read failed", error);
  }
  let voices: Voice[] = [];
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of listeners) listener(); };

  const ensureContext = (): AudioContext | null => {
    if (ctx) return ctx;
    try {
      const created = deps.createContext();
      if (!created) return null;
      const gain = created.createGain();
      gain.gain.value = muted ? 0 : MASTER_GAIN;
      gain.connect(created.destination);
      ctx = created;
      master = gain;
      return created;
    } catch (error) {
      console.error("audio context creation failed", error);
      return null;
    }
  };

  const resume = (context: AudioContext) => {
    if (context.state !== "suspended" || typeof context.resume !== "function") return;
    try {
      const result = context.resume();
      if (result && typeof result.catch === "function") void result.catch((error) => console.error("audio resume failed", error));
    } catch (error) {
      console.error("audio resume failed", error);
    }
  };

  const removeVoice = (voice: Voice) => {
    voices = voices.filter((v) => v !== voice);
  };

  const killAllVoices = () => {
    const current = voices;
    voices = [];
    for (const voice of current) voice.stop();
  };

  const dropOldest = () => {
    while (voices.length >= MAX_VOICES) {
      let oldestIndex = 0;
      for (let i = 1; i < voices.length; i += 1) {
        if (voices[i].startedAt < voices[oldestIndex].startedAt) oldestIndex = i;
      }
      const [oldest] = voices.splice(oldestIndex, 1);
      if (oldest) oldest.stop();
    }
  };

  const getNoiseBuffer = (context: AudioContext): AudioBuffer => {
    if (noiseBuffer) return noiseBuffer;
    const length = Math.max(1, Math.ceil(context.sampleRate * 0.5));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    noiseBuffer = buffer;
    return buffer;
  };

  const scheduleRecipe = (context: AudioContext, gainNode: GainNode, recipe: SoundRecipe, delayMs: number, voice: Voice) => {
    const nodes: AudioNode[] = [];
    const sources: Array<{ stop: () => void }> = [];
    const durationMs = recipeDurationMs(recipe) + delayMs;
    const base = context.currentTime;

    for (const seg of recipe) {
      let source: AudioScheduledSourceNode | null = null;
      try {
        const startAt = base + (delayMs + seg.startMs) / 1000;
        const stopAt = startAt + seg.durMs / 1000;
        if (seg.type === "noise") {
          const bufferSource = context.createBufferSource();
          bufferSource.buffer = getNoiseBuffer(context);
          source = bufferSource;
        } else {
          const osc = context.createOscillator();
          osc.type = seg.type;
          osc.frequency.setValueAtTime(Math.max(1, seg.freqStart), startAt);
          if (seg.freqEnd !== seg.freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(1, seg.freqEnd), stopAt);
          source = osc;
        }
        const gain = context.createGain();
        gain.gain.value = seg.gain;
        let tail: AudioNode = source;
        if (seg.filter) {
          const filter = context.createBiquadFilter();
          filter.type = seg.filter.type;
          filter.frequency.value = seg.filter.freq;
          if (seg.filter.q !== undefined) filter.Q.value = seg.filter.q;
          source.connect(filter);
          nodes.push(filter);
          tail = filter;
        }
        tail.connect(gain);
        gain.connect(gainNode);
        nodes.push(source, gain);
        source.start(startAt);
        source.stop(stopAt);
        sources.push(source);
        if (seg.startMs + seg.durMs === recipeDurationMs(recipe)) {
          source.onended = () => voice.disconnect();
        }
      } catch (error) {
        console.error("audio segment failed", error);
      }
    }

    let disconnected = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    voice.disconnect = () => {
      if (disconnected) return;
      disconnected = true;
      if (timer !== null) clearTimeout(timer);
      for (const node of nodes) {
        try { node.disconnect(); } catch (error) { console.error("audio disconnect failed", error); }
      }
      removeVoice(voice);
    };
    voice.stop = () => {
      for (const source of sources) {
        try { source.stop(); } catch (error) { console.error("audio stop failed", error); }
      }
      voice.disconnect();
    };
    timer = setTimeout(() => voice.disconnect(), Math.max(20, durationMs + 50));
  };

  const scheduleFile = (url: string, delayMs: number, voice: Voice) => {
    const factory = deps.createFilePlayer ?? ((src: string): FilePlayer => {
      const el = new Audio(src);
      el.volume = MASTER_GAIN;
      return { play: () => el.play(), stop: () => { el.pause(); el.removeAttribute("src"); } };
    });
    let player: FilePlayer | null = null;
    let startTimer: ReturnType<typeof setTimeout> | null = null;
    let endTimer: ReturnType<typeof setTimeout> | null = null;
    let disconnected = false;
    const start = () => {
      if (disconnected || muted) return;
      try {
        player = factory(url);
        const result = player.play();
        if (result && typeof result.catch === "function") void result.catch((error) => console.error("audio file play failed", error));
      } catch (error) {
        console.error("audio file play failed", error);
      }
    };
    voice.disconnect = () => {
      if (disconnected) return;
      disconnected = true;
      if (startTimer !== null) clearTimeout(startTimer);
      if (endTimer !== null) clearTimeout(endTimer);
      if (player) player.stop();
      removeVoice(voice);
    };
    voice.stop = () => voice.disconnect();
    if (delayMs > 0) startTimer = setTimeout(start, delayMs);
    else start();
    endTimer = setTimeout(() => voice.disconnect(), Math.max(1500, delayMs + 3000));
  };

  return {
    play(id, opts) {
      if (muted) return;
      const delayMs = Math.max(0, opts?.delayMs ?? 0);
      const url = soundFileFor(deps.sounds, id);
      const context = url ? null : ensureContext();
      if (!url && (!context || !master)) return;
      if (context) resume(context);
      dropOldest();
      const voice: Voice = { startedAt: deps.now(), stop: () => {}, disconnect: () => {} };
      voices.push(voice);
      if (url) scheduleFile(url, delayMs, voice);
      else if (context && master) scheduleRecipe(context, master, recipeFor(id, opts?.variant), delayMs, voice);
    },
    setMuted(m) {
      muted = m;
      try {
        deps.storage.setItem(MUTE_KEY, m ? "1" : "0");
      } catch (error) {
        console.error("audio mute save failed", error);
      }
      if (master) master.gain.value = muted ? 0 : MASTER_GAIN;
      if (muted) killAllVoices();
      notify();
    },
    isMuted() { return muted; },
    unlock() {
      if (muted) return;
      const context = ensureContext();
      if (context) resume(context);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose() {
      killAllVoices();
      listeners.clear();
    },
  };
}
