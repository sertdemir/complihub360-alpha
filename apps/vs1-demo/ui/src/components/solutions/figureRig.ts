// ─── Rigged role figures · data and motion maths ─────────────────────────────
// The three figures of the /solutions hero (Abnahme 2026-12-22, canvas
// "Marketing-Heroes · Über Sie, Märkte, Vertrauen" → artboard UeberSieE).
//
// A figure is a torso and a head as pictures, plus arms that are DRAWN: an
// upper arm and a forearm as round-capped strokes in the sleeve colour, with a
// hand picture riding on the forearm. Sleeves cut out of the illustration tear
// open at the joints as soon as they bend this far; drawn ones cannot.
//
// A gesture is authored as wrist targets in the illustration's own pixel
// space. Two-bone IK turns each target into a shoulder and an elbow angle, and
// every joint then follows its angle through a damped spring with a small
// delay of its own. Two things make that read as soft instead of mechanical
// (user feedback 2026-12-22, "zu abgehackt"): the targets glide into each other
// over RAMP_S instead of jumping, and the springs are damped close to critical.
//
// Everything here is a pure function of time, so the component only has to ask
// "what does joint X show at second t".

export type Point = readonly [number, number];

export interface ArmRig {
  shoulder: Point;
  elbow: Point;
  wrist: Point;
  /** Stroke widths of upper arm and forearm, in illustration pixels. */
  widths: readonly [number, number];
  hand: string;
  /** Which of the two IK solutions reads as natural for this arm. */
  elbowBias: 'down' | 'outLeft';
}

export interface FigureRig {
  id: 'founder' | 'desk' | 'tablet';
  canvas: readonly [number, number];
  /** Rendered height in CSS pixels at desktop size. */
  height: number;
  sleeve: string;
  sleeveOutline: string;
  skin: string;
  torso: string;
  head: string;
  headPivot: Point;
  /** Where the body leans from, as CSS transform-origin. */
  bodyOrigin: string;
  eyes: readonly (readonly [number, number, number, number])[];
  arms: Record<string, ArmRig>;
  legs?: string;
  /** A second, picture-only arm (the one holding the tablet). */
  prop?: { src: string; pivot: Point };
}

/** One pose target: at `t` seconds the joint heads for `value` degrees. */
export type Beat = readonly [t: number, value: number];
/** A wrist target; `null` is the rest pose. `bias` overrides the arm's own. */
export type WristBeat = readonly [t: number, target: Point | null, bias?: ArmRig['elbowBias']];
export interface Spring {
  hz: number;
  zeta: number;
  delay: number;
}

export const LOOP_S = 10;
export const RAMP_S = 1.15;
export const SAMPLE_S = 0.05;

const IMG = '/img/figures';

export const FOUNDER: FigureRig = {
  id: 'founder',
  canvas: [600, 1018],
  height: 300,
  sleeve: '#1f3044',
  sleeveOutline: '#162236',
  skin: '#ffefe4',
  torso: `${IMG}/founder-torso.png`,
  head: `${IMG}/founder-head.png`,
  headPivot: [296, 206],
  bodyOrigin: '50% 100%',
  eyes: [
    [292, 107, 8, 9],
    [336, 105, 7, 9],
  ],
  arms: {
    l: { shoulder: [190, 258], elbow: [158, 392], wrist: [97, 318], widths: [46, 38], hand: `${IMG}/founder-hand-l.png`, elbowBias: 'down' },
    r: { shoulder: [404, 258], elbow: [428, 378], wrist: [506, 300], widths: [46, 38], hand: `${IMG}/founder-hand-r.png`, elbowBias: 'down' },
  },
};

export const DESK: FigureRig = {
  id: 'desk',
  canvas: [558, 936],
  height: 252,
  sleeve: '#004d40',
  sleeveOutline: '#0a3830',
  skin: '#efae84',
  torso: `${IMG}/desk-torso.png`,
  head: `${IMG}/desk-head.png`,
  headPivot: [196, 200],
  bodyOrigin: '30% 62%',
  eyes: [[247, 99, 8, 7]],
  arms: {
    a: { shoulder: [140, 270], elbow: [204, 442], wrist: [362, 442], widths: [66, 56], hand: `${IMG}/desk-hands.png`, elbowBias: 'down' },
  },
};

export const TABLET: FigureRig = {
  id: 'tablet',
  canvas: [358, 976],
  height: 292,
  sleeve: '#004a3e',
  sleeveOutline: '#0a3830',
  skin: '#f6ae86',
  torso: `${IMG}/tablet-torso.png`,
  head: `${IMG}/tablet-head.png`,
  headPivot: [192, 188],
  bodyOrigin: '50% 52%',
  eyes: [
    [197, 93, 7, 7],
    [238, 93, 6, 7],
  ],
  arms: {
    a: { shoulder: [54, 248], elbow: [42, 386], wrist: [52, 508], widths: [58, 50], hand: `${IMG}/tablet-hand.png`, elbowBias: 'outLeft' },
  },
  legs: `${IMG}/tablet-legs.png`,
  prop: { src: `${IMG}/tablet-arm.png`, pivot: [312, 392] },
};

