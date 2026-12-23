import { useEffect, useRef } from 'react';
import { LOOP_S, bake, blinkAt, sample, typingAt, type ArmRig, type Choreography, type Point } from './figureRig';

// ─── One rigged figure ───────────────────────────────────────────────────────
// Draws a choreography from figureRig.ts and plays it. The DOM is the rig:
// body › (torso, prop arm, arms, head), each arm an upper-arm group that holds
// the forearm group that holds the hand. One requestAnimationFrame loop writes
// the joint angles straight to those nodes — no React render per frame.
//
// `animated={false}` (prefers-reduced-motion) leaves the figure in the pose it
// was drawn in. Without a `label` the figure is decoration (the hero sets the
// role's name as text right next to it) and is hidden from assistive tech.

const FILL = 'absolute left-0 top-0 block h-full w-full';

function Sleeve({ from, to, width, canvas, fill, outline }: { from: Point; to: Point; width: number; canvas: readonly [number, number]; fill: string; outline: string }) {
  return (
    <svg viewBox={`0 0 ${canvas[0]} ${canvas[1]}`} aria-hidden className={`${FILL} overflow-visible`}>
      <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={outline} strokeWidth={width + 3} strokeLinecap="round" />
      <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={fill} strokeWidth={width} strokeLinecap="round" />
    </svg>
  );
}

export function RoleFigure({ moves, label, animated, className = '' }: { moves: Choreography; label?: string; animated: boolean; className?: string }) {
  const { rig } = moves;
  const [w, h] = rig.canvas;
  const pct = (p: Point) => `${((p[0] / w) * 100).toFixed(2)}% ${((p[1] / h) * 100).toFixed(2)}%`;
  const nodes = useRef<Record<string, HTMLElement | null>>({});
  const bind = (key: string) => (el: HTMLElement | null) => {
    nodes.current[key] = el;
  };

  useEffect(() => {
    if (!animated) return;
    const tracks = bake(moves);
    const turn = (key: string, deg: number) => {
      const el = nodes.current[key];
      if (el) el.style.transform = `rotate(${deg.toFixed(2)}deg)`;
    };
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      turn('body', sample(tracks.body, t));
      turn('head', sample(tracks.head, t));
      if (tracks.prop) turn('prop', sample(tracks.prop, t));
      for (const key of Object.keys(tracks.arms)) {
        turn(`upper-${key}`, sample(tracks.arms[key].upper, t));
        turn(`fore-${key}`, sample(tracks.arms[key].fore, t));
      }
      if (moves.typing) turn('typing', typingAt(moves.typing, t % LOOP_S));
      const lid = blinkAt(t);
      for (let i = 0; i < rig.eyes.length; i++) {
        const el = nodes.current[`lid-${i}`];
        if (el) el.style.transform = `scaleY(${lid.toFixed(2)})`;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const held = nodes.current;
    return () => {
      cancelAnimationFrame(frame);
      for (const [key, el] of Object.entries(held)) if (el) el.style.transform = key.startsWith('lid-') ? 'scaleY(0)' : '';
    };
  }, [animated, moves, rig.eyes.length]);

  const arm = (key: string, a: ArmRig) => {
    // The sleeve stops a little short of the wrist, so the cuff of the hand
    // picture shows.
    const cuff: Point = [a.elbow[0] + (a.wrist[0] - a.elbow[0]) * 0.86, a.elbow[1] + (a.wrist[1] - a.elbow[1]) * 0.86];
    const hand = <img src={a.hand} alt="" className={FILL} draggable={false} />;
    return (
      <div key={key} ref={bind(`upper-${key}`)} className="absolute inset-0" style={{ transformOrigin: pct(a.shoulder) }}>
        <div ref={bind(`fore-${key}`)} className="absolute inset-0" style={{ transformOrigin: pct(a.elbow) }}>
          {moves.typing ? (
            <div ref={bind('typing')} className="absolute inset-0" style={{ transformOrigin: pct(a.wrist) }}>
              {hand}
            </div>
          ) : (
            hand
          )}
          <Sleeve from={a.elbow} to={cuff} width={a.widths[1]} canvas={rig.canvas} fill={rig.sleeve} outline={rig.sleeveOutline} />
        </div>
        <Sleeve from={a.shoulder} to={a.elbow} width={a.widths[0]} canvas={rig.canvas} fill={rig.sleeve} outline={rig.sleeveOutline} />
      </div>
    );
  };

  return (
    <div
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`relative select-none ${className}`}
      style={{ height: rig.height, width: (rig.height * w) / h }}
    >
      {rig.legs ? <img src={rig.legs} alt="" className={FILL} draggable={false} /> : null}
      <div ref={bind('body')} className="absolute inset-0" style={{ transformOrigin: rig.bodyOrigin }}>
        <img src={rig.torso} alt="" className={FILL} draggable={false} />
        {rig.prop ? (
          <img ref={bind('prop')} src={rig.prop.src} alt="" className={FILL} draggable={false} style={{ transformOrigin: pct(rig.prop.pivot) }} />
        ) : null}
        {Object.entries(rig.arms).map(([key, a]) => arm(key, a))}
        <div ref={bind('head')} className="absolute inset-0" style={{ transformOrigin: pct(rig.headPivot) }}>
          <img src={rig.head} alt="" className={FILL} draggable={false} />
          {rig.eyes.map(([cx, cy, rx, ry], i) => (
            <span
              key={i}
              ref={bind(`lid-${i}`)}
              aria-hidden
              className="absolute rounded-full"
              style={{
                left: `${((cx - rx) / w) * 100}%`,
                top: `${((cy - ry) / h) * 100}%`,
                width: `${((2 * rx) / w) * 100}%`,
                height: `${((2 * ry) / h) * 100}%`,
                background: rig.skin,
                transformOrigin: '50% 0',
                transform: 'scaleY(0)',
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
