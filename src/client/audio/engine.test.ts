import { afterEach, describe, expect, it, vi } from "vitest";
import { createAudioEngine, MAX_VOICES, MUTE_KEY, type StorageLike } from "./engine";

class FakeParam {
  value = 0;
  setValueAtTime(v: number) { this.value = v; return this; }
  exponentialRampToValueAtTime(v: number) { this.value = v; return this; }
}

class FakeNode {
  connections = 0;
  disconnections = 0;
  connect(dest: unknown) { this.connections += 1; return dest; }
  disconnect() { this.disconnections += 1; }
}

class FakeGain extends FakeNode { gain = new FakeParam(); }
class FakeFilter extends FakeNode { type = ""; frequency = new FakeParam(); Q = new FakeParam(); }
class FakeSource extends FakeNode {
  type = "";
  frequency = new FakeParam();
  buffer: unknown = null;
  onended: (() => void) | null = null;
  started = false;
  forceStopped = false;
  start() { this.started = true; }
  stop(when?: number) { if (when === undefined) this.forceStopped = true; }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  currentTime = 0;
  sampleRate = 44100;
  state: AudioContextState = "suspended";
  destination = new FakeNode();
  nodes: FakeNode[] = [];
  resumeCount = 0;
  constructor() { FakeAudioContext.instances.push(this); }
  resume() { this.state = "running"; this.resumeCount += 1; return Promise.resolve(); }
  createGain() { const n = new FakeGain(); this.nodes.push(n); return n; }
  createOscillator() { const n = new FakeSource(); this.nodes.push(n); return n; }
  createBufferSource() { const n = new FakeSource(); this.nodes.push(n); return n; }
  createBiquadFilter() { const n = new FakeFilter(); this.nodes.push(n); return n; }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
}

function memoryStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
}

const fakeCreate = () => () => new FakeAudioContext() as unknown as AudioContext;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  FakeAudioContext.instances = [];
});

describe("createAudioEngine", () => {
  it("creates and schedules nodes for a recipe", () => {
    const engine = createAudioEngine({ createContext: fakeCreate(), storage: memoryStorage(), now: () => 0 });
    engine.play("roll");
    expect(FakeAudioContext.instances).toHaveLength(1);
    const ctx = FakeAudioContext.instances[0];
    expect(ctx.nodes.filter((n) => n instanceof FakeSource)).toHaveLength(4);
    expect(ctx.nodes.filter((n) => n instanceof FakeFilter)).toHaveLength(4);
    expect(ctx.nodes.filter((n) => n.connections > 0).length).toBeGreaterThan(0);
    engine.dispose();
  });

  it("drops the oldest voices past 6 simultaneous sounds", () => {
    vi.useFakeTimers();
    const engine = createAudioEngine({ createContext: fakeCreate(), storage: memoryStorage(), now: () => Date.now() });
    for (let i = 0; i < MAX_VOICES + 3; i += 1) engine.play("hop");
    const ctx = FakeAudioContext.instances[0];
    const sources = ctx.nodes.filter((n) => n instanceof FakeSource) as FakeSource[];
    expect(sources).toHaveLength(MAX_VOICES + 3);
    expect(sources.filter((s) => s.forceStopped)).toHaveLength(3);
    expect(sources.filter((s) => s.disconnections > 0)).toHaveLength(3);
    engine.dispose();
  });

  it("disconnects nodes when the sound ends", () => {
    vi.useFakeTimers();
    const engine = createAudioEngine({ createContext: fakeCreate(), storage: memoryStorage(), now: () => 0 });
    engine.play("hop");
    const ctx = FakeAudioContext.instances[0];
    const osc = ctx.nodes.find((n) => n instanceof FakeSource) as FakeSource;
    expect(osc.started).toBe(true);
    expect(osc.disconnections).toBe(0);
    vi.advanceTimersByTime(200);
    expect(osc.disconnections).toBe(1);
    expect(ctx.nodes.filter((n) => n.disconnections > 0).length).toBeGreaterThanOrEqual(2);
    engine.dispose();
  });

  it("persists muted state and creates nothing while muted", () => {
    const storage = memoryStorage();
    const engine = createAudioEngine({ createContext: fakeCreate(), storage, now: () => 0 });
    engine.setMuted(true);
    expect(storage.map.get(MUTE_KEY)).toBe("1");
    engine.play("roll");
    engine.unlock();
    expect(FakeAudioContext.instances).toHaveLength(0);
    engine.setMuted(false);
    expect(storage.map.get(MUTE_KEY)).toBe("0");
    engine.play("hop");
    expect(FakeAudioContext.instances).toHaveLength(1);

    const restored = createAudioEngine({ createContext: fakeCreate(), storage, now: () => 0 });
    expect(restored.isMuted()).toBe(false);
    storage.setItem(MUTE_KEY, "1");
    expect(createAudioEngine({ createContext: fakeCreate(), storage, now: () => 0 }).isMuted()).toBe(true);
    engine.dispose();
    restored.dispose();
  });

  it("logs and ignores storage failures", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const storage: StorageLike = {
      getItem: () => { throw new Error("get denied"); },
      setItem: () => { throw new Error("set denied"); },
    };
    const engine = createAudioEngine({ createContext: fakeCreate(), storage, now: () => 0 });
    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);
    expect(error).toHaveBeenCalledTimes(2);
    engine.dispose();
  });

  it("is a safe no-op without AudioContext", () => {
    const engine = createAudioEngine({ createContext: () => null, storage: memoryStorage(), now: () => 0 });
    expect(() => { engine.unlock(); engine.play("hop"); engine.setMuted(true); }).not.toThrow();
    expect(engine.isMuted()).toBe(true);
    engine.dispose();
  });

  it("resumes a suspended context on unlock", () => {
    const engine = createAudioEngine({ createContext: fakeCreate(), storage: memoryStorage(), now: () => 0 });
    engine.unlock();
    expect(FakeAudioContext.instances[0].resumeCount).toBe(1);
    engine.unlock();
    expect(FakeAudioContext.instances[0].resumeCount).toBe(1);
    engine.dispose();
  });

  it("plays skin file overrides instead of synthesized recipes", () => {
    vi.useFakeTimers();
    const play = vi.fn();
    const stop = vi.fn();
    const engine = createAudioEngine({
      createContext: fakeCreate(),
      storage: memoryStorage(),
      now: () => 0,
      sounds: { hop: "/skin/default/hop.wav" },
      createFilePlayer: (url) => { expect(url).toBe("/skin/default/hop.wav"); return { play, stop }; },
    });
    engine.play("hop");
    expect(play).toHaveBeenCalledTimes(1);
    expect(FakeAudioContext.instances).toHaveLength(0);
    vi.advanceTimersByTime(3200);
    expect(stop).toHaveBeenCalledTimes(1);
    engine.dispose();
  });
});