const dist = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const norm = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
const DEG = 180 / Math.PI;

/**
 * Two-bone IK. Returns how far the upper arm turns at the shoulder and how far
 * the forearm turns at the elbow, both in CSS degrees (clockwise positive) and
 * both relative to the pose the illustration was drawn in. The forearm value
 * is local: it sits inside the upper arm's rotation.
 */
export function solveArm(arm: ArmRig, target: Point | null, bias = arm.elbowBias): { upper: number; fore: number } {
  const { shoulder: S, elbow: E, wrist: W } = arm;
  const goal = target ?? W;
  const l1 = dist(S, E);
  const l2 = dist(E, W);
  const dx = goal[0] - S[0];
  const dy = goal[1] - S[1];
  // Keep the target inside the reachable ring; a fully stretched arm has no
  // elbow left to choose.
  const d = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(l1 - l2) + 2), l1 + l2 - 2);
  const base = Math.atan2(dy, dx);
  const open = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
  const score = (p: Point) => (bias === 'down' ? p[1] : -p[0]);
  let best: { th: number; e: Point } | null = null;
  for (const sign of [1, -1]) {
    const th = base + sign * open;
    const e: Point = [S[0] + l1 * Math.cos(th), S[1] + l1 * Math.sin(th)];
    if (!best || score(e) > score(best.e)) best = { th, e };
  }
  const { th, e } = best as { th: number; e: Point };
  const reached: Point = [S[0] + d * Math.cos(base), S[1] + d * Math.sin(base)];
  const upper = norm((th - Math.atan2(E[1] - S[1], E[0] - S[0])) * DEG);
  const fore = norm((Math.atan2(reached[1] - e[1], reached[0] - e[0]) - Math.atan2(W[1] - E[1], W[0] - E[0])) * DEG - upper);
  return { upper, fore };
}

/** The target curve: each beat is approached on a smootherstep ramp. */
function targetAt(beats: readonly Beat[], t: number, loop: number): number {
  const n = beats.length;
  let value = beats[n - 1][1];
  for (let i = 0; i < n; i++) {
    const [at, v] = beats[i];
    if (t < at) break;
    const prev = beats[(i - 1 + n) % n][1];
    const next = i + 1 < n ? beats[i + 1][0] : loop;
    const u = Math.min(1, (t - at) / Math.min(RAMP_S, next - at));
    value = prev + (v - prev) * (u * u * u * (u * (u * 6 - 15) + 10));
  }
  return value;
}

/**
 * Runs a damped spring after the target curve and returns one loop of samples,
 * SAMPLE_S apart. Two loops are simulated and the second is kept, so the track
 * starts where it ends and the loop has no seam.
 */
export function springTrack(beats: readonly Beat[], spring: Spring, loop = LOOP_S): Float32Array {
  const count = Math.round(loop / SAMPLE_S);
  const out = new Float32Array(count + 1);
  const w = 2 * Math.PI * spring.hz;
  const dt = 1 / 480;
  const perSample = Math.round(SAMPLE_S / dt);
  let x = 0;
  let v = 0;
  const steps = 2 * count * perSample;
  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    if (i >= count * perSample && i % perSample === 0) out[i / perSample - count] = x;
    const goal = targetAt(beats, (((t - spring.delay) % loop) + loop) % loop, loop);
    const a = -w * w * (x - goal) - 2 * spring.zeta * w * v;
    v += a * dt;
    x += v * dt;
  }
  out[count] = out[0];
  return out;
}

/** Linear read of a track at second `t` (wraps around the loop). */
export function sample(track: Float32Array, t: number, loop = LOOP_S): number {
  const pos = ((((t % loop) + loop) % loop) / loop) * (track.length - 1);
  const i = Math.floor(pos);
  const f = pos - i;
  return track[i] + (track[Math.min(i + 1, track.length - 1)] - track[i]) * f;
}

/** Typing: a quick wobble of the hands that fades in and out with the windows. */
export function typingAt(windows: readonly (readonly [number, number])[], t: number): number {
  let env = 0;
  for (const [a, b] of windows) if (t > a && t < b) env = Math.max(env, Math.min(1, (t - a) / 0.35, (b - t) / 0.35));
  return env * (-1.5 + 3.6 * Math.sin(2 * Math.PI * 2.9 * t) + 1.2 * Math.sin(2 * Math.PI * 4.3 * t + 1));
}

/** Eyelids: closed for a moment every 3.7 s. Returns scaleY of the lid, 0–1. */
export function blinkAt(t: number): number {
  const p = (t % 3.7) / 3.7;
  if (p < 0.91) return 0;
  if (p < 0.94) return (p - 0.91) / 0.03;
  if (p < 0.96) return 1;
  return (1 - p) / 0.04;
}

