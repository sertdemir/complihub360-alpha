import { describe, expect, it } from 'vitest';
import { DESK_MOVES, FOUNDER, FOUNDER_MOVES, LOOP_S, TABLET_MOVES, bake, blinkAt, sample, solveArm, springTrack, typingAt, type ArmRig, type Point } from './figureRig';

/** Forward kinematics: where the wrist ends up for the angles solveArm returns. */
function wristFor(arm: ArmRig, upper: number, fore: number): Point {
  const rad = Math.PI / 180;
  const a1 = Math.atan2(arm.elbow[1] - arm.shoulder[1], arm.elbow[0] - arm.shoulder[0]) + upper * rad;
  const l1 = Math.hypot(arm.elbow[0] - arm.shoulder[0], arm.elbow[1] - arm.shoulder[1]);
  const e: Point = [arm.shoulder[0] + l1 * Math.cos(a1), arm.shoulder[1] + l1 * Math.sin(a1)];
  const a2 = Math.atan2(arm.wrist[1] - arm.elbow[1], arm.wrist[0] - arm.elbow[0]) + (upper + fore) * rad;
  const l2 = Math.hypot(arm.wrist[0] - arm.elbow[0], arm.wrist[1] - arm.elbow[1]);
  return [e[0] + l2 * Math.cos(a2), e[1] + l2 * Math.sin(a2)];
}

describe('figureRig', () => {
  it('leaves the arm as drawn when the target is the rest pose', () => {
    const { upper, fore } = solveArm(FOUNDER.arms.r, null);
    expect(Math.abs(upper)).toBeLessThan(0.01);
    expect(Math.abs(fore)).toBeLessThan(0.01);
  });

  it('brings the wrist to a reachable target', () => {
    const arm = FOUNDER.arms.r;
    const target: Point = [356, 350];
    const { upper, fore } = solveArm(arm, target);
    const [x, y] = wristFor(arm, upper, fore);
    expect(Math.hypot(x - target[0], y - target[1])).toBeLessThan(0.5);
  });

  it('lets the two hands of the founder meet in front of the body', () => {
    const at = (key: 'l' | 'r') => {
      const arm = FOUNDER.arms[key];
      const beat = FOUNDER_MOVES.wrists[key][2];
      const { upper, fore } = solveArm(arm, beat[1]);
      return wristFor(arm, upper, fore);
    };
    const [lx] = at('l');
    const [rx] = at('r');
    expect(rx - lx).toBeLessThan(110);
    expect(rx - lx).toBeGreaterThan(40);
  });

  it('bakes seamless loops for every figure', () => {
    for (const moves of [FOUNDER_MOVES, DESK_MOVES, TABLET_MOVES]) {
      const tracks = bake(moves);
      const all = [tracks.head, tracks.body, ...Object.values(tracks.arms).flatMap((a) => [a.upper, a.fore])];
      for (const track of all) {
        expect(track[track.length - 1]).toBe(track[0]);
        // No step between two samples is a jump: the motion stays soft.
        let worst = 0;
        for (let i = 1; i < track.length; i++) worst = Math.max(worst, Math.abs(track[i] - track[i - 1]));
        expect(worst).toBeLessThan(14);
        expect(Number.isFinite(sample(track, LOOP_S * 1.5))).toBe(true);
      }
      expect(bake(moves)).toBe(tracks);
    }
  });

  it('follows its target without overshooting wildly', () => {
    const track = springTrack([[0, 0], [2, 40], [6, 0]], { hz: 1.05, zeta: 0.82, delay: 0 });
    const peak = Math.max(...track);
    expect(peak).toBeGreaterThan(38);
    expect(peak).toBeLessThan(43);
  });

  it('types only inside its windows and blinks briefly', () => {
    expect(typingAt([[0.3, 3.9]], 5)).toBeCloseTo(0);
    expect(typingAt([[0.3, 3.9]], 2)).not.toBe(0);
    expect(blinkAt(1)).toBe(0);
    expect(blinkAt(3.7 * 0.95)).toBe(1);
  });
});
