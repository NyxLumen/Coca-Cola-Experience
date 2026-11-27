export type BrushPreset = 'chalk' | 'calligraphic' | 'double-pass' | 'dry-grit';

interface BrushStrokeDef {
  /** Normalized waypoints [x, y] */
  readonly pts: ReadonlyArray<readonly [number, number]>;
  /** Relative width multiplier */
  readonly weight?: number;
  readonly taper?: 'chalk' | 'calligraphic' | 'flare';
  /** Wrist bow curvature perpendicular to stroke */
  readonly bow?: number;
}

interface GlyphSpec {
  readonly advance: number;
  readonly strokes: ReadonlyArray<BrushStrokeDef>;
}

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Hand-crafted uppercase brush-marker alphabet in normalized box x:[0..advance], y:[0..1]
 * (y=0 top, y=1 bottom). Multi-stroke order mimics real hand lettering.
 */
const UPPERCASE_GLYPHS: Record<string, GlyphSpec> = {
  A: {
    advance: 0.72,
    strokes: [
      { pts: [[0.06, 0.96], [0.22, 0.48], [0.38, 0.04]], bow: -0.02 },
      { pts: [[0.38, 0.05], [0.51, 0.50], [0.64, 0.96]], bow: 0.02 },
      { pts: [[0.14, 0.62], [0.36, 0.59], [0.57, 0.57]], weight: 0.88, bow: -0.015 },
    ],
  },
  B: {
    advance: 0.68,
    strokes: [
      { pts: [[0.11, 0.05], [0.10, 0.50], [0.09, 0.95]], bow: -0.015 },
      { pts: [[0.10, 0.07], [0.40, 0.05], [0.57, 0.16], [0.56, 0.34], [0.38, 0.47], [0.11, 0.49]] },
      { pts: [[0.12, 0.48], [0.46, 0.49], [0.61, 0.63], [0.59, 0.84], [0.37, 0.95], [0.09, 0.94]] },
    ],
  },
  C: {
    advance: 0.68,
    strokes: [
      { pts: [[0.61, 0.21], [0.48, 0.06], [0.26, 0.07], [0.11, 0.28], [0.08, 0.57], [0.16, 0.85], [0.37, 0.95], [0.60, 0.82]] },
    ],
  },
  D: {
    advance: 0.70,
    strokes: [
      { pts: [[0.10, 0.05], [0.09, 0.50], [0.10, 0.95]], bow: -0.01 },
      { pts: [[0.09, 0.07], [0.39, 0.08], [0.59, 0.27], [0.61, 0.62], [0.45, 0.88], [0.11, 0.94]] },
    ],
  },
  E: {
    advance: 0.62,
    strokes: [
      { pts: [[0.11, 0.05], [0.10, 0.51], [0.11, 0.95]], bow: -0.015 },
      { pts: [[0.10, 0.06], [0.33, 0.05], [0.55, 0.04]], weight: 0.92, bow: -0.015 },
      { pts: [[0.11, 0.48], [0.30, 0.47], [0.48, 0.45]], weight: 0.88 },
      { pts: [[0.10, 0.94], [0.34, 0.93], [0.57, 0.91]], weight: 0.94, bow: 0.015 },
    ],
  },
  F: {
    advance: 0.58,
    strokes: [
      { pts: [[0.11, 0.05], [0.10, 0.50], [0.09, 0.96]], bow: -0.015 },
      { pts: [[0.10, 0.06], [0.32, 0.05], [0.53, 0.04]], weight: 0.94 },
      { pts: [[0.10, 0.48], [0.29, 0.47], [0.45, 0.45]], weight: 0.88 },
    ],
  },
  G: {
    advance: 0.72,
    strokes: [
      { pts: [[0.60, 0.19], [0.46, 0.05], [0.24, 0.07], [0.10, 0.29], [0.08, 0.60], [0.17, 0.87], [0.41, 0.95], [0.61, 0.79], [0.62, 0.53], [0.37, 0.53]] },
    ],
  },
  H: {
    advance: 0.68,
    strokes: [
      { pts: [[0.10, 0.05], [0.09, 0.50], [0.10, 0.95]], bow: -0.015 },
      { pts: [[0.58, 0.04], [0.57, 0.50], [0.56, 0.95]], bow: 0.015 },
      { pts: [[0.10, 0.50], [0.34, 0.48], [0.57, 0.46]], weight: 0.90, bow: -0.015 },
    ],
  },
  I: {
    advance: 0.34,
    strokes: [
      { pts: [[0.18, 0.05], [0.17, 0.50], [0.16, 0.95]], bow: -0.012 },
    ],
  },
  J: {
    advance: 0.56,
    strokes: [
      { pts: [[0.46, 0.05], [0.45, 0.62], [0.39, 0.86], [0.22, 0.95], [0.07, 0.80]] },
    ],
  },
  K: {
    advance: 0.66,
    strokes: [
      { pts: [[0.11, 0.05], [0.10, 0.50], [0.10, 0.95]] },
      { pts: [[0.56, 0.06], [0.33, 0.31], [0.12, 0.52]] },
      { pts: [[0.24, 0.42], [0.42, 0.68], [0.59, 0.95]] },
    ],
  },
  L: {
    advance: 0.56,
    strokes: [
      { pts: [[0.11, 0.05], [0.10, 0.52], [0.10, 0.94]], bow: -0.015 },
      { pts: [[0.10, 0.93], [0.31, 0.92], [0.51, 0.91]], weight: 0.92, bow: 0.015 },
    ],
  },
  M: {
    advance: 0.84,
    strokes: [
      { pts: [[0.08, 0.95], [0.11, 0.49], [0.15, 0.06]] },
      { pts: [[0.15, 0.07], [0.29, 0.38], [0.42, 0.62]] },
      { pts: [[0.42, 0.62], [0.55, 0.34], [0.69, 0.06]] },
      { pts: [[0.69, 0.06], [0.73, 0.50], [0.76, 0.95]] },
    ],
  },
  N: {
    advance: 0.70,
    strokes: [
      { pts: [[0.10, 0.95], [0.11, 0.49], [0.12, 0.05]] },
      { pts: [[0.12, 0.06], [0.35, 0.50], [0.58, 0.94]] },
      { pts: [[0.58, 0.94], [0.59, 0.49], [0.60, 0.05]] },
    ],
  },
  O: {
    advance: 0.72,
    strokes: [
      { pts: [[0.38, 0.05], [0.17, 0.14], [0.08, 0.44], [0.12, 0.79], [0.33, 0.95], [0.56, 0.84], [0.64, 0.50], [0.56, 0.16], [0.36, 0.05]] },
    ],
  },
  P: {
    advance: 0.64,
    strokes: [
      { pts: [[0.11, 0.05], [0.10, 0.50], [0.09, 0.95]] },
      { pts: [[0.11, 0.07], [0.40, 0.06], [0.56, 0.19], [0.53, 0.39], [0.34, 0.51], [0.11, 0.51]] },
    ],
  },
  Q: {
    advance: 0.74,
    strokes: [
      { pts: [[0.38, 0.05], [0.17, 0.14], [0.08, 0.44], [0.12, 0.79], [0.33, 0.94], [0.56, 0.83], [0.64, 0.49], [0.56, 0.15], [0.36, 0.05]] },
      { pts: [[0.43, 0.72], [0.55, 0.84], [0.67, 0.97]], weight: 0.92 },
    ],
  },
  R: {
    advance: 0.68,
    strokes: [
      { pts: [[0.11, 0.05], [0.10, 0.50], [0.09, 0.95]] },
      { pts: [[0.11, 0.07], [0.41, 0.06], [0.57, 0.19], [0.54, 0.39], [0.34, 0.49], [0.11, 0.50]] },
      { pts: [[0.33, 0.49], [0.47, 0.71], [0.60, 0.95]] },
    ],
  },
  S: {
    advance: 0.64,
    strokes: [
      { pts: [[0.55, 0.16], [0.40, 0.05], [0.19, 0.10], [0.12, 0.28], [0.27, 0.44], [0.49, 0.58], [0.57, 0.79], [0.41, 0.94], [0.18, 0.91], [0.08, 0.77]] },
    ],
  },
  T: {
    advance: 0.64,
    strokes: [
      { pts: [[0.04, 0.07], [0.32, 0.05], [0.60, 0.04]], weight: 0.94, bow: -0.02 },
      { pts: [[0.32, 0.06], [0.31, 0.50], [0.30, 0.95]], bow: 0.015 },
    ],
  },
  U: {
    advance: 0.68,
    strokes: [
      { pts: [[0.11, 0.06], [0.11, 0.56], [0.18, 0.86], [0.35, 0.95], [0.52, 0.84], [0.57, 0.54], [0.58, 0.05]] },
    ],
  },
  V: {
    advance: 0.66,
    strokes: [
      { pts: [[0.07, 0.06], [0.20, 0.52], [0.33, 0.95]] },
      { pts: [[0.33, 0.95], [0.47, 0.51], [0.60, 0.05]] },
    ],
  },
  W: {
    advance: 0.92,
    strokes: [
      { pts: [[0.05, 0.06], [0.15, 0.53], [0.24, 0.95]] },
      { pts: [[0.24, 0.95], [0.36, 0.54], [0.46, 0.24]] },
      { pts: [[0.46, 0.24], [0.57, 0.56], [0.68, 0.95]] },
      { pts: [[0.68, 0.95], [0.78, 0.52], [0.87, 0.06]] },
    ],
  },
  X: {
    advance: 0.66,
    strokes: [
      { pts: [[0.08, 0.06], [0.33, 0.50], [0.58, 0.95]] },
      { pts: [[0.58, 0.06], [0.33, 0.50], [0.08, 0.95]] },
    ],
  },
  Y: {
    advance: 0.64,
    strokes: [
      { pts: [[0.06, 0.06], [0.21, 0.31], [0.33, 0.51]] },
      { pts: [[0.59, 0.05], [0.46, 0.30], [0.33, 0.51]] },
      { pts: [[0.33, 0.50], [0.32, 0.73], [0.31, 0.96]] },
    ],
  },
  Z: {
    advance: 0.64,
    strokes: [
      { pts: [[0.07, 0.07], [0.33, 0.06], [0.57, 0.05]] },
      { pts: [[0.56, 0.06], [0.32, 0.50], [0.08, 0.93]] },
      { pts: [[0.08, 0.94], [0.33, 0.93], [0.59, 0.91]] },
    ],
  },
  '-': {
    advance: 0.44,
    strokes: [{ pts: [[0.08, 0.50], [0.22, 0.49], [0.36, 0.48]], weight: 0.85 }],
  },
  ' ': {
    advance: 0.36,
    strokes: [],
  },
};

