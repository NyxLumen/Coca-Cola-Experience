import * as THREE from 'three';
import type { CompositorMode, ScribbleTelemetry } from './types';

export type ScribbleMotifId =
  | 'zigzag'
  | 'double-slash'
  | 'halo-arc'
  | 'spark-burst'
  | 'loop-scribble'
  | 'star-spark'
  | 'wave-squig'
  | 'arrow-flick'
  | 'crown-spikes';

export type ScribbleSocketId =
  | 'top-right-rim'
  | 'top-left-shoulder'
  | 'crown-top'
  | 'mid-right-flank'
  | 'mid-left-flank'
  | 'lower-left-flare'
  | 'lower-right-flare';

type TaperMode = 'chalk' | 'calligraphic' | 'fleck' | 'arrow-tail' | 'flare-out';
type CornerStyle = 'sharp' | 'smooth';

interface StrokeSpec {
  points: ReadonlyArray<readonly [number, number, number]>;
  halfWidth: number;
  taper: TaperMode;
  cornerStyle: CornerStyle;
  segments: number;
  /** Normalized uv.x span [start, end] within motif draw progress 0..1 */
  drawSpan: readonly [number, number];
  /** Preferred brush band in the 4-row atlas (0=chalk, 1=ink, 2=double-pass, 3=grit) */
  bandHint: number;
  /** Subtle wrist bow amplitude for sharp legs */
  legBow?: number;
}

interface MotifSpec {
  id: ScribbleMotifId;
  strokes: ReadonlyArray<StrokeSpec>;
  /** Prefer chalk-boil cycling (0) vs sharp ink alternation (1) */
  durationRange: readonly [number, number];
}

interface SocketSpec {
  id: ScribbleSocketId;
  /** Side offset normalized by can radius (positive = right of can spine) */
  radiusMultiplier: number;
  /** Height offset normalized by can half-height (positive = toward lid) */
  heightMultiplier: number;
  /** Depth offset in world units toward viewer (+ = closer to camera) */
  depthOffset: number;
  /** In-plane base rotation in radians */
  tiltZ: number;
  /** Visual scale of motif in world units */
  scale: number;
  /** Mirror X horizontally so motifs flare outward on the left side */
  mirrorX: 1 | -1;
  /** Outward radial drift direction in view plane [dx, dy] */
  driftDir: readonly [number, number];
  /** Allowed motifs suited to this perimeter location */
  motifs: ReadonlyArray<ScribbleMotifId>;
  /** Quadrant hint for reactive pointer matching */
  sideSign: -1 | 0 | 1;
  verticalBias: -1 | 0 | 1;
}

interface AccentSlot {
  groupA: THREE.Group;
  groupB: THREE.Group;
  groupC: THREE.Group;
  meshA: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  meshB: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  meshC: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  active: boolean;
  age: number;
  duration: number;
  drawInDuration: number;
  wipeOutDuration: number;
  motif: ScribbleMotifId;
  socket: SocketSpec;
  seed: number;
  jitterTilt: number;
  jitterScale: number;
  jitterSideOffset: number;
  jitterHeightOffset: number;
}