export interface Choreography {
  rig: FigureRig;
  /** Wrist targets per arm key. */
  wrists: Record<string, readonly WristBeat[]>;
  head: readonly Beat[];
  body: readonly Beat[];
  prop?: readonly Beat[];
  typing?: readonly (readonly [number, number])[];
  springs: { upper: Spring; fore: Spring; head: Spring; body: Spring; prop?: Spring };
  /** Extra delay per arm, so two hands never move as one. */
  armDelay?: Record<string, number>;
}

const SOFT = {
  upper: { hz: 1.05, zeta: 0.82, delay: 0 },
  fore: { hz: 1.3, zeta: 0.74, delay: 0.09 },
  head: { hz: 1.1, zeta: 0.7, delay: 0.14 },
  body: { hz: 0.8, zeta: 0.85, delay: 0 },
  prop: { hz: 1.0, zeta: 0.8, delay: 0.08 },
} as const;

/** Open, hands together, one hand shows, hands together lower, wide open. */
export const FOUNDER_MOVES: Choreography = {
  rig: FOUNDER,
  wrists: {
    r: [[0, null], [0.875, [524, 262]], [2.5, [356, 350]], [4.25, [520, 280]], [5.875, [350, 404]], [7.375, [516, 250]], [8.75, null]],
    l: [[0, null], [0.875, [76, 284]], [2.5, [258, 354]], [4.25, [266, 348]], [5.875, [262, 406]], [7.375, [84, 268]], [8.75, null]],
  },
  head: [[0, 0], [0.875, 2.2], [2.5, -1.2], [4.25, 2.4], [5.875, -2], [7.375, 1.5], [8.75, 0]],
  body: [[0, 0], [0.875, 0.7], [2.5, -0.4], [4.25, 0.9], [5.875, -0.5], [7.375, 0.6], [8.75, 0]],
  springs: SOFT,
  armDelay: { r: 0, l: 0.12 },
};

/** Types, pauses and leans back, points at the screen, types on. */
export const DESK_MOVES: Choreography = {
  rig: DESK,
  wrists: { a: [[0, null], [4.2, [350, 372]], [5.6, [396, 326]], [6.9, [352, 388]], [7.9, null]] },
  head: [[0, 0], [1.4, 3], [2.8, 1], [4.2, -4], [5.6, -2], [6.9, 3], [7.9, 1]],
  body: [[0, 0], [4.2, -1.6], [5.6, -0.9], [6.9, -0.4], [7.9, 0]],
  typing: [[0.3, 3.9], [8.5, 9.8]],
  springs: SOFT,
};

/** Taps the tablet twice, opens the free hand to the side, looks down again. */
export const TABLET_MOVES: Choreography = {
  rig: TABLET,
  wrists: {
    a: [[0, null], [1.0, [212, 374]], [2.4, [234, 346]], [3.5, [210, 376]], [4.7, [-66, 424], 'down'], [6.3, [-84, 392], 'down'], [7.4, [214, 370]], [8.6, null]],
  },
  head: [[0, 0], [1.0, 6], [2.4, 7], [4.7, -3], [6.3, -2], [7.4, 6], [8.6, 0]],
  body: [[0, 0], [1.0, 0.6], [4.7, -0.8], [7.4, 0.5], [8.6, 0]],
  prop: [[0, 0], [1.0, -3], [2.4, -4], [4.7, 1], [7.4, -3], [8.6, 0]],
  springs: SOFT,
};

export interface Tracks {
  arms: Record<string, { upper: Float32Array; fore: Float32Array }>;
  head: Float32Array;
  body: Float32Array;
  prop?: Float32Array;
}

const cache = new WeakMap<Choreography, Tracks>();

/** Bakes a choreography into sampled joint tracks (once per choreography). */
export function bake(moves: Choreography): Tracks {
  const hit = cache.get(moves);
  if (hit) return hit;
  const arms: Tracks['arms'] = {};
  for (const [key, beats] of Object.entries(moves.wrists)) {
    const arm = moves.rig.arms[key];
    const solved = beats.map(([t, target, bias]) => ({ t, ...solveArm(arm, target, bias) }));
    const extra = moves.armDelay?.[key] ?? 0;
    arms[key] = {
      upper: springTrack(solved.map((s) => [s.t, s.upper] as const), { ...moves.springs.upper, delay: moves.springs.upper.delay + extra }),
      fore: springTrack(solved.map((s) => [s.t, s.fore] as const), { ...moves.springs.fore, delay: moves.springs.fore.delay + extra }),
    };
  }
  const tracks: Tracks = {
    arms,
    head: springTrack(moves.head, moves.springs.head),
    body: springTrack(moves.body, moves.springs.body),
    prop: moves.prop && moves.springs.prop ? springTrack(moves.prop, moves.springs.prop) : undefined,
  };
  cache.set(moves, tracks);
  return tracks;
}