function stripAccents(ch: string): string {
  return ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

/**
 * Evaluates Catmull-Rom point along 4 points p0..p3 at t in [0..1].
 */
function catmullRom2D(
  p0: readonly [number, number],
  p1: readonly [number, number],
  p2: readonly [number, number],
  p3: readonly [number, number],
  t: number
): readonly [number, number] {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

function sampleSmoothPoints(
  pts: ReadonlyArray<readonly [number, number]>,
  bow: number,
  stepsPerSeg: number
): Array<{ x: number; y: number; t: number }> {
  if (pts.length < 2) return pts.map(([x, y]) => ({ x, y, t: 0 }));

  const out: Array<{ x: number; y: number; t: number }> = [];
  const segCount = pts.length - 1;
  const dxFull = pts[segCount][0] - pts[0][0];
  const dyFull = pts[segCount][1] - pts[0][1];
  const fullLen = Math.hypot(dxFull, dyFull) || 1;
  const nx = -dyFull / fullLen;
  const ny = dxFull / fullLen;

  for (let i = 0; i < segCount; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(segCount, i + 2)];
    for (let s = 0; s < stepsPerSeg; s++) {
      const localT = s / stepsPerSeg;
      const u = (i + localT) / segCount;
      const [rx, ry] = catmullRom2D(p0, p1, p2, p3, localT);
      const bowAmt = Math.sin(u * Math.PI) * bow;
      out.push({ x: rx + nx * bowAmt, y: ry + ny * bowAmt, t: u });
    }
  }
  const last = pts[segCount];
  out.push({ x: last[0], y: last[1], t: 1 });
  return out;
}

function evaluateTaper(t: number, mode: 'chalk' | 'calligraphic' | 'flare'): number {
  const c = Math.max(0, Math.min(1, t));
  if (mode === 'calligraphic') {
    return 0.42 + 0.62 * Math.pow(Math.sin(Math.PI * c), 0.72);
  }
  if (mode === 'flare') {
    const outRamp = Math.min(1, (1 - c) / 0.25);
    return (0.95 - 0.25 * c) * (outRamp * outRamp * (3 - 2 * outRamp));
  }
  const inRamp = Math.min(1, c / 0.14);
  const outRamp = Math.min(1, (1 - c) / 0.14);
  const endR = inRamp * inRamp * (3 - 2 * inRamp) * (outRamp * outRamp * (3 - 2 * outRamp));
  return (0.58 + 0.46 * Math.pow(Math.sin(Math.PI * c), 0.5)) * (0.45 + 0.55 * endR);
}

/**
 * Renders an arbitrary hand-authored stroke in physical pixels using the specified
 * brush preset ('chalk' | 'calligraphic' | 'double-pass' | 'dry-grit') matching
 * ScribbleAccentSystem's dry chalk & ink bristle character.
 */
export function drawBrushPolyline(
  ctx: CanvasRenderingContext2D,
  pointsPx: ReadonlyArray<readonly [number, number]>,
  baseRadiusPx: number,
  color: string,
  preset: BrushPreset,
  seed: number,
  taperMode: 'chalk' | 'calligraphic' | 'flare' = 'chalk',
  bowPx: number = 0
): void {
  if (pointsPx.length < 2) return;

  // Estimate path length to choose dense sub-pixel dab step count
  let approxLen = 0;
  for (let i = 1; i < pointsPx.length; i++) {
    approxLen += Math.hypot(pointsPx[i][0] - pointsPx[i - 1][0], pointsPx[i][1] - pointsPx[i - 1][1]);
  }
  const segs = Math.max(1, pointsPx.length - 1);
  const stepsPerSeg = Math.max(6, Math.ceil((approxLen / segs) / Math.max(1.1, baseRadiusPx * 0.45)));
  const sampled = sampleSmoothPoints(pointsPx, bowPx, stepsPerSeg);
  const rng = createSeededRng(seed);

  ctx.save();
  ctx.fillStyle = color;
  const baseAlpha = ctx.globalAlpha;

  for (let i = 0; i < sampled.length; i++) {
    const pt = sampled[i];
    const next = sampled[Math.min(sampled.length - 1, i + 1)];
    const prev = sampled[Math.max(0, i - 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const angle = Math.atan2(ty, tx);
    const nx = Math.cos(angle + Math.PI * 0.5);
    const ny = Math.sin(angle + Math.PI * 0.5);

    const taper = evaluateTaper(pt.t, taperMode);
    const r = Math.max(0.55, baseRadiusPx * taper);

    if (preset === 'chalk') {
      const wobble = (rng() - 0.5) * r * 0.36;
      const tooth = rng() > 0.08 ? 0.90 + rng() * 0.10 : 0.48;
      ctx.globalAlpha = baseAlpha * tooth;
      ctx.beginPath();
      ctx.ellipse(
        pt.x + nx * wobble,
        pt.y + ny * wobble,
        r * (0.95 + rng() * 0.22),
        r * (0.82 + rng() * 0.24),
        angle + (rng() - 0.5) * 0.4,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Occasional outer dry chalk flecks along stroke flank
      if (rng() > 0.62) {
        const side = rng() > 0.5 ? 1 : -1;
        ctx.globalAlpha = baseAlpha * (0.28 + rng() * 0.32);
        ctx.beginPath();
        ctx.ellipse(
          pt.x + nx * side * r * (0.72 + rng() * 0.38),
          pt.y + ny * side * r * (0.72 + rng() * 0.38),
          r * 0.38,
          r * 0.28,
          angle,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    } else if (preset === 'calligraphic') {
      // Smooth nib swelling with slight ink density variation at stroke entry/exit
      const nibRatio = 0.62 + 0.42 * Math.sin(pt.t * Math.PI + 0.35);
      ctx.globalAlpha = baseAlpha * 0.96;
      ctx.beginPath();
      ctx.ellipse(
        pt.x,
        pt.y,
        r * 1.05,
        r * nibRatio,
        angle + 0.42,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else if (preset === 'double-pass') {
      const wobble = Math.sin(pt.t * 16.0 + seed) * r * 0.22 + (rng() - 0.5) * r * 0.24;
      ctx.globalAlpha = baseAlpha * 0.92;
      ctx.beginPath();
      ctx.ellipse(
        pt.x + nx * wobble,
        pt.y + ny * wobble,
        r * 0.92,
        r * 0.84,
        angle,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Sketchy companion hairline pass offset gently sideways
      if (rng() > 0.16) {
        const offset = r * (0.78 + Math.sin(pt.t * 11.0) * 0.28);
        ctx.globalAlpha = baseAlpha * (0.38 + rng() * 0.22);
        ctx.beginPath();
        ctx.ellipse(
          pt.x + nx * offset,
          pt.y + ny * offset,
          r * 0.42,
          r * 0.34,
          angle,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    } else {
      // 'dry-grit': high-contrast street-tag bristle grain with organic tooth gaps
      const bristleSkip = rng() < 0.07;
      if (!bristleSkip) {
        const wobble = (rng() - 0.5) * r * 0.46;
        ctx.globalAlpha = baseAlpha * (rng() > 0.12 ? 0.86 + rng() * 0.14 : 0.40);
        ctx.beginPath();
        ctx.ellipse(
          pt.x + nx * wobble,
          pt.y + ny * wobble,
          r * (0.85 + rng() * 0.32),
          r * (0.70 + rng() * 0.32),
          angle + (rng() - 0.5) * 0.55,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      if (rng() > 0.46) {
        const side = rng() > 0.5 ? 1 : -1;
        ctx.globalAlpha = baseAlpha * (0.24 + rng() * 0.34);
        ctx.beginPath();
        ctx.ellipse(
          pt.x + nx * side * r * (0.76 + rng() * 0.42),
          pt.y + ny * side * r * (0.76 + rng() * 0.42),
          r * 0.35,
          r * 0.26,
          angle,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

export function measureHandwrittenLineWidth(text: string, heightPx: number, trackingRatio = 0.10): number {
  const clean = stripAccents(text.trim());
  let total = 0;
  for (let i = 0; i < clean.length; i++) {
    const spec = UPPERCASE_GLYPHS[clean[i]] ?? UPPERCASE_GLYPHS[' '];
    total += spec.advance * heightPx;
    if (i < clean.length - 1) total += trackingRatio * heightPx;
  }
  return total;
}

/**
 * Draws a line of handwritten uppercase marker lettering using progressive
 * brush-stroke paths (no web font) with subtle per-letter organic variation.
 */
export function drawHandwrittenUppercaseLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  originX: number,
  topY: number,
  heightPx: number,
  color: string,
  preset: BrushPreset,
  baseSeed: number,
  strokeRadiusScale: number = 0.056,
  trackingRatio: number = 0.10
): number {
  const clean = stripAccents(text.trim());
  const rng = createSeededRng(baseSeed);
  let cursorX = originX;
  const baseRadius = Math.max(1.15, heightPx * strokeRadiusScale);

  for (let ci = 0; ci < clean.length; ci++) {
    const ch = clean[ci];
    const spec = UPPERCASE_GLYPHS[ch] ?? UPPERCASE_GLYPHS[' '];
    const jitterY = (rng() - 0.5) * heightPx * 0.055;
    const jitterX = (rng() - 0.5) * heightPx * 0.025;
    const jitterTilt = (rng() - 0.5) * 0.085; // expressive hand slant jitter across boil frames
    const jitterScale = 0.94 + rng() * 0.11;
    const charW = spec.advance * heightPx;
    const charCenterX = cursorX + charW * 0.5 + jitterX;
    const charCenterY = topY + heightPx * 0.5 + jitterY;

    for (let si = 0; si < spec.strokes.length; si++) {
      const s = spec.strokes[si];
      const mapped = s.pts.map(([nx, ny]) => {
        const lx = (nx - spec.advance * 0.5) * heightPx * jitterScale;
        const ly = (ny - 0.5) * heightPx * jitterScale;
        // Slight Italic forward lean + organic tilt
        const italicShear = -ly * 0.12;
        const rx = (lx + italicShear) * Math.cos(jitterTilt) - ly * Math.sin(jitterTilt);
        const ry = (lx + italicShear) * Math.sin(jitterTilt) + ly * Math.cos(jitterTilt);
        return [charCenterX + rx, charCenterY + ry] as const;
      });
      drawBrushPolyline(
        ctx,
        mapped,
        baseRadius * (s.weight ?? 1.0),
        color,
        preset,
        baseSeed + ci * 97 + si * 31,
        s.taper ?? (preset === 'calligraphic' ? 'calligraphic' : 'chalk'),
        (s.bow ?? 0) * heightPx
      );
    }

    cursorX += charW + trackingRatio * heightPx;
  }

  return cursorX - originX;
}

/**
 * Hand-crafted expressive cursive brush strokes for prefix words ('Real', 'Pure', 'Feel', 'Open')
 * and shared 'Magic' suffix in normalized box x:[0..1], y:[0..1].
 */
const SCRIPT_WORD_STROKES: Record<'Real', ReadonlyArray<BrushStrokeDef>> = {
  Real: [
    { pts: [[0.032, 0.74], [0.055, 0.44], [0.078, 0.14]], weight: 1.15, taper: 'calligraphic' },
    {
      pts: [[0.056, 0.18], [0.105, 0.11], [0.142, 0.18], [0.126, 0.34], [0.064, 0.43], [0.088, 0.48], [0.116, 0.65], [0.146, 0.75]],
      weight: 1.08,
      taper: 'calligraphic',
    },
    {
      pts: [[0.160, 0.59], [0.205, 0.55], [0.222, 0.45], [0.194, 0.42], [0.165, 0.53], [0.175, 0.69], [0.226, 0.69]],
      weight: 0.96,
      taper: 'calligraphic',
    },
    {
      pts: [[0.295, 0.46], [0.262, 0.43], [0.240, 0.55], [0.246, 0.69], [0.278, 0.68], [0.300, 0.48], [0.298, 0.66], [0.326, 0.68]],
      weight: 0.96,
      taper: 'calligraphic',
    },
    {
      pts: [[0.346, 0.45], [0.376, 0.16], [0.394, 0.13], [0.378, 0.35], [0.358, 0.64], [0.378, 0.71], [0.415, 0.62]],
      weight: 1.00,
      taper: 'calligraphic',
    },
  ],
};

const MAGIC_SUFFIX_STROKES: ReadonlyArray<BrushStrokeDef> = [
  // 'M' expressive upstroke, valley, second peak, downstroke
  {
    pts: [
      [0.478, 0.74],
      [0.502, 0.42],
      [0.528, 0.14],
      [0.556, 0.44],
      [0.582, 0.56],
      [0.620, 0.31],
      [0.654, 0.13],
      [0.648, 0.46],
      [0.646, 0.74],
    ],
    weight: 1.15,
    taper: 'calligraphic',
  },
  // 'a' (Magic)
  {
    pts: [
      [0.728, 0.46],
      [0.696, 0.43],
      [0.674, 0.56],
      [0.680, 0.69],
      [0.712, 0.67],
      [0.733, 0.48],
      [0.730, 0.66],
      [0.756, 0.67],
    ],
    weight: 0.96,
    taper: 'calligraphic',
  },
  // 'g' oval + lower descender loop
  {
    pts: [
      [0.822, 0.46],
      [0.790, 0.43],
      [0.768, 0.56],
      [0.776, 0.68],
      [0.808, 0.66],
      [0.826, 0.47],
      [0.816, 0.76],
      [0.792, 0.93],
      [0.762, 0.90],
      [0.782, 0.77],
      [0.848, 0.65],
    ],
    weight: 0.96,
    taper: 'calligraphic',
  },
  // 'i' stem + dot
  {
    pts: [[0.868, 0.47], [0.862, 0.62], [0.876, 0.68], [0.900, 0.62]],
    weight: 0.95,
    taper: 'calligraphic',
  },
  {
    pts: [[0.873, 0.30], [0.879, 0.315]],
    weight: 1.15,
    taper: 'chalk',
  },
  // 'c' open curve
  {
    pts: [
      [0.956, 0.48],
      [0.932, 0.44],
      [0.908, 0.54],
      [0.912, 0.68],
      [0.946, 0.69],
      [0.974, 0.61],
    ],
    weight: 0.96,
    taper: 'calligraphic',
  },
];

export type ScriptPrefixWord = 'Real';

/**
 * Renders "<Prefix> Magic" + varied dry-brush underline styling into a box
 * with boil-frame wrist jitter so each frame pops with tactile hand-drawn energy.
 */
export function drawRealMagicLockup(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  color: string,
  seed: number = 1971,
  prefix: ScriptPrefixWord = 'Real',
  preset: BrushPreset = 'calligraphic',
  underlineStyle: number = 0
): void {
  const rng = createSeededRng(seed);
  const baseRadius = Math.max(1.3, height * 0.044);
  const strokes = [...SCRIPT_WORD_STROKES[prefix], ...MAGIC_SUFFIX_STROKES];

  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    const dxJit = (rng() - 0.5) * width * 0.008;
    const dyJit = (rng() - 0.5) * height * 0.022;
    const mapped = s.pts.map(
      ([nx, ny]) => [left + nx * width + dxJit, top + ny * height + dyJit] as const
    );
    drawBrushPolyline(
      ctx,
      mapped,
      baseRadius * (s.weight ?? 1.0),
      color,
      preset,
      seed + i * 47,
      s.taper ?? (preset === 'calligraphic' ? 'calligraphic' : 'chalk')
    );
  }

  const uStyle = ((underlineStyle % 4) + 4) % 4;
  if (uStyle === 0 || uStyle === 2) {
    // Classic sweeping swoosh + trailing companion line
    drawBrushPolyline(
      ctx,
      [
        [left + 0.02 * width, top + 0.87 * height + (rng() - 0.5) * 2],
        [left + 0.34 * width, top + 0.825 * height + (rng() - 0.5) * 2],
        [left + 0.69 * width, top + 0.805 * height + (rng() - 0.5) * 2],
        [left + 0.99 * width, top + 0.815 * height + (rng() - 0.5) * 2],
      ],
      Math.max(1.05, height * 0.025),
      color,
      uStyle === 0 ? 'double-pass' : 'chalk',
      seed + 901,
      'flare'
    );
    ctx.save();
    ctx.globalAlpha = 0.78;
    drawBrushPolyline(
      ctx,
      [
        [left + 0.14 * width, top + 0.94 * height],
        [left + 0.48 * width, top + 0.895 * height],
        [left + 0.84 * width, top + 0.885 * height],
      ],
      Math.max(0.85, height * 0.017),
      color,
      'chalk',
      seed + 955,
      'flare'
    );
    ctx.restore();
  } else if (uStyle === 1) {
    // Whipped double-stroke energy underscore
    drawBrushPolyline(
      ctx,
      [
        [left + 0.03 * width, top + 0.86 * height],
        [left + 0.52 * width, top + 0.81 * height],
        [left + 0.98 * width, top + 0.82 * height],
      ],
      Math.max(1.15, height * 0.026),
      color,
      'dry-grit',
      seed + 911,
      'flare'
    );
    drawBrushPolyline(
      ctx,
      [
        [left + 0.22 * width, top + 0.92 * height],
        [left + 0.64 * width, top + 0.89 * height],
        [left + 0.94 * width, top + 0.94 * height],
      ],
      Math.max(0.9, height * 0.019),
      color,
      'calligraphic',
      seed + 921,
      'chalk'
    );
  } else {
    // Bold single wave swoosh + expressive terminal accent ticks
    drawBrushPolyline(
      ctx,
      [
        [left + 0.04 * width, top + 0.88 * height],
        [left + 0.30 * width, top + 0.82 * height],
        [left + 0.66 * width, top + 0.85 * height],
        [left + 0.96 * width, top + 0.80 * height],
      ],
      Math.max(1.2, height * 0.027),
      color,
      'double-pass',
      seed + 931,
      'flare'
    );
  }
}
