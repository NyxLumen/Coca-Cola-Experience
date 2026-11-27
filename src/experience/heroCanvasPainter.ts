import * as THREE from 'three';
import { COCA_COLA_LOGO_PATH, COCA_COLA_LOGO_VIEWBOX } from '../components/cocaColaLogoData';

export interface HeroPaintTheme {
  inkPrimary: string;
  inkMuted: string;
  inkFaint: string;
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
  logoColor: '#d60012',
  scriptColor: '#14171f',
  pillBorder: 'rgba(20, 23, 31, 0.48)',
  pillHoverBg: 'rgba(20, 23, 31, 0.08)',
  dotActive: '#c80010',
  dotRing: 'rgba(20, 23, 31, 0.44)',
};

export interface ScribbledCopyVariation {
  readonly lines: ReadonlyArray<string>;
}

export const SCRIBBLE_COPY_VARIATIONS: ReadonlyArray<ScribbledCopyVariation> = [
  { lines: ['GOOD', 'THINGS', 'TASTE', 'BETTER'] },
  { lines: ['POUR', 'A LITTLE', 'MAGIC'] },
  { lines: ['ICE COLD', 'PURE', 'PERFECTION'] },
  { lines: ['TASTE', 'THE', 'FEELING'] },
];

export interface BakedScribbleVariation {
  texA: THREE.CanvasTexture;
  texB: THREE.CanvasTexture;
  rows: number;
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
    return;
  }

  if (kind === 'script-underline') {
    ctx.save();
    ctx.translate(-w * 0.5, -h * 0.5);
    ctx.scale(w / 210, h / 18);
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(3, 10.5);
    ctx.bezierCurveTo(46, 4.2, 126, 3.5, 205, 6.8);
    ctx.stroke();

    ctx.globalAlpha *= 0.75;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(28, 14.5);
    ctx.bezierCurveTo(74, 10.4, 128, 9.8, 178, 11.2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (kind === 'tryme-arrow') {
    ctx.save();
    ctx.translate(-w * 0.5, -h * 0.5);
    ctx.scale(w / 74, h / 44);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(66, 5);
    ctx.bezierCurveTo(42, 4, 21, 15, 11, 35);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(7, 24);
    ctx.lineTo(10.5, 36.5);
    ctx.lineTo(22.5, 31.5);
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

  const ctx = canvas.getContext('2d');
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

  // 3. Crisp Text Runs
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

function drawScribbleCardCanvas(
  lines: ReadonlyArray<string>,
  fontCss: string,
  letterSpacingCss: string,
  lineHeightPx: number,
  width: number,
  height: number,
  dpr: number,
  color: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width * dpr));
  canvas.height = Math.max(1, Math.ceil(height * dpr));

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    ctx.translate(width * 0.5, height * 0.5);
    ctx.rotate((-7 * Math.PI) / 180);

    const totalTextH = lines.length * lineHeightPx;
    const blockW = width * 0.72;
    const startX = -blockW * 0.5;
    const startY = -(totalTextH + 14) * 0.5 + lineHeightPx * 0.5;

    ctx.font = fontCss;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    if ('letterSpacing' in ctx && letterSpacingCss && letterSpacingCss !== 'normal') {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = letterSpacingCss;
    }

    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i].toUpperCase(), startX, startY + i * lineHeightPx);
    }

    // Signature two hand-drawn ink underline ticks directly below final line
    const tickY = startY + (lines.length - 0.5) * lineHeightPx + 4;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(startX + 2, tickY + 2);
    ctx.lineTo(startX + 36, tickY - 1);
    ctx.stroke();

    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(startX + 9, tickY + 8);
    ctx.lineTo(startX + 31, tickY + 6);
    ctx.stroke();

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.premultiplyAlpha = true;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pre-renders all 4 scribbled copy variations in Classic white & Diet charcoal
 * into GPU CanvasTextures so cycling every 3.6s swaps textures with zero per-frame repaints.
 */
export function buildScribbleCopyVariations(
  anchorEl: HTMLElement,
  viewportW: number,
  viewportH: number,
  dpr: number
): {
  rectUv: readonly [number, number, number, number];
  variations: BakedScribbleVariation[];
} | null {
  const rect = anchorEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || viewportW <= 0 || viewportH <= 0) {
    return null;
  }

  const cs = getComputedStyle(anchorEl);
  const fontSizePx = parseFloat(cs.fontSize) || 30;
  const lineHeightPx = Math.max(fontSizePx * 0.96, parseFloat(cs.lineHeight) || fontSizePx * 0.96);
  const fontCss = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const letterSpacingCss = cs.letterSpacing || '0.04em';

  // Generous rotated bounding pad so tilted text & underline ticks never clip
  const boxW = Math.max(rect.width * 1.35, 220);
  const boxH = Math.max(rect.height * 1.45, lineHeightPx * 4.5 + 32);
  const boxLeft = rect.left + rect.width * 0.5 - boxW * 0.5;
  const boxTop = rect.top + rect.height * 0.5 - boxH * 0.5;

  // WebGL UV y=0 is bottom of viewport
  const u0 = boxLeft / viewportW;
  const v0Bottom = 1.0 - (boxTop + boxH) / viewportH;
  const uw = boxW / viewportW;
  const vh = boxH / viewportH;

  const variations: BakedScribbleVariation[] = SCRIBBLE_COPY_VARIATIONS.map((spec) => ({
    texA: drawScribbleCardCanvas(
      spec.lines,
      fontCss,
      letterSpacingCss,
      lineHeightPx,
      boxW,
      boxH,
      dpr,
      CLASSIC_PAINT_THEME.inkMuted
    ),
    texB: drawScribbleCardCanvas(
      spec.lines,
      fontCss,
      letterSpacingCss,
      lineHeightPx,
      boxW,
      boxH,
      dpr,
      DIET_PAINT_THEME.inkMuted
    ),
    rows: spec.lines.length,
  }));

  return {
    rectUv: [u0, v0Bottom, uw, vh] as const,
    variations,
  };
}
