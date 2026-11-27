import * as THREE from 'three';
import { COCA_COLA_LOGO_PATH, COCA_COLA_LOGO_VIEWBOX } from '../components/cocaColaLogoData';
import {
  drawBrushPolyline,
  drawHandwrittenUppercaseLine,
  drawRealMagicLockup,
  measureHandwrittenLineWidth,
  type BrushPreset,
  type ScriptPrefixWord,
} from './handwrittenBrushSystem';
import type { RealityId } from './types';

export interface HeroPaintTheme {
  inkPrimary: string;
  inkMuted: string;
  inkFaint: string;
  inkAccent: string;
  logoColor: string;
  scriptColor: string;
  pillBorder: string;
  pillHoverBg: string;
  dotActive: string;
  dotRing: string;
}

export const CLASSIC_PAINT_THEME: HeroPaintTheme = {
  inkPrimary: '#f5f2eb',
  inkMuted: 'rgba(245, 242, 235, 0.84)',
  inkFaint: 'rgba(245, 242, 235, 0.34)',
  inkAccent: '#f5f2eb',
  logoColor: '#ffffff',
  scriptColor: '#f5f2eb',
  pillBorder: 'rgba(245, 242, 235, 0.58)',
  pillHoverBg: 'rgba(245, 242, 235, 0.16)',
  dotActive: '#ffffff',
  dotRing: 'rgba(255, 255, 255, 0.58)',
};

export const DIET_PAINT_THEME: HeroPaintTheme = {
  inkPrimary: '#14171f',
  inkMuted: 'rgba(20, 23, 31, 0.84)',
  inkFaint: 'rgba(20, 23, 31, 0.30)',
  inkAccent: '#14171f',
  logoColor: '#d60012',
  scriptColor: '#14171f',
  pillBorder: 'rgba(20, 23, 31, 0.48)',
  pillHoverBg: 'rgba(20, 23, 31, 0.08)',
  dotActive: '#c80010',
  dotRing: 'rgba(20, 23, 31, 0.44)',
};

export const ZERO_PAINT_THEME: HeroPaintTheme = {
  inkPrimary: '#f5f2eb',
  inkMuted: 'rgba(245, 242, 235, 0.84)',
  inkFaint: 'rgba(245, 242, 235, 0.32)',
  inkAccent: '#f40009',
  logoColor: '#f40009',
  scriptColor: '#f5f2eb',
  pillBorder: 'rgba(245, 242, 235, 0.56)',
  pillHoverBg: 'rgba(244, 0, 9, 0.16)',
  dotActive: '#f40009',
  dotRing: 'rgba(244, 0, 9, 0.56)',
};

export const HERO_PAINT_THEMES: Record<RealityId, HeroPaintTheme> = {
  classic: CLASSIC_PAINT_THEME,
  diet: DIET_PAINT_THEME,
  zero: ZERO_PAINT_THEME,
};

export interface ScribbledCopyVariation {
  readonly lines: ReadonlyArray<string>;
  readonly preset: BrushPreset;
  readonly seed: number;
}

export const SCRIBBLE_COPY_VARIATIONS: ReadonlyArray<ScribbledCopyVariation> = [
  { lines: ['GOOD', 'THINGS', 'TASTE', 'BETTER'], preset: 'chalk', seed: 101 },
  { lines: ['POUR', 'A LITTLE', 'MAGIC'], preset: 'calligraphic', seed: 202 },
  { lines: ['ICE COLD', 'PURE', 'PERFECTION'], preset: 'double-pass', seed: 303 },
  { lines: ['TASTE', 'THE', 'FEELING'], preset: 'dry-grit', seed: 404 },
];

export interface RealMagicVariation {
  readonly prefix: ScriptPrefixWord;
  readonly preset: BrushPreset;
  readonly underlineStyle: number;
  readonly seed: number;
}

export const REAL_MAGIC_VARIATIONS: ReadonlyArray<RealMagicVariation> = [
  { prefix: 'Real', preset: 'calligraphic', underlineStyle: 0, seed: 1971 },
];

