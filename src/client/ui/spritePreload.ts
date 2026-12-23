const loaded = new Set<string>();
const pending = new Map<string, Promise<boolean>>();

/** Start (or reuse) an image load so sprite sheets are decoded before they are animated. */
export function preloadSprite(file: string): Promise<boolean> {
  if (typeof Image === "undefined") return Promise.resolve(false);
  if (loaded.has(file)) return Promise.resolve(true);
  const existing = pending.get(file);
  if (existing) return existing;
  const promise = new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => {
      loaded.add(file);
      pending.delete(file);
      resolve(true);
    };
    img.onerror = () => {
      pending.delete(file);
      resolve(false);
    };
    img.src = file;
  });
  pending.set(file, promise);
  return promise;
}

export function isSpriteLoaded(file: string): boolean {
  return loaded.has(file);
}