const MOTIF_SPECS: Record<ScribbleMotifId, MotifSpec> = {
  // Reference 1: Loose hand-drawn jagged lightning scribble with sharp whipped peaks + stray fleck
  zigzag: {
    id: 'zigzag',
    durationRange: [0.92, 1.18],
    strokes: [
      {
        points: [
          [-0.42, 0.14, 0.0],
          [-0.10, 0.54, 0.015],
          [-0.22, -0.02, 0.005],
          [0.32, 0.24, -0.015],
          [-0.02, -0.18, 0.01],
          [0.44, -0.22, -0.01],
          [0.06, -0.58, 0.01],
        ],
        halfWidth: 0.040,
        taper: 'chalk',
        cornerStyle: 'sharp',
        segments: 18,
        drawSpan: [0.0, 0.92],
        bandHint: 0,
        legBow: 0.020,
      },
      {
        // Tiny stray chalk fleck near upper peak (matches Reference 1 detail)
        points: [
          [-0.21, 0.59, 0.01],
          [-0.17, 0.67, 0.01],
        ],
        halfWidth: 0.024,
        taper: 'fleck',
        cornerStyle: 'smooth',
        segments: 8,
        drawSpan: [0.78, 1.0],
        bandHint: 0,
      },
    ],
  },

  // Reference 2: Two staggered tapered calligraphic diagonal ticks (//)
  'double-slash': {
    id: 'double-slash',
    durationRange: [0.80, 1.04],
    strokes: [
      {
        points: [
          [-0.22, -0.26, 0.0],
          [-0.13, 0.05, 0.01],
          [0.01, 0.36, 0.0],
        ],
        halfWidth: 0.056,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 28,
        drawSpan: [0.0, 0.58],
        bandHint: 1,
      },
      {
        points: [
          [0.03, -0.38, 0.0],
          [0.17, -0.04, 0.012],
          [0.36, 0.30, -0.008],
        ],
        halfWidth: 0.060,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 30,
        drawSpan: [0.34, 1.0],
        bandHint: 1,
      },
    ],
  },

  // Loose rim halo swoosh with a quick echo stroke
  'halo-arc': {
    id: 'halo-arc',
    durationRange: [0.88, 1.10],
    strokes: [
      {
        points: [
          [-0.52, -0.14, -0.03],
          [-0.22, 0.14, 0.02],
          [0.16, 0.21, 0.035],
          [0.52, -0.04, -0.02],
        ],
        halfWidth: 0.042,
        taper: 'chalk',
        cornerStyle: 'smooth',
        segments: 38,
        drawSpan: [0.0, 0.85],
        bandHint: 0,
      },
      {
        points: [
          [-0.14, 0.33, 0.01],
          [0.08, 0.37, 0.02],
          [0.30, 0.29, 0.0],
        ],
        halfWidth: 0.030,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 22,
        drawSpan: [0.46, 1.0],
        bandHint: 1,
      },
    ],
  },

  // Three-ray kinetic pop burst radiating from shoulder/rim
  'spark-burst': {
    id: 'spark-burst',
    durationRange: [0.78, 0.98],
    strokes: [
      {
        points: [
          [-0.16, -0.02, 0.0],
          [-0.28, 0.19, 0.01],
          [-0.36, 0.40, 0.0],
        ],
        halfWidth: 0.046,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 20,
        drawSpan: [0.0, 0.54],
        bandHint: 1,
      },
      {
        points: [
          [0.02, 0.04, 0.0],
          [0.08, 0.29, 0.015],
          [0.16, 0.52, 0.0],
        ],
        halfWidth: 0.050,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 22,
        drawSpan: [0.22, 0.78],
        bandHint: 1,
      },
      {
        points: [
          [0.14, -0.10, 0.0],
          [0.34, 0.03, 0.01],
          [0.54, 0.18, -0.01],
        ],
        halfWidth: 0.044,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 20,
        drawSpan: [0.44, 1.0],
        bandHint: 1,
      },
    ],
  },

  // Playful single freehand loop flourish
  'loop-scribble': {
    id: 'loop-scribble',
    durationRange: [0.94, 1.18],
    strokes: [
      {
        points: [
          [-0.44, -0.22, 0.02],
          [-0.10, 0.18, 0.03],
          [0.22, 0.28, 0.01],
          [0.24, 0.0, -0.02],
          [-0.04, -0.10, -0.01],
          [0.06, 0.22, 0.02],
          [0.46, 0.34, -0.02],
        ],
        halfWidth: 0.038,
        taper: 'chalk',
        cornerStyle: 'smooth',
        segments: 64,
        drawSpan: [0.0, 1.0],
        bandHint: 0,
      },
    ],
  },

  // Loose 4-point hand-flicked comic sparkle / asterisk
  'star-spark': {
    id: 'star-spark',
    durationRange: [0.80, 1.04],
    strokes: [
      {
        points: [
          [-0.07, -0.44, 0.0],
          [0.01, 0.02, 0.015],
          [0.09, 0.46, 0.0],
        ],
        halfWidth: 0.046,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 22,
        drawSpan: [0.0, 0.46],
        bandHint: 1,
      },
      {
        points: [
          [-0.42, 0.05, 0.0],
          [0.0, -0.01, 0.015],
          [0.44, -0.07, 0.0],
        ],
        halfWidth: 0.044,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 22,
        drawSpan: [0.22, 0.68],
        bandHint: 1,
      },
      {
        points: [
          [-0.28, -0.26, 0.0],
          [-0.09, -0.08, 0.01],
        ],
        halfWidth: 0.032,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 10,
        drawSpan: [0.54, 0.86],
        bandHint: 1,
      },
      {
        points: [
          [0.10, 0.11, 0.0],
          [0.29, 0.30, -0.01],
        ],
        halfWidth: 0.032,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 10,
        drawSpan: [0.68, 1.0],
        bandHint: 1,
      },
    ],
  },

  // Sinuous multi-crest chalk fizz wave + short echo dash
  'wave-squig': {
    id: 'wave-squig',
    durationRange: [0.90, 1.14],
    strokes: [
      {
        points: [
          [-0.48, -0.16, 0.0],
          [-0.26, 0.16, 0.02],
          [-0.03, -0.15, -0.01],
          [0.20, 0.17, 0.02],
          [0.42, -0.12, -0.01],
          [0.54, 0.10, 0.0],
        ],
        halfWidth: 0.038,
        taper: 'chalk',
        cornerStyle: 'smooth',
        segments: 54,
        drawSpan: [0.0, 0.86],
        bandHint: 0,
      },
      {
        points: [
          [-0.16, -0.31, 0.01],
          [0.06, -0.22, 0.015],
          [0.28, -0.29, 0.0],
        ],
        halfWidth: 0.028,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 18,
        drawSpan: [0.50, 1.0],
        bandHint: 1,
      },
    ],
  },

  // Sweeping street-tag pointer arrow arcing inward toward the can rim
  'arrow-flick': {
    id: 'arrow-flick',
    durationRange: [0.88, 1.12],
    strokes: [
      {
        // Curved swept tail terminating cleanly inside the arrowhead apex
        points: [
          [0.46, 0.22, -0.02],
          [0.16, 0.29, 0.02],
          [-0.12, 0.14, 0.02],
          [-0.36, -0.06, 0.0],
        ],
        halfWidth: 0.038,
        taper: 'arrow-tail',
        cornerStyle: 'smooth',
        segments: 36,
        drawSpan: [0.0, 0.68],
        bandHint: 0,
      },
      {
        // Upper barb flaring outward from the tip (no 180-deg ribbon pinch)
        points: [
          [-0.37, -0.07, 0.0],
          [-0.33, 0.06, 0.005],
          [-0.28, 0.19, 0.0],
        ],
        halfWidth: 0.036,
        taper: 'flare-out',
        cornerStyle: 'smooth',
        segments: 14,
        drawSpan: [0.58, 0.92],
        bandHint: 0,
      },
      {
        // Lower barb flaring symmetrically outward from the tip
        points: [
          [-0.37, -0.07, 0.0],
          [-0.24, -0.07, 0.005],
          [-0.10, -0.05, 0.0],
        ],
        halfWidth: 0.036,
        taper: 'flare-out',
        cornerStyle: 'smooth',
        segments: 14,
        drawSpan: [0.68, 1.0],
        bandHint: 0,
      },
    ],
  },

  // Playful 3-peak street-art crown with curved base underline
  'crown-spikes': {
    id: 'crown-spikes',
    durationRange: [0.92, 1.16],
    strokes: [
      {
        points: [
          [-0.42, -0.10, 0.0],
          [-0.28, 0.25, 0.015],
          [-0.08, 0.0, 0.01],
          [0.02, 0.32, 0.02],
          [0.16, 0.0, 0.01],
          [0.35, 0.22, 0.01],
          [0.44, -0.10, -0.01],
        ],
        halfWidth: 0.038,
        taper: 'chalk',
        cornerStyle: 'sharp',
        segments: 20,
        drawSpan: [0.0, 0.76],
        bandHint: 0,
        legBow: 0.014,
      },
      {
        points: [
          [-0.36, -0.24, 0.0],
          [0.02, -0.20, 0.015],
          [0.38, -0.24, 0.0],
        ],
        halfWidth: 0.030,
        taper: 'calligraphic',
        cornerStyle: 'smooth',
        segments: 22,
        drawSpan: [0.62, 1.0],
        bandHint: 1,
      },
    ],
  },
};