export const TRY_CTA_VARIATIONS: ReadonlyArray<ScribbledCopyVariation> = [
  { lines: ['TRY', 'SOMETHING', 'ELSE'], preset: 'chalk', seed: 501 },
  { lines: ['TASTE', 'THE OTHER', 'SIDE'], preset: 'double-pass', seed: 602 },
  { lines: ['FLIP', 'YOUR', 'REALITY'], preset: 'dry-grit', seed: 703 },
  { lines: ['POUR', 'A NEW', 'REALITY'], preset: 'calligraphic', seed: 804 },
];

export interface BakedScribbleVariation {
  texByReality: Record<RealityId, THREE.Texture>;
  rows: number;
}

export interface BakedBrushSlotSet {
  rectUv: readonly [number, number, number, number];
  variations: BakedScribbleVariation[];
}

let cachedLogoPath: Path2D | null = null;
function getLogoPath(): Path2D {
  if (!cachedLogoPath) {
    cachedLogoPath = new Path2D(COCA_COLA_LOGO_PATH);
  }
  return cachedLogoPath;
}

function resolveColorRole(role: string | undefined, theme: HeroPaintTheme): string {
  switch (role) {
    case 'muted':
      return theme.inkMuted;
    case 'accent':
      return theme.inkAccent;
    case 'script':
      return theme.scriptColor;
    case 'logo':
      return theme.logoColor;
    default:
      return theme.inkPrimary;
  }
}

function getLayoutBoxRelativeToRotate(
  el: HTMLElement,
  rotAncestor: HTMLElement | null
): { cx: number; cy: number; rotDeg: number; dx: number; dy: number; w: number; h: number } | null {
  if (!rotAncestor) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return {
      cx: r.left + r.width * 0.5,
      cy: r.top + r.height * 0.5,
      rotDeg: 0,
      dx: 0,
      dy: 0,
      w: r.width,
      h: r.height,
    };
  }

  const ancRect = rotAncestor.getBoundingClientRect();
  const ancW = rotAncestor.offsetWidth;
  const ancH = rotAncestor.offsetHeight;
  if (ancRect.width <= 0 || ancW <= 0 || ancH <= 0) return null;

  const rotDeg = parseFloat(rotAncestor.dataset.canvasRotate || '0') || 0;
  // Walk offsetLeft/Top up to rotAncestor to keep unrotated local offsets accurate
  let offX = 0;
  let offY = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== rotAncestor) {
    offX += cur.offsetLeft;
    offY += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }

  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const dx = offX + w * 0.5 - ancW * 0.5;
  const dy = offY + h * 0.5 - ancH * 0.5;

  return {
    cx: ancRect.left + ancRect.width * 0.5,
    cy: ancRect.top + ancRect.height * 0.5,
    rotDeg,
    dx,
    dy,
    w,
    h,
  };
}

function applyCanvasTextFont(ctx: CanvasRenderingContext2D, cs: CSSStyleDeclaration): void {
  ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.textBaseline = 'middle';
  const letterSp = cs.letterSpacing;
  if ('letterSpacing' in ctx && letterSp && letterSp !== 'normal') {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = letterSp;
  } else if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  }
}

