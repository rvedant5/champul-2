import { useEffect, useState } from "react";
import { prefersReducedMotion } from "../board/motion/reducedMotion";
import { sceneBanner, type KillScene as Scene } from "../game/killScene";
import { defaultSkin } from "../skin/skin";
import { Slime } from "./Slime";

interface Props {
  scene: Scene;
  onSkip: () => void;
}

const groundImage = (): string => {
  const key = defaultSkin.killScene.groundTile;
  if (key === "inner") return defaultSkin.board.tiles.inner;
  if (key === "goal") return defaultSkin.board.tiles.goal;
  return defaultSkin.board.tiles.normal;
};

/** Static kill-scene window (M10b fills it with lunge/die motion and sound). */
export function KillScene({ scene, onSkip }: Props) {
  const skin = defaultSkin;
  const reduced = prefersReducedMotion(typeof window !== "undefined" ? window : undefined);
  const [entered, setEntered] = useState(reduced);
  const banner = sceneBanner(scene);
  const victims = scene.victims.slice(0, 2);
  const primaryVictim = victims[0];
  const figureScale = Math.max(2.2, skin.killScene.scale * Math.min(1, (typeof window !== "undefined" ? window.innerWidth : 430) / 430));

  useEffect(() => {
    if (reduced) return;
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  return (
    <div
      className="kill-overlay"
      data-testid="kill-scene"
      role="dialog"
      aria-live="assertive"
      aria-label={banner}
      onClick={onSkip}
    >
      <div
        className={`kill-window${entered && !reduced ? " kill-entered" : ""}${reduced ? " kill-reduced" : ""}`}
        style={{ borderRadius: skin.killScene.windowRadius }}
      >
        <div className="kill-banner-row" data-testid="kill-banner">
          <span className="kill-chip" style={{ background: skin.seats[scene.killerColor].main }} aria-hidden="true" />
          <span className="kill-banner">{banner}</span>
          {primaryVictim ? <span className="kill-chip" style={{ background: skin.seats[primaryVictim.color].main }} aria-hidden="true" /> : null}
        </div>
        <div
          className="kill-stage"
          style={{ backgroundImage: `url(${groundImage()})` }}
        >
          <div className="kill-figure kill-figure-killer">
            <Slime color={scene.killerColor} anim="idle" scale={figureScale} label={`${scene.killerColor} killer slime`} />
          </div>
          {victims.map((victim) => (
            <div key={victim.seat} className="kill-figure kill-figure-victim">
              <Slime color={victim.color} anim="idle" scale={figureScale} label={`${victim.color} victim slime`} />
              {victim.count > 1 ? <span className="kill-count">x{victim.count}</span> : null}
            </div>
          ))}
        </div>
        <div className="kill-hint muted">Tap to skip</div>
      </div>
    </div>
  );
}