const SOCKET_SPECS: ReadonlyArray<SocketSpec> = [
  {
    id: 'top-right-rim',
    radiusMultiplier: 1.56,
    heightMultiplier: 0.86,
    depthOffset: 0.08,
    tiltZ: -0.42,
    scale: 0.62,
    mirrorX: 1,
    driftDir: [0.75, 0.65],
    motifs: ['zigzag', 'double-slash', 'spark-burst', 'star-spark', 'arrow-flick', 'crown-spikes'],
    sideSign: 1,
    verticalBias: 1,
  },
  {
    id: 'top-left-shoulder',
    radiusMultiplier: -1.58,
    heightMultiplier: 0.84,
    depthOffset: 0.06,
    tiltZ: 0.36,
    scale: 0.56,
    mirrorX: -1,
    driftDir: [-0.75, 0.65],
    motifs: ['double-slash', 'spark-burst', 'halo-arc', 'zigzag', 'star-spark', 'arrow-flick'],
    sideSign: -1,
    verticalBias: 1,
  },
  {
    id: 'crown-top',
    radiusMultiplier: 0.14,
    heightMultiplier: 1.38,
    depthOffset: 0.06,
    tiltZ: -0.08,
    scale: 0.60,
    mirrorX: 1,
    driftDir: [0.15, 0.98],
    motifs: ['halo-arc', 'double-slash', 'crown-spikes', 'wave-squig'],
    sideSign: 0,
    verticalBias: 1,
  },
  {
    id: 'mid-right-flank',
    radiusMultiplier: 1.60,
    heightMultiplier: 0.16,
    depthOffset: -0.04,
    tiltZ: -0.22,
    scale: 0.58,
    mirrorX: 1,
    driftDir: [0.94, 0.32],
    motifs: ['zigzag', 'loop-scribble', 'double-slash', 'wave-squig', 'arrow-flick'],
    sideSign: 1,
    verticalBias: 0,
  },
  {
    id: 'mid-left-flank',
    radiusMultiplier: -1.60,
    heightMultiplier: 0.10,
    depthOffset: 0.05,
    tiltZ: 0.22,
    scale: 0.57,
    mirrorX: -1,
    driftDir: [-0.94, 0.32],
    motifs: ['loop-scribble', 'zigzag', 'halo-arc', 'wave-squig', 'star-spark'],
    sideSign: -1,
    verticalBias: 0,
  },
  {
    id: 'lower-left-flare',
    radiusMultiplier: -1.54,
    heightMultiplier: -0.46,
    depthOffset: 0.06,
    tiltZ: 0.42,
    scale: 0.50,
    mirrorX: -1,
    driftDir: [-0.85, -0.35],
    motifs: ['double-slash', 'spark-burst', 'star-spark', 'arrow-flick'],
    sideSign: -1,
    verticalBias: -1,
  },
  {
    id: 'lower-right-flare',
    radiusMultiplier: 1.54,
    heightMultiplier: -0.46,
    depthOffset: 0.05,
    tiltZ: -0.42,
    scale: 0.50,
    mirrorX: 1,
    driftDir: [0.85, -0.35],
    motifs: ['double-slash', 'spark-burst', 'star-spark', 'wave-squig'],
    sideSign: 1,
    verticalBias: -1,
  },
];

const SCRIBBLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTangent;
  attribute float aSide;
  attribute float aHalfWidth;
  attribute float aStrokeT;
  attribute float aBandHint;

  uniform float uTime;
  uniform float uSeed;
  uniform float uWidthScale;
  uniform float uBoilAmp;
  uniform float uRefCamDist;

  varying vec2 vUv;
  varying float vStrokeT;
  varying float vBandHint;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vUv = uv;
    vStrokeT = aStrokeT;
    vBandHint = aBandHint;

    vec4 worldCenter = modelMatrix * vec4(position, 1.0);
    vec3 worldTanRaw = (modelMatrix * vec4(aTangent, 0.0)).xyz;
    float tanLen = length(worldTanRaw);
    vec3 worldTan = (tanLen > 0.0001) ? (worldTanRaw / tanLen) : vec3(1.0, 0.0, 0.0);

    vec3 toCam = normalize(cameraPosition - worldCenter.xyz);
    vec3 perp = cross(toCam, worldTan);
    float perpLen = length(perp);
    perp = (perpLen > 0.0001) ? (perp / perpLen) : vec3(0.0, 1.0, 0.0);

    // Stepped 8fps stop-motion "boil" smooth wave (avoids vertex stair-step kinks)
    float boilFrame = floor(uTime * 8.0 + uSeed * 19.0);
    float phaseA = hash12(vec2(boilFrame, uSeed * 31.0)) * 6.28318;
    float phaseB = hash12(vec2(boilFrame + 7.3, uSeed * 13.0)) * 6.28318;
    float jPerp = 0.65 * sin(aStrokeT * 6.28318 + phaseA) + 0.35 * cos(aStrokeT * 12.566 + phaseB);
    float jTan = 0.60 * cos(aStrokeT * 6.28318 + phaseB);

    float camDist = length(cameraPosition - worldCenter.xyz);
    float distComp = clamp(camDist / max(uRefCamDist, 0.1), 0.62, 1.55);

    vec3 boilOffset = perp * (jPerp * uBoilAmp * distComp)
                    + worldTan * (jTan * uBoilAmp * 0.4 * distComp);

    float halfW = aHalfWidth * uWidthScale * distComp;
    vec3 finalWorld = worldCenter.xyz + boilOffset + perp * (aSide * halfW);

    gl_Position = projectionMatrix * viewMatrix * vec4(finalWorld, 1.0);
  }