function paintSvgElement(
  ctx: CanvasRenderingContext2D,
  kind: string,
  w: number,
  h: number,
  color: string
): void {
  if (kind === 'coca-logo') {
    ctx.save();
    ctx.translate(-w * 0.5, -h * 0.5);
    ctx.scale(w / COCA_COLA_LOGO_VIEWBOX.width, h / COCA_COLA_LOGO_VIEWBOX.height);
    ctx.fillStyle = color;
    ctx.fill(getLogoPath());
    ctx.restore();
    return;
  }

  if (kind === 'chevron') {
    ctx.save();
    ctx.translate(-w * 0.5, -h * 0.5);
    ctx.scale(w / 10, h / 6);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(1, 1);
    ctx.lineTo(5, 5);
    ctx.lineTo(9, 1);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Rasterizes the live DOM editorial layer cleanly into a Retina offscreen canvas
 * preserving exact CSS responsive sizing, alignment, and rotations.
 */
export function paintHeroOverlayToCanvas(
  rootEl: HTMLElement,
  canvas: HTMLCanvasElement,
  theme: HeroPaintTheme,
  width: number,
  height: number,
  dpr: number
): void {
  const pixelW = Math.max(1, Math.floor(width * dpr));
  const pixelH = Math.max(1, Math.floor(height * dpr));
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  // 1. Pill borders & control decorations
  const boxEls = rootEl.querySelectorAll<HTMLElement>('[data-canvas-box]');
  for (const el of boxEls) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    const kind = el.dataset.canvasBox;

    if (kind === 'explore') {
      const hovered = el.dataset.canvasHover === 'true';
      const r = rect.height * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rect.left + 0.5, rect.top + 0.5, rect.width - 1, rect.height - 1, r);
      if (hovered) {
        ctx.fillStyle = theme.pillHoverBg;
        ctx.fill();
      }
      ctx.strokeStyle = hovered ? theme.inkPrimary : theme.pillBorder;
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.restore();
    } else if (kind === 'dash') {
      const active = el.dataset.canvasActive === 'true';
      const lineH = active ? 2 : 1;
      ctx.save();
      ctx.fillStyle = active ? theme.inkPrimary : theme.inkFaint;
      ctx.fillRect(rect.left, rect.top + (rect.height - lineH) * 0.5, rect.width, lineH);
      ctx.restore();
    } else if (kind === 'dot') {
      const active = el.dataset.canvasActive === 'true';
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      ctx.save();
      if (active) {
        ctx.strokeStyle = theme.dotRing;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, rect.width * 0.5 - 0.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = theme.dotActive;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = theme.inkFaint;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (kind === 'hamburger') {
      ctx.save();
      ctx.fillStyle = theme.inkPrimary;
      ctx.fillRect(rect.left, rect.top + (rect.height - 1.5) * 0.5, rect.width, 1.5);
      ctx.restore();
    } else if (kind === 'nav-underline') {
      const active = el.dataset.canvasActive === 'true';
      if (active) {
        ctx.save();
        ctx.fillStyle = theme.inkPrimary;
        ctx.fillRect(rect.left, rect.bottom - 5, rect.width, 1.1);
        ctx.restore();
      }
    }
  }

  // 2. Crisp Vector SVGs
  const svgEls = rootEl.querySelectorAll<HTMLElement>('[data-canvas-svg]');
  for (const el of svgEls) {
    const kind = el.dataset.canvasSvg;
    if (!kind) continue;
    const rotAncestor = el.closest<HTMLElement>('[data-canvas-rotate]');
    const geom = getLayoutBoxRelativeToRotate(el, rotAncestor);
    if (!geom) continue;

    ctx.save();
    ctx.translate(geom.cx, geom.cy);
    if (geom.rotDeg !== 0) {
      ctx.rotate((geom.rotDeg * Math.PI) / 180);
    }
    ctx.translate(geom.dx, geom.dy);
    paintSvgElement(
      ctx,
      kind,
      geom.w,
      geom.h,
      resolveColorRole(el.dataset.canvasColor, theme)
    );
    ctx.restore();
  }

  // 3. Crisp Typographic Text Runs (Display, Nav, Eyebrow, Subcopy, Counters)
  // Note: Hand-brushed slots (Real Magic, Try Something Else, Scribble Quote Block) are baked into
  // animated 3-frame boil atlases in build*Variations() so they boil and draw-in independently.
  const textEls = rootEl.querySelectorAll<HTMLElement>('[data-canvas-text]');
  for (const el of textEls) {
    const text = el.textContent ?? '';
    if (!text) continue;
    const rotAncestor = el.closest<HTMLElement>('[data-canvas-rotate]');
    const geom = getLayoutBoxRelativeToRotate(el, rotAncestor);
    if (!geom) continue;

    const cs = getComputedStyle(el);
    const rendered = cs.textTransform === 'uppercase' ? text.toUpperCase() : text;
    const active = el.dataset.canvasActive === 'true';
    const role = active ? 'primary' : el.dataset.canvasText;
    const color = resolveColorRole(role, theme);

    ctx.save();
    ctx.translate(geom.cx, geom.cy);
    if (geom.rotDeg !== 0) {
      ctx.rotate((geom.rotDeg * Math.PI) / 180);
    }
    ctx.translate(geom.dx, geom.dy);
    applyCanvasTextFont(ctx, cs);
    ctx.fillStyle = color;

    if (el.dataset.canvasAlign === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(rendered, 0, 1);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText(rendered, -geom.w * 0.5, 1);
    }
    ctx.restore();
  }

  ctx.restore();
}

const BOIL_FRAMES = 3;

function bakeBoilAtlasTexture(
  width: number,
  height: number,
  dpr: number,
  drawFrame: (ctx: CanvasRenderingContext2D, boilIdx: number) => void
): THREE.Texture {
  const pixelW = Math.max(1, Math.ceil(width * dpr));
  const pixelH = Math.max(1, Math.ceil(height * dpr));
  const totalH = pixelH * BOIL_FRAMES;
  const canvas = document.createElement('canvas');
  canvas.width = pixelW;
  canvas.height = totalH;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.clearRect(0, 0, pixelW, totalH);
    for (let boil = 0; boil < BOIL_FRAMES; boil++) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, boil * pixelH);
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.clip();
      drawFrame(ctx, boil);
      ctx.restore();
    }
    const imgData = ctx.getImageData(0, 0, pixelW, totalH);
    const tex = new THREE.DataTexture(
      new Uint8ClampedArray(imgData.data),
      pixelW,
      totalH,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    tex.colorSpace = THREE.NoColorSpace;
    tex.flipY = true;
    tex.premultiplyAlpha = true;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  const fallback = new THREE.CanvasTexture(canvas);
  fallback.colorSpace = THREE.NoColorSpace;
  fallback.premultiplyAlpha = true;
  fallback.minFilter = THREE.LinearFilter;
  fallback.magFilter = THREE.LinearFilter;
  fallback.generateMipmaps = false;
  fallback.needsUpdate = true;
  return fallback;
}

function rectToWebGlUv(
  boxLeft: number,
  boxTop: number,
  boxW: number,
  boxH: number,
  viewportW: number,
  viewportH: number
): readonly [number, number, number, number] {
  return [
    boxLeft / viewportW,
    1.0 - (boxTop + boxH) / viewportH,
    boxW / viewportW,
    boxH / viewportH,
  ] as const;
}

function drawScribbleCardCanvas(
  spec: ScribbledCopyVariation,
  letterHeightPx: number,
  lineHeightPx: number,
  width: number,
  height: number,
  dpr: number,
  color: string
): THREE.Texture {
  return bakeBoilAtlasTexture(width, height, dpr, (ctx, boil) => {
    ctx.translate(width * 0.5, height * 0.5);
    ctx.rotate((-7 * Math.PI) / 180);

    const { lines, preset, seed } = spec;
    const totalTextH = lines.length * lineHeightPx;
    let maxW = 0;
    for (const line of lines) {
      maxW = Math.max(maxW, measureHandwrittenLineWidth(line, letterHeightPx, 0.11));
    }
    const startX = -maxW * 0.5;
    const startY = -(totalTextH + 14) * 0.5;
    const frameSeed = seed + boil * 997;

    for (let i = 0; i < lines.length; i++) {
      const rowPreset: BrushPreset =
        boil === 1 && preset === 'chalk'
          ? 'double-pass'
          : boil === 2 && preset === 'dry-grit'
            ? 'chalk'
            : i === 1 && preset === 'chalk'
              ? 'double-pass'
              : preset;
      drawHandwrittenUppercaseLine(
        ctx,
        lines[i],
        startX + (i % 2 === 1 ? 3 : 0),
        startY + i * lineHeightPx,
        letterHeightPx,
        color,
        rowPreset,
        frameSeed + i * 211,
        0.062,
        0.11
      );
    }

    const tickY = startY + totalTextH + 5;
    drawBrushPolyline(
      ctx,
      [
        [startX + 1, tickY + 2],
        [startX + 24, tickY],
        [startX + 46, tickY - 2],
      ],
      Math.max(1.15, letterHeightPx * 0.052),
      color,
      preset,
      frameSeed + 777,
      'flare'
    );

    ctx.globalAlpha = 0.72;
    drawBrushPolyline(
      ctx,
      [
        [startX + 9, tickY + 9],
        [startX + 23, tickY + 7.5],
        [startX + 36, tickY + 6.5],
      ],
      Math.max(0.95, letterHeightPx * 0.040),
      color,
      'chalk',
      frameSeed + 888,
      'flare'
    );
  });
}

/**
 * Pre-renders 4 expressive cursive variations for the "Real Magic" slot, each
 * with a 3-frame vertical boil atlas so brush & underline textures jiggle alive.
 */
export function buildRealMagicVariations(
  anchorEl: HTMLElement,
  viewportW: number,
  viewportH: number,
  dpr: number
): BakedBrushSlotSet | null {
  const geom = getLayoutBoxRelativeToRotate(anchorEl, anchorEl);
  if (!geom || viewportW <= 0 || viewportH <= 0) return null;

  const boxW = geom.w * 1.18;
  const boxH = geom.h * 1.24;
  const boxLeft = geom.cx - boxW * 0.5;
  const boxTop = geom.cy - boxH * 0.5;
  const rotRad = (geom.rotDeg * Math.PI) / 180;

  const variations: BakedScribbleVariation[] = REAL_MAGIC_VARIATIONS.map((spec) => {
    const drawVariant = (color: string) =>
      bakeBoilAtlasTexture(boxW, boxH, dpr, (ctx, boil) => {
        ctx.translate(boxW * 0.5, boxH * 0.5);
        ctx.rotate(rotRad);
        const frameSeed = spec.seed + boil * 997;
        const boilPreset: BrushPreset =
          boil === 2 && spec.preset === 'calligraphic' ? 'double-pass' : spec.preset;
        drawRealMagicLockup(
          ctx,
          -geom.w * 0.5,
          -geom.h * 0.5,
          geom.w,
          geom.h,
          color,
          frameSeed,
          spec.prefix,
          boilPreset,
          spec.underlineStyle
        );
      });

    return {
      texByReality: {
        classic: drawVariant(CLASSIC_PAINT_THEME.scriptColor),
        diet: drawVariant(DIET_PAINT_THEME.scriptColor),
        zero: drawVariant(ZERO_PAINT_THEME.scriptColor),
      },
      rows: 1,
    };
  });

  return {
    rectUv: rectToWebGlUv(boxLeft, boxTop, boxW, boxH, viewportW, viewportH),
    variations,
  };
}

/**
 * Pre-renders 4 energetic variations for the top-right action slot
 * ("TRY SOMETHING ELSE", "TASTE THE OTHER SIDE", "FLIP YOUR REALITY", "POUR A NEW REALITY")
 * with 3-frame boil jitter textures.
 */
export function buildTryCtaVariations(
  anchorEl: HTMLElement,
  firstLines: ReadonlyArray<string>,
  viewportW: number,
  viewportH: number,
  dpr: number
): BakedBrushSlotSet | null {
  const geom = getLayoutBoxRelativeToRotate(anchorEl, anchorEl);
  if (!geom || viewportW <= 0 || viewportH <= 0) return null;

  const list: ReadonlyArray<ScribbledCopyVariation> = [
    { ...TRY_CTA_VARIATIONS[0], lines: firstLines },
    ...TRY_CTA_VARIATIONS.slice(1),
  ];

  const count = Math.max(1, firstLines.length);
  const lineStep = geom.h / count;
  const letterH = lineStep * 0.72;
  let maxW = geom.w;
  for (const spec of list) {
    for (const line of spec.lines) {
      maxW = Math.max(maxW, measureHandwrittenLineWidth(line, letterH, 0.11));
    }
  }

  const boxW = Math.max(geom.w * 1.24, maxW * 1.22);
  const boxH = geom.h * 1.28;
  const boxLeft = geom.cx - boxW * 0.5;
  const boxTop = geom.cy - boxH * 0.5;
  const rotRad = (geom.rotDeg * Math.PI) / 180;

  const variations: BakedScribbleVariation[] = list.map((spec) => {
    const drawVariant = (color: string) =>
      bakeBoilAtlasTexture(boxW, boxH, dpr, (ctx, boil) => {
        ctx.translate(boxW * 0.5, boxH * 0.5);
        ctx.rotate(rotRad);
        const frameSeed = spec.seed + boil * 997;
        const n = Math.max(1, spec.lines.length);
        const step = geom.h / n;
        const lH = step * 0.72;
        for (let li = 0; li < n; li++) {
          const lineW = measureHandwrittenLineWidth(spec.lines[li], lH, 0.11);
          const startX = -lineW * 0.5;
          const topY = -geom.h * 0.5 + li * step + (step - lH) * 0.5;
          const p: BrushPreset =
            boil === 1 ? 'double-pass' : li % 2 === 0 ? spec.preset : 'dry-grit';
          drawHandwrittenUppercaseLine(
            ctx,
            spec.lines[li],
            startX,
            topY,
            lH,
            color,
            p,
            frameSeed + li * 137,
            0.062,
            0.11
          );
        }
      });

    return {
      texByReality: {
        classic: drawVariant(CLASSIC_PAINT_THEME.inkPrimary),
        diet: drawVariant(DIET_PAINT_THEME.inkPrimary),
        zero: drawVariant(ZERO_PAINT_THEME.inkPrimary),
      },
      rows: spec.lines.length,
    };
  });

  return {
    rectUv: rectToWebGlUv(boxLeft, boxTop, boxW, boxH, viewportW, viewportH),
    variations,
  };
}

/**
 * Pre-renders all 4 scribbled copy variations in Classic white & Diet charcoal
 * into 3-frame vertical boil atlases so cycling every ~3.6s includes live chalk jitter.
 */
export function buildScribbleCopyVariations(
  anchorEl: HTMLElement,
  viewportW: number,
  viewportH: number,
  dpr: number
): BakedBrushSlotSet | null {
  const rect = anchorEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || viewportW <= 0 || viewportH <= 0) {
    return null;
  }

  const cs = getComputedStyle(anchorEl);
  const fontSizePx = parseFloat(cs.fontSize) || 30;
  const letterHeightPx = fontSizePx * 0.86;
  const lineHeightPx = Math.max(fontSizePx * 1.08, parseFloat(cs.lineHeight) || fontSizePx * 1.08);

  let maxLineW = 0;
  for (const spec of SCRIBBLE_COPY_VARIATIONS) {
    for (const line of spec.lines) {
      maxLineW = Math.max(maxLineW, measureHandwrittenLineWidth(line, letterHeightPx, 0.11));
    }
  }

  // Generous rotated bounding pad so tilted hand-lettered variations & dry-brush ticks never clip
  const boxW = Math.max(rect.width * 1.4, maxLineW * 1.38, 250);
  const boxH = Math.max(rect.height * 1.45, lineHeightPx * 4.5 + 36);
  const boxLeft = rect.left + rect.width * 0.5 - boxW * 0.5;
  const boxTop = rect.top + rect.height * 0.5 - boxH * 0.5;

  const variations: BakedScribbleVariation[] = SCRIBBLE_COPY_VARIATIONS.map((spec) => ({
    texByReality: {
      classic: drawScribbleCardCanvas(
        spec,
        letterHeightPx,
        lineHeightPx,
        boxW,
        boxH,
        dpr,
        CLASSIC_PAINT_THEME.inkPrimary
      ),
      diet: drawScribbleCardCanvas(
        spec,
        letterHeightPx,
        lineHeightPx,
        boxW,
        boxH,
        dpr,
        DIET_PAINT_THEME.inkPrimary
      ),
      zero: drawScribbleCardCanvas(
        spec,
        letterHeightPx,
        lineHeightPx,
        boxW,
        boxH,
        dpr,
        ZERO_PAINT_THEME.inkPrimary
      ),
    },
    rows: spec.lines.length,
  }));

  return {
    rectUv: rectToWebGlUv(boxLeft, boxTop, boxW, boxH, viewportW, viewportH),
    variations,
  };
}