`;

const SCRIBBLE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tBrushAtlas;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uSeed;
  uniform float uHead;
  uniform float uTail;

  varying vec2 vUv;
  varying float vStrokeT;
  varying float vBandHint;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    float soft = 0.045;
    float headEdge = mix(-soft, 1.0 + soft, clamp(uHead, 0.0, 1.0));
    float tailEdge = mix(-soft, 1.0 + soft, clamp(uTail, 0.0, 1.0));

    float headMask = 1.0 - smoothstep(headEdge - soft, headEdge + soft, vUv.x);
    float tailMask = smoothstep(tailEdge - soft, tailEdge + soft, vUv.x);
    float progressMask = headMask * tailMask;
    if (progressMask < 0.01) discard;

    // 8fps stop-motion brush texture cycling
    float boilFrame = floor(uTime * 8.0 + uSeed * 19.0);
    float cycle = mod(boilFrame + floor(uSeed * 4.0), 3.0);

    float bandIdx = vBandHint;
    if (vBandHint < 0.5) {
      // Chalk style cycles across chalk (0), double-pass sketch (2), and dry grit (3)
      bandIdx = (cycle < 0.5) ? 0.0 : ((cycle < 1.5) ? 2.0 : 3.0);
    } else if (vBandHint < 1.5) {
      // Calligraphic style stays crisp smooth ink (1)
      bandIdx = 1.0;
    }

    float uShift = (hash12(vec2(boilFrame, uSeed * 43.0)) - 0.5) * 0.12;
    float texU = clamp(vStrokeT * 0.86 + 0.07 + uShift, 0.01, 0.99);
    float bandV = (bandIdx + clamp(vUv.y, 0.02, 0.98)) * 0.25;

    vec4 brush = texture2D(tBrushAtlas, vec2(texU, bandV));
    float alpha = brush.a * progressMask * uOpacity;
    if (alpha < 0.04) discard;

    gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 1.0));
  }
`;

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
 * Generates a 512x256 procedural 4-band dry-chalk & calligraphic brush stroke atlas.
 * Each 64px horizontal strip preserves an 8px transparent gutter to prevent filter bleed.
 */
function createChalkBrushAtlasTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const bandHeight = 64;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    const rng = createSeededRng(18860508);

    const drawDab = (x: number, y: number, rx: number, ry: number, alpha: number) => {
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    };

    for (let band = 0; band < 4; band++) {
      const cy = band * bandHeight + bandHeight * 0.5;
      const steps = 420;

      for (let i = 0; i < steps; i++) {
        const u = i / (steps - 1);
        const x = 6 + u * (width - 12);
        const endFade = Math.min(1, u * 18) * Math.min(1, (1 - u) * 18);

        if (band === 0) {
          // Band 0: Rich dry chalk marker with continuous core & gentle outer grain
          const wobble = Math.sin(u * 23.0) * 0.8 + (rng() - 0.5) * 1.1;
          const tooth = rng() > 0.05 ? 0.92 + rng() * 0.08 : 0.48;
          drawDab(x, cy + wobble, 2.6 + rng() * 1.2, 11.5 + rng() * 2.5, tooth * endFade);
          if (rng() > 0.55) {
            const side = rng() > 0.5 ? 1 : -1;
            drawDab(
              x + (rng() - 0.5) * 1.8,
              cy + side * (11.5 + rng() * 4.5),
              1.3 + rng() * 1.2,
              1.6 + rng() * 2.0,
              (0.28 + rng() * 0.34) * endFade
            );
          }
        } else if (band === 1) {
          // Band 1: Clean, bold calligraphic ink stroke with velvety anti-aliased edge
          const wobble = Math.sin(u * 11.0) * 0.35;
          const grad = ctx.createLinearGradient(0, cy - 18, 0, cy + 18);
          grad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
          grad.addColorStop(0.18, `rgba(255, 255, 255, ${(0.88 * endFade).toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(255, 255, 255, ${(0.98 * endFade).toFixed(3)})`);
          grad.addColorStop(0.82, `rgba(255, 255, 255, ${(0.88 * endFade).toFixed(3)})`);
          grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(x - 1.6, cy + wobble - 18, 3.2, 36);
        } else if (band === 2) {
          // Band 2: Double-pass sketchy chalk (solid main stroke + subtle companion hairline)
          const wobble = Math.sin(u * 29.0 + 1.2) * 1.0 + (rng() - 0.5) * 1.1;
          drawDab(x, cy - 1.5 + wobble, 2.4 + rng() * 1.1, 9.8 + rng() * 2.2, 0.92 * endFade);
          if (rng() > 0.20) {
            const hairlineY = cy + 9.5 + Math.sin(u * 19.0) * 1.6 + (rng() - 0.5) * 1.2;
            drawDab(x, hairlineY, 1.8 + rng() * 1.0, 2.5 + rng() * 1.6, (0.36 + rng() * 0.30) * endFade);
          }
        } else {
          // Band 3: Street-tag chalk grain with organic dry tooth
          const wobble = Math.cos(u * 31.0) * 1.1 + (rng() - 0.5) * 1.4;
          const tooth = rng() > 0.08 ? 0.88 + rng() * 0.12 : 0.42;
          drawDab(x, cy + wobble, 2.3 + rng() * 1.3, 10.5 + rng() * 2.8, tooth * endFade);
          if (rng() > 0.45) {
            const side = rng() > 0.5 ? 1 : -1;
            drawDab(
              x + (rng() - 0.5) * 2.0,
              cy + side * (10.5 + rng() * 5.2),
              1.1 + rng() * 1.3,
              1.4 + rng() * 2.0,
              (0.22 + rng() * 0.36) * endFade
            );
          }
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function evaluateTaper(t: number, mode: TaperMode): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (mode === 'calligraphic') {
    return Math.pow(Math.sin(Math.PI * clamped), 0.72);
  }
  if (mode === 'fleck') {
    return Math.pow(Math.sin(Math.PI * clamped), 0.55);
  }
  if (mode === 'arrow-tail') {
    // Tapered tail entry, holds solid stroke weight into the arrowhead junction
    const endIn = Math.min(1, clamped / 0.14);
    const smoothIn = endIn * endIn * (3 - 2 * endIn);
    return (0.45 + 0.55 * Math.pow(clamped, 0.35)) * smoothIn;
  }
  if (mode === 'flare-out') {
    // Full weight at the arrowhead tip junction, crisp tapered barb tip at t=1
    const endOut = Math.min(1, (1 - clamped) / 0.22);
    const smoothOut = endOut * endOut * (3 - 2 * endOut);
    return (0.88 - 0.18 * clamped) * smoothOut;
  }
  // Chalk: bold continuous stroke with organic tapered ends
  const endIn = Math.min(1, clamped / 0.10);
  const endOut = Math.min(1, (1 - clamped) / 0.10);
  const endRamp = endIn * endIn * (3 - 2 * endIn) * (endOut * endOut * (3 - 2 * endOut));
  return (0.42 + 0.58 * Math.pow(Math.sin(Math.PI * clamped), 0.45)) * endRamp;
}

function sampleStrokeCenterline(spec: StrokeSpec): THREE.Vector3[] {
  const rawPts = spec.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  if (rawPts.length < 2) return rawPts;

  if (spec.cornerStyle === 'smooth') {
    const curve = new THREE.CatmullRomCurve3(rawPts, false, 'catmullrom', 0.45);
    return curve.getSpacedPoints(spec.segments);
  }

  // Sharp whipped-corner sampling: subdivides legs with subtle wrist bow and tight Bezier fillets
  const sampled: THREE.Vector3[] = [];
  const legSubdivs = Math.max(4, Math.round(spec.segments / Math.max(1, rawPts.length - 1)));
  const bowAmp = spec.legBow ?? 0.015;

  const legStarts: THREE.Vector3[] = [];
  const legEnds: THREE.Vector3[] = [];

  for (let i = 0; i < rawPts.length - 1; i++) {
    const a = rawPts[i];
    const b = rawPts[i + 1];
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-5) continue;
    dir.divideScalar(len);

    const startTrim = i === 0 ? 0 : Math.min(0.028, len * 0.24);
    const endTrim = i === rawPts.length - 2 ? 0 : Math.min(0.028, len * 0.24);
    legStarts.push(a.clone().addScaledVector(dir, startTrim));
    legEnds.push(b.clone().addScaledVector(dir, -endTrim));
  }

  for (let i = 0; i < legStarts.length; i++) {
    const pStart = legStarts[i];
    const pEnd = legEnds[i];
    const legVec = new THREE.Vector3().subVectors(pEnd, pStart);
    const perpXY = new THREE.Vector3(-legVec.y, legVec.x, 0);
    if (perpXY.lengthSq() > 1e-6) perpXY.normalize();
    const bowSign = i % 2 === 0 ? 1 : -1;

    for (let s = 0; s <= legSubdivs; s++) {
      if (i > 0 && s === 0) continue;
      const u = s / legSubdivs;
      const pt = new THREE.Vector3().lerpVectors(pStart, pEnd, u);
      pt.addScaledVector(perpXY, Math.sin(u * Math.PI) * bowAmp * bowSign);
      sampled.push(pt);
    }

    // Tight quadratic Bezier corner turn into the next leg
    if (i < legStarts.length - 1) {
      const corner = rawPts[i + 1];
      const nextStart = legStarts[i + 1];
      const filletSteps = 3;
      for (let f = 1; f <= filletSteps; f++) {
        const t = f / filletSteps;
        const omt = 1 - t;
        const filletPt = new THREE.Vector3(
          omt * omt * pEnd.x + 2 * omt * t * corner.x + t * t * nextStart.x,
          omt * omt * pEnd.y + 2 * omt * t * corner.y + t * t * nextStart.y,
          omt * omt * pEnd.z + 2 * omt * t * corner.z + t * t * nextStart.z
        );
        sampled.push(filletPt);
      }
    }
  }

  return sampled;
}

function buildMotifGeometry(motif: MotifSpec): THREE.BufferGeometry {
  const positions: number[] = [];
  const tangents: number[] = [];
  const sides: number[] = [];
  const halfWidths: number[] = [];
  const strokeTs: number[] = [];
  const bandHints: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let vertexOffset = 0;

  for (const stroke of motif.strokes) {
    const pts = sampleStrokeCenterline(stroke);
    if (pts.length < 2) continue;

    // Precompute cumulative arc length for uniform stroke parameterization
    const arcLengths: number[] = [0];
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += pts[i].distanceTo(pts[i - 1]);
      arcLengths.push(totalLen);
    }
    const safeLen = Math.max(totalLen, 1e-4);

    const [spanStart, spanEnd] = stroke.drawSpan;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const tan = new THREE.Vector3().subVectors(next, prev);
      if (tan.lengthSq() < 1e-8) {
        tan.set(1, 0, 0);
      } else {
        tan.normalize();
      }

      const strokeT = arcLengths[i] / safeLen;
      const drawU = spanStart + strokeT * (spanEnd - spanStart);
      const hw = stroke.halfWidth * evaluateTaper(strokeT, stroke.taper);

      for (const side of [-1, 1] as const) {
        positions.push(p.x, p.y, p.z);
        tangents.push(tan.x, tan.y, tan.z);
        sides.push(side);
        halfWidths.push(hw);
        strokeTs.push(strokeT);
        bandHints.push(stroke.bandHint);
        uvs.push(drawU, side < 0 ? 0 : 1);
      }

      if (i > 0) {
        const base = vertexOffset + (i - 1) * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    vertexOffset += pts.length * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aTangent', new THREE.Float32BufferAttribute(tangents, 3));
  geometry.setAttribute('aSide', new THREE.Float32BufferAttribute(sides, 1));
  geometry.setAttribute('aHalfWidth', new THREE.Float32BufferAttribute(halfWidths, 1));
  geometry.setAttribute('aStrokeT', new THREE.Float32BufferAttribute(strokeTs, 1));
  geometry.setAttribute('aBandHint', new THREE.Float32BufferAttribute(bandHints, 1));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

function easeOutCubic(t: number): number {
  const u = 1 - Math.max(0, Math.min(1, t));
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Dual-Reality 3D Scribble Accent System
 *
 * Emits sparse, hand-drawn chalk & ink accents around the Coca-Cola can silhouette
 * inside both Reality A (warm chalk white on crimson) and Reality B (crisp charcoal ink
 * on platinum silver), so the fluid compositor slices them naturally across the wave.
 */
export class ScribbleAccentSystem {
  public readonly groupA: THREE.Group;
  public readonly groupB: THREE.Group;
  public readonly groupC: THREE.Group;

  private readonly brushAtlas: THREE.CanvasTexture;
  private readonly motifGeometries: Map<ScribbleMotifId, THREE.BufferGeometry> = new Map();
  private readonly slots: AccentSlot[] = [];

  private readonly canRadius: number;
  private readonly canHalfHeight: number;
  private readonly rng: () => number;

  private enabled: boolean = true;
  private reducedMotion: boolean = false;
  private elapsedTime: number = 0;
  private nextIdleSpawnIn: number = 0.60;
  private reactiveCooldown: number = 0;
  private totalSpawned: number = 0;
  private lastMotif: ScribbleMotifId | null = null;
  private lastSocket: ScribbleSocketId | null = null;

  // Scratch vectors to prevent per-frame allocations
  private readonly tmpCanAxis = new THREE.Vector3();
  private readonly tmpToCam = new THREE.Vector3();
  private readonly tmpViewRight = new THREE.Vector3();
  private readonly tmpViewUp = new THREE.Vector3();
  private readonly tmpBasis = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpTiltQuat = new THREE.Quaternion();
  private readonly tmpWorldPos = new THREE.Vector3();

  // Calibrated Tri-Reality Ink Polarities
  private readonly colorRealityA = new THREE.Color(0xfaf7f2); // Crisp warm chalk white on crimson
  private readonly colorRealityB = new THREE.Color(0x161a22); // Crisp charcoal ink on platinum silver
  private readonly colorRealityC = new THREE.Color(0xf5f2eb); // Crisp chalk white on obsidian black

  constructor(canDimensions: THREE.Vector3, initialEnabled: boolean = true) {
    this.enabled = initialEnabled;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const widthSpan = Math.max(canDimensions.x, canDimensions.z, 0.95);
    this.canRadius = widthSpan * 0.5;
    this.canHalfHeight = Math.max(canDimensions.y, 1.8) * 0.5;
    this.rng = createSeededRng(20261127);

    this.groupA = new THREE.Group();
    this.groupA.name = 'ScribbleAccents_RealityA';

    this.groupB = new THREE.Group();
    this.groupB.name = 'ScribbleAccents_RealityB';

    this.groupC = new THREE.Group();
    this.groupC.name = 'ScribbleAccents_RealityC';

    this.brushAtlas = createChalkBrushAtlasTexture();

    for (const id of Object.keys(MOTIF_SPECS) as ScribbleMotifId[]) {
      this.motifGeometries.set(id, buildMotifGeometry(MOTIF_SPECS[id]));
    }

    const poolSize = 4;
    const defaultGeom = this.motifGeometries.get('zigzag')!;
    for (let i = 0; i < poolSize; i++) {
      const matA = this.createAccentMaterial(this.colorRealityA, 0.95);
      const matB = this.createAccentMaterial(this.colorRealityB, 0.92);
      const matC = this.createAccentMaterial(this.colorRealityC, 0.94);

      const createSlotMesh = (name: string, mat: THREE.ShaderMaterial) => {
        const mesh = new THREE.Mesh(defaultGeom, mat);
        mesh.name = name;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.layers.set(0);
        return mesh;
      };

      const meshA = createSlotMesh(`ScribbleSlotA_${i}`, matA);
      const meshB = createSlotMesh(`ScribbleSlotB_${i}`, matB);
      const meshC = createSlotMesh(`ScribbleSlotC_${i}`, matC);

      const slotGroupA = new THREE.Group();
      slotGroupA.add(meshA);
      this.groupA.add(slotGroupA);

      const slotGroupB = new THREE.Group();
      slotGroupB.add(meshB);
      this.groupB.add(slotGroupB);

      const slotGroupC = new THREE.Group();
      slotGroupC.add(meshC);
      this.groupC.add(slotGroupC);

      this.slots.push({
        groupA: slotGroupA,
        groupB: slotGroupB,
        groupC: slotGroupC,
        meshA,
        meshB,
        meshC,
        active: false,
        age: 0,
        duration: 0.95,
        drawInDuration: 0.16,
        wipeOutDuration: 0.18,
        motif: 'zigzag',
        socket: SOCKET_SPECS[0],
        seed: i * 0.37,
        jitterTilt: 0,
        jitterScale: 1,
        jitterSideOffset: 0,
        jitterHeightOffset: 0,
      });
    }
  }

  private createAccentMaterial(color: THREE.Color, opacity: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      name: 'ScribbleAccent_ShaderMaterial',
      vertexShader: SCRIBBLE_VERTEX_SHADER,
      fragmentShader: SCRIBBLE_FRAGMENT_SHADER,
      uniforms: {
        tBrushAtlas: { value: this.brushAtlas },
        uColor: { value: color.clone() },
        uOpacity: { value: opacity },
        uTime: { value: 0 },
        uSeed: { value: 0 },
        uWidthScale: { value: 0.36 },
        uBoilAmp: { value: this.reducedMotion ? 0.002 : 0.0065 },
        uRefCamDist: { value: 4.95 },
        uHead: { value: 0 },
        uTail: { value: 0 },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clearAll();
    } else if (this.nextIdleSpawnIn > 0.6) {
      this.nextIdleSpawnIn = 0.25;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public clearAll(): void {
    for (const slot of this.slots) {
      slot.active = false;
      slot.meshA.visible = false;
      slot.meshB.visible = false;
      slot.meshC.visible = false;
    }
  }

  /**
   * Triggers a reactive accent near the interaction side on fast pointer motion.
   */
  public notifyPointerMotion(normX: number, normY: number, dx: number, dy: number): void {
    if (!this.enabled || this.reducedMotion) return;
    if (this.reactiveCooldown > 0) return;

    const speed = Math.hypot(dx, dy);
    if (speed < 0.032) return;

    this.spawnNearNormalizedPoint(normX, normY, true);
    this.reactiveCooldown = 0.65;
  }

  /**
   * Triggers a snappy burst when clicking or starting a reality reveal transition.
   */
  public notifyBurst(normX: number = 0.65, normY: number = 0.65): void {
    if (!this.enabled || this.reducedMotion) return;
    if (this.reactiveCooldown > 0.25) return;

    this.spawnNearNormalizedPoint(normX, normY, true);
    this.reactiveCooldown = 0.60;
  }

  /**
   * Deterministic manual spawn helper for automation/QA verification.
   */
  public triggerScribble(motifId?: ScribbleMotifId, socketId?: ScribbleSocketId): boolean {
    if (!this.enabled) return false;
    const socket = socketId
      ? SOCKET_SPECS.find((s) => s.id === socketId) ?? SOCKET_SPECS[0]
      : this.pickSocket(null, null);
    const motif = motifId ?? this.pickMotif(socket, false);
    return this.spawnSlot(socket, motif);
  }

  private spawnNearNormalizedPoint(normX: number, normY: number, kineticBias: boolean): void {
    const activeCount = this.countActive();
    if (activeCount >= 3) return;

    const sideSign: -1 | 1 = normX >= 0.5 ? 1 : -1;
    const verticalBias: -1 | 0 | 1 = normY > 0.62 ? 1 : normY < 0.38 ? -1 : 0;

    const socket = this.pickSocket(sideSign, verticalBias);
    const motif = this.pickMotif(socket, kineticBias);
    if (this.spawnSlot(socket, motif)) {
      this.nextIdleSpawnIn = Math.max(this.nextIdleSpawnIn, 1.50 + this.rng() * 0.80);
    }
  }

  private countActive(): number {
    let count = 0;
    for (const s of this.slots) {
      if (s.active) count++;
    }
    return count;
  }

  private isSocketOccupied(socketId: ScribbleSocketId): boolean {
    for (const s of this.slots) {
      if (s.active && s.socket.id === socketId) return true;
    }
    return false;
  }

  private pickSocket(preferredSide: -1 | 1 | null, preferredVert: -1 | 0 | 1 | null): SocketSpec {
    let candidates = SOCKET_SPECS.filter(
      (s) => !this.isSocketOccupied(s.id) && s.id !== this.lastSocket
    );
    if (candidates.length === 0) {
      candidates = SOCKET_SPECS.filter((s) => !this.isSocketOccupied(s.id));
    }
    if (candidates.length === 0) {
      return SOCKET_SPECS[0];
    }

    if (preferredSide !== null) {
      const sideMatches = candidates.filter((s) => s.sideSign === preferredSide);
      if (sideMatches.length > 0) {
        if (preferredVert !== null) {
          const exact = sideMatches.filter((s) => s.verticalBias === preferredVert);
          if (exact.length > 0) {
            candidates = exact;
          } else {
            candidates = sideMatches;
          }
        } else {
          candidates = sideMatches;
        }
      }
    }

    const idx = Math.floor(this.rng() * candidates.length);
    return candidates[idx];
  }

  private pickMotif(socket: SocketSpec, kineticBias: boolean): ScribbleMotifId {
    let options = socket.motifs.filter((m) => m !== this.lastMotif);
    if (options.length === 0) options = [...socket.motifs];

    if (kineticBias) {
      const kinetic = options.filter(
        (m) =>
          m === 'zigzag' ||
          m === 'spark-burst' ||
          m === 'loop-scribble' ||
          m === 'star-spark' ||
          m === 'arrow-flick' ||
          m === 'crown-spikes'
      );
      if (kinetic.length > 0) options = kinetic;
    }

    const idx = Math.floor(this.rng() * options.length);
    return options[idx];
  }

  private spawnSlot(socket: SocketSpec, motifId: ScribbleMotifId): boolean {
    const slot = this.slots.find((s) => !s.active) ?? this.slots[0];
    const geom = this.motifGeometries.get(motifId);
    if (!geom) return false;

    const spec = MOTIF_SPECS[motifId];
    const [minDur, maxDur] = spec.durationRange;

    slot.active = true;
    slot.age = 0;
    slot.duration = (minDur + this.rng() * (maxDur - minDur)) * 1.15;
    slot.drawInDuration = 0.18 + this.rng() * 0.05;
    slot.wipeOutDuration = 0.21 + this.rng() * 0.05;
    slot.motif = motifId;
    slot.socket = socket;
    slot.seed = this.rng() * 10.0;
    slot.jitterTilt = (this.rng() - 0.5) * 0.16;
    slot.jitterScale = 0.92 + this.rng() * 0.18;
    slot.jitterSideOffset = (this.rng() - 0.5) * 0.05;
    slot.jitterHeightOffset = (this.rng() - 0.5) * 0.06;

    const finalScale = socket.scale * slot.jitterScale;
    for (const mesh of [slot.meshA, slot.meshB, slot.meshC]) {
      mesh.geometry = geom;
      mesh.scale.set(finalScale * socket.mirrorX, finalScale, finalScale);
      mesh.material.uniforms.uSeed.value = slot.seed;
      mesh.material.uniforms.uWidthScale.value = finalScale;
      mesh.material.uniforms.uHead.value = 0;
      mesh.material.uniforms.uTail.value = 0;
      mesh.visible = true;
    }

    this.totalSpawned++;
    this.lastMotif = motifId;
    this.lastSocket = socket.id;
    return true;
  }

  public update(
    deltaSec: number,
    camera: THREE.PerspectiveCamera,
    canMesh: THREE.Mesh,
    mode: CompositorMode
  ): void {
    const isDiagnosticMode =
      mode.startsWith('debug-') || mode.startsWith('fluid-') && mode !== 'fluid-composite';

    if (!this.enabled || isDiagnosticMode) {
      this.groupA.visible = false;
      this.groupB.visible = false;
      this.groupC.visible = false;
      return;
    }

    this.groupA.visible = true;
    this.groupB.visible = true;
    this.groupC.visible = true;

    const dt = Math.min(Math.max(deltaSec, 0), 0.05);
    this.elapsedTime += dt;
    if (this.reactiveCooldown > 0) {
      this.reactiveCooldown = Math.max(0, this.reactiveCooldown - dt);
    }

    // Idle director: lively rhythmic accents with occasional call-and-response pairs
    if (!this.reducedMotion) {
      this.nextIdleSpawnIn -= dt;
      if (this.nextIdleSpawnIn <= 0) {
        const activeNow = this.countActive();
        if (activeNow < 2) {
          // Prefer opposite side when answering an already-active accent
          let preferredSide: -1 | 1 | null = null;
          if (activeNow === 1) {
            const activeSlot = this.slots.find((s) => s.active);
            if (activeSlot && activeSlot.socket.sideSign !== 0) {
              preferredSide = activeSlot.socket.sideSign === 1 ? -1 : 1;
            }
          }
          const socket = this.pickSocket(preferredSide, null);
          const motif = this.pickMotif(socket, false);
          this.spawnSlot(socket, motif);

          // 15% chance of gentle follow-up call-and-response accent on the opposite side
          if (activeNow === 0 && this.rng() < 0.15) {
            this.nextIdleSpawnIn = 0.45 + this.rng() * 0.20;
          } else {
            this.nextIdleSpawnIn = 1.55 + this.rng() * 0.90;
          }
        } else {
          this.nextIdleSpawnIn = 1.10 + this.rng() * 0.60;
        }
      }
    }

    // Build Can-Spine + Camera-Facing Orthonormal Frame (ignores canMesh Y-spin so accents frame silhouette)
    this.tmpCanAxis.set(0, 1, 0).applyEuler(canMesh.rotation).normalize();
    this.tmpToCam.subVectors(camera.position, canMesh.position);
    if (this.tmpToCam.lengthSq() < 1e-6) {
      this.tmpToCam.set(0, 0, 1);
    } else {
      this.tmpToCam.normalize();
    }

    this.tmpViewRight.crossVectors(this.tmpCanAxis, this.tmpToCam);
    if (this.tmpViewRight.lengthSq() < 1e-6) {
      this.tmpViewRight.set(1, 0, 0);
    } else {
      this.tmpViewRight.normalize();
    }
    this.tmpViewUp.crossVectors(this.tmpToCam, this.tmpViewRight).normalize();

    this.tmpBasis.makeBasis(this.tmpViewRight, this.tmpViewUp, this.tmpToCam);
    this.tmpQuat.setFromRotationMatrix(this.tmpBasis);

    for (const slot of this.slots) {
      if (!slot.active) continue;

      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        slot.meshA.visible = false;
        slot.meshB.visible = false;
        slot.meshC.visible = false;
        continue;
      }

      const t = slot.age;
      const headProgress =
        t < slot.drawInDuration ? easeOutCubic(t / slot.drawInDuration) : 1.0;

      const wipeStart = Math.max(slot.drawInDuration, slot.duration - slot.wipeOutDuration);
      const tailProgress =
        t > wipeStart
          ? easeInOutCubic((t - wipeStart) / Math.max(0.01, slot.duration - wipeStart))
          : 0.0;

      // Subtle outward radial drift over lifespan so marks feel energized & un-pinned
      const lifeNorm = t / slot.duration;
      const driftAmt = easeOutCubic(lifeNorm) * 0.045;

      const sideWorld =
        slot.socket.radiusMultiplier * this.canRadius +
        slot.jitterSideOffset +
        slot.socket.driftDir[0] * driftAmt;
      const heightWorld =
        slot.socket.heightMultiplier * this.canHalfHeight +
        slot.jitterHeightOffset +
        slot.socket.driftDir[1] * driftAmt;

      this.tmpWorldPos
        .copy(canMesh.position)
        .addScaledVector(this.tmpViewRight, sideWorld)
        .addScaledVector(this.tmpViewUp, heightWorld)
        .addScaledVector(this.tmpToCam, slot.socket.depthOffset);

      this.tmpTiltQuat.setFromAxisAngle(this.tmpToCam, slot.socket.tiltZ + slot.jitterTilt);
      const finalQuat = this.tmpTiltQuat.multiply(this.tmpQuat);

      slot.groupA.position.copy(this.tmpWorldPos);
      slot.groupA.quaternion.copy(finalQuat);
      slot.groupB.position.copy(this.tmpWorldPos);
      slot.groupB.quaternion.copy(finalQuat);
      slot.groupC.position.copy(this.tmpWorldPos);
      slot.groupC.quaternion.copy(finalQuat);

      for (const mesh of [slot.meshA, slot.meshB, slot.meshC]) {
        mesh.material.uniforms.uTime.value = this.elapsedTime;
        mesh.material.uniforms.uHead.value = headProgress;
        mesh.material.uniforms.uTail.value = tailProgress;
      }
    }
  }

  public getTelemetry(): ScribbleTelemetry {
    const activeMotifs: string[] = [];
    for (const s of this.slots) {
      if (s.active) activeMotifs.push(s.motif);
    }
    return {
      enabled: this.enabled,
      activeCount: activeMotifs.length,
      totalSpawned: this.totalSpawned,
      activeMotifs,
      lastMotif: this.lastMotif,
      lastSocket: this.lastSocket,
    };
  }

  public dispose(): void {
    this.clearAll();
    for (const geom of this.motifGeometries.values()) {
      geom.dispose();
    }
    this.motifGeometries.clear();
    for (const slot of this.slots) {
      slot.meshA.material.dispose();
      slot.meshB.material.dispose();
      slot.meshC.material.dispose();
    }
    this.brushAtlas.dispose();
  }
}
