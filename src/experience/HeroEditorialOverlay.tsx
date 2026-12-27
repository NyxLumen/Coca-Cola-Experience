import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CocaColaLogo } from '../components/CocaColaLogo';
import type { ExperienceEngine } from './ExperienceEngine';
import {
  HERO_PAINT_THEMES,
  buildRealMagicVariations,
  buildScribbleCopyVariations,
  buildTryCtaVariations,
  paintHeroOverlayToCanvas,
  type BakedBrushSlotSet,
} from './heroCanvasPainter';
import { REALITY_CYCLE, type RealityId } from './types';
import './HeroEditorialOverlay.css';

type NavSection = 'products' | 'story' | 'sustainability';
type LocaleCode = 'EN' | 'ES' | 'FR';

interface ProductVariantCopy {
  eyebrow: string;
  line1: string;
  line2: string;
  sub1: string;
  sub2: string;
}

interface LocaleCopy {
  navProducts: string;
  navStory: string;
  navSustainability: string;
  variants: Record<RealityId, ProductVariantCopy>;
  scriptTagline: string;
  exploreCta: string;
  tryLines: ReadonlyArray<string>;
}

const LOCALE_COPY: Record<LocaleCode, LocaleCopy> = {
  EN: {
    navProducts: 'Products',
    navStory: 'Our Story',
    navSustainability: 'Sustainability',
    variants: {
      classic: {
        eyebrow: 'The Original',
        line1: 'COCA',
        line2: 'COLA',
        sub1: 'Same Great Taste.',
        sub2: 'A Brighter Tomorrow.',
      },
      diet: {
        eyebrow: 'Crisp & Light',
        line1: 'DIET',
        line2: 'COKE',
        sub1: 'Same Refreshment.',
        sub2: 'Less Sugar.',
      },
      zero: {
        eyebrow: 'Zero Sugar',
        line1: 'COKE',
        line2: 'ZERO',
        sub1: 'Zero Sugar. Zero Calories.',
        sub2: 'Unmistakably Original.',
      },
    },
    scriptTagline: 'Real Magic',
    exploreCta: 'Explore',
    tryLines: ['TRY', 'SOMETHING', 'ELSE'],
  },
  ES: {
    navProducts: 'Productos',
    navStory: 'Nuestra Historia',
    navSustainability: 'Sostenibilidad',
    variants: {
      classic: {
        eyebrow: 'El Original',
        line1: 'COCA',
        line2: 'COLA',
        sub1: 'El Mismo Sabor.',
        sub2: 'Un Futuro Brillante.',
      },
      diet: {
        eyebrow: 'Ligero Y Vivo',
        line1: 'DIET',
        line2: 'COKE',
        sub1: 'Misma Frescura.',
        sub2: 'Sin Azúcar.',
      },
      zero: {
        eyebrow: 'Sin Azúcar',
        line1: 'COKE',
        line2: 'ZERO',
        sub1: 'Cero Azúcar. Cero Calorías.',
        sub2: 'Todo El Sabor Original.',
      },
    },
    scriptTagline: 'Real Magic',
    exploreCta: 'Explorar',
    tryLines: ['PRUEBA', 'ALGO', 'MAS'],
  },
  FR: {
    navProducts: 'Produits',
    navStory: 'Notre Histoire',
    navSustainability: 'Durabilité',
    variants: {
      classic: {
        eyebrow: "L'Original",
        line1: 'COCA',
        line2: 'COLA',
        sub1: 'Même Goût Unique.',
        sub2: 'Un Avenir Radieux.',
      },
      diet: {
        eyebrow: 'Léger Et Vif',
        line1: 'DIET',
        line2: 'COKE',
        sub1: 'Même Fraîcheur.',
        sub2: 'Moins De Sucre.',
      },
      zero: {
        eyebrow: 'Sans Sucres',
        line1: 'COKE',
        line2: 'ZERO',
        sub1: 'Zéro Sucre. Zéro Calorie.',
        sub2: 'Le Goût Authentique.',
      },
    },
    scriptTagline: 'Real Magic',
    exploreCta: 'Explorer',
    tryLines: ['ESSAYEZ', 'AUTRE', 'CHOSE'],
  },
};

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export interface HeroEditorialOverlayProps {
  engine: ExperienceEngine | null;
  dominantReality: RealityId;
  activeBeat: 0 | 1 | 2;
  onSelectBeat: (beat: 0 | 1 | 2) => void;
  onTryMe: () => void;
}

interface MirrorChromeProps {
  copy: LocaleCopy;
  realityVariant: RealityId;
  activeBeat: 0 | 1 | 2;
  activeNav: NavSection | null;
  exploreHovered: boolean;
  locale: LocaleCode;
}

function HeroMirrorLayer({
  copy,
  realityVariant,
  activeBeat,
  activeNav,
  exploreHovered,
  locale,
}: MirrorChromeProps) {
  const v = copy.variants[realityVariant];
  const isZero = realityVariant === 'zero';
  const formattedSlide = `0${activeBeat + 1} / 03`;

  return (
    <div
      className="hero-overlay-root"
      aria-hidden="true"
      inert
      style={{ visibility: 'hidden', pointerEvents: 'none' }}
    >
      <header className="hero-header">
        <div className="hero-header-left">
          <div className="hero-logo-link">
            <div className="hero-brand-svg" data-canvas-svg="coca-logo" data-canvas-color="logo" style={{ aspectRatio: '615.08 / 192.94' }} />
          </div>
          <div className="hero-nav">
            <ul className="hero-nav-list">
              <li>
                <span className="hero-nav-btn" data-canvas-box="nav-underline" data-canvas-active={activeNav === 'products' ? 'true' : undefined}>
                  <span data-canvas-text="muted" data-canvas-active={activeNav === 'products' ? 'true' : undefined}>
                    {copy.navProducts}
                  </span>
                </span>
              </li>
              <li>
                <span className="hero-nav-btn" data-canvas-box="nav-underline" data-canvas-active={activeNav === 'story' ? 'true' : undefined}>
                  <span data-canvas-text="muted" data-canvas-active={activeNav === 'story' ? 'true' : undefined}>
                    {copy.navStory}
                  </span>
                </span>
              </li>
              <li>
                <span className="hero-nav-btn" data-canvas-box="nav-underline" data-canvas-active={activeNav === 'sustainability' ? 'true' : undefined}>
                  <span data-canvas-text="muted" data-canvas-active={activeNav === 'sustainability' ? 'true' : undefined}>
                    {copy.navSustainability}
                  </span>
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="hero-header-right">
          <div className="hero-lang-trigger">
            <span data-canvas-text="primary">{locale}</span>
            <div data-canvas-svg="chevron" data-canvas-color="primary" style={{ width: '10px', height: '6px' }} />
          </div>
          <div className="hero-menu-trigger">
            <span className="hero-menu-bar" data-canvas-box="hamburger" />
            <span className="hero-menu-bar" data-canvas-box="hamburger" />
            <span className="hero-menu-bar" data-canvas-box="hamburger" />
          </div>
        </div>
      </header>

      <div className="hero-main-stage">
        <div className="hero-copy-column">
          <div className="hero-eyebrow">
            <span data-canvas-text="muted">{v.eyebrow}</span>
          </div>
          <div className="hero-headline">
            <span className="hero-headline-line" data-canvas-text={isZero ? 'accent' : 'primary'}>
              {v.line1}
            </span>
            <span className="hero-headline-line" data-canvas-text={isZero ? 'accent' : 'primary'}>
              {v.line2}
            </span>
          </div>
          <div className="hero-script-wrap" data-canvas-rotate="-3.5" data-canvas-brush="real-magic">
            <span className="hero-script-tagline">{copy.scriptTagline}</span>
          </div>
          <div className="hero-subcopy">
            <span className="hero-subcopy-line" data-canvas-text="muted">
              {v.sub1}
            </span>
            <span className="hero-subcopy-line" data-canvas-text="muted">
              {v.sub2}
            </span>
          </div>
          <div
            className="hero-explore-btn"
            data-canvas-box="explore"
            data-canvas-hover={exploreHovered ? 'true' : undefined}
          >
            <span data-canvas-text="primary">{copy.exploreCta}</span>
            <span className="btn-arrow" data-canvas-text="primary" data-canvas-align="center">
              →
            </span>
          </div>
        </div>

        <div
          className="hero-tryme-cta"
          data-canvas-rotate="-6.5"
          data-canvas-brush="try-something-else"
          data-brush-lines={copy.tryLines.join('|')}
        >
          {copy.tryLines.map((line) => (
            <span key={line} className="hero-tryme-label">
              {line}
            </span>
          ))}
        </div>
      </div>

      <footer className="hero-footer-bar">
        <div className="hero-progress-group">
          <span className="hero-counter" data-canvas-text="muted">
            {formattedSlide}
          </span>
          <div className="hero-dashes">
            {([0, 1, 2] as const).map((idx) => (
              <div key={idx} className="hero-dash-btn">
                <span
                  className="hero-dash-line"
                  data-canvas-box="dash"
                  data-canvas-active={activeBeat === idx ? 'true' : undefined}
                />
              </div>
            ))}
          </div>
        </div>
        <div className="hero-dots-group">
          <div className="hero-dots">
            {([0, 1, 2] as const).map((idx) => (
              <div key={idx} className="hero-dot-btn">
                <span
                  className="hero-dot-circle"
                  data-canvas-box="dot"
                  data-canvas-active={activeBeat === idx ? 'true' : undefined}
                />
              </div>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

export function HeroEditorialOverlay({
  engine,
  dominantReality,
  activeBeat,
  onSelectBeat,
  onTryMe,
}: HeroEditorialOverlayProps) {
  const [locale, setLocale] = useState<LocaleCode>('EN');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('products');
  const [hoveredNav, setHoveredNav] = useState<NavSection | null>(null);
  const [exploreHovered, setExploreHovered] = useState(false);
  const [compositorUiReady, setCompositorUiReady] = useState(false);
  const [layoutVersion, setLayoutVersion] = useState(0);

  const dashFillRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const langPopoverRef = useRef<HTMLDivElement>(null);
  const liveRootRef = useRef<HTMLDivElement>(null);
  const mirrorRefs = useRef<Record<RealityId, HTMLDivElement | null>>({
    classic: null,
    diet: null,
    zero: null,
  });
  const scribbleAnchorRef = useRef<HTMLDivElement>(null);

  const canvasRefs = useRef<Partial<Record<RealityId, HTMLCanvasElement>>>({});
  const texRefs = useRef<Partial<Record<RealityId, THREE.DataTexture>>>({});
  const lastTexSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const lastBrushKeyRef = useRef<string>('');
  const bakedSlotsRef = useRef<{
    magic: BakedBrushSlotSet | null;
    tryCta: BakedBrushSlotSet | null;
    scribble: BakedBrushSlotSet | null;
  }>({
    magic: null,
    tryCta: null,
    scribble: null,
  });

  const disposeBrushSlots = useCallback(() => {
    const slots = bakedSlotsRef.current;
    for (const set of [slots.magic, slots.tryCta, slots.scribble]) {
      if (!set) continue;
      for (const v of set.variations) {
        for (const id of REALITY_CYCLE) {
          v.texByReality[id].dispose();
        }
      }
    }
    bakedSlotsRef.current = { magic: null, tryCta: null, scribble: null };
    lastBrushKeyRef.current = '';
  }, []);

  const langPopoverId = useId();
  const drawerId = useId();

  const copy = LOCALE_COPY[locale];
  const dominantVariantCopy = copy.variants[dominantReality];
  const isZeroDominant = dominantReality === 'zero';
  const highlightedNav = drawerOpen ? activeSection : hoveredNav;

  const openDrawerSection = (section: NavSection) => {
    setActiveSection(section);
    setDrawerOpen(true);
  };

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeDrawer, drawerOpen]);

  const selectLocale = (nextLocale: LocaleCode) => {
    setLocale(nextLocale);
    const pop = langPopoverRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    if (pop?.hidePopover) {
      pop.hidePopover();
    }
  };

  const paintDualCanvases = useCallback(() => {
    const elA = mirrorRefs.current.classic;
    const elB = mirrorRefs.current.diet;
    const elC = mirrorRefs.current.zero;
    const scrAnchor = scribbleAnchorRef.current;
    if (!elA || !elB || !elC || !engine) return;

    const w = liveRootRef.current?.clientWidth || window.innerWidth;
    const h = liveRootRef.current?.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.floor(w * dpr));
    const pixelH = Math.max(1, Math.floor(h * dpr));

    const dimensionsChanged =
      lastTexSizeRef.current.w !== pixelW || lastTexSizeRef.current.h !== pixelH;

    const uiMap: Partial<Record<RealityId, THREE.Texture>> = {};
    for (const id of REALITY_CYCLE) {
      const mirrorEl = mirrorRefs.current[id]!;
      let canvas = canvasRefs.current[id];
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvasRefs.current[id] = canvas;
      }
      paintHeroOverlayToCanvas(mirrorEl, canvas, HERO_PAINT_THEMES[id], w, h, dpr);

      // Upload via explicit RGBA ImageData -> DataTexture to prevent GPU BGRA->RGBA channel swap on Chromium/Wayland
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const imgData = ctx?.getImageData(0, 0, pixelW, pixelH);
      let tex = texRefs.current[id];
      if (imgData) {
        if (!tex || dimensionsChanged) {
          tex?.dispose();
          tex = new THREE.DataTexture(
            new Uint8ClampedArray(imgData.data),
            pixelW,
            pixelH,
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
          texRefs.current[id] = tex;
        } else {
          (tex.image.data as Uint8ClampedArray).set(imgData.data);
          tex.needsUpdate = true;
        }
      }
      if (tex) {
        uiMap[id] = tex;
      }
    }

    lastTexSizeRef.current = { w: pixelW, h: pixelH };

    engine.setHeroUiTextures(uiMap);
    engine.setHeroUiEnabled(true);

    const brushKey = `${pixelW}x${pixelH}:${locale}`;
    if (lastBrushKeyRef.current !== brushKey) {
      disposeBrushSlots();
      const magicEl = elA.querySelector<HTMLElement>('[data-canvas-brush="real-magic"]');
      const tryEl = elA.querySelector<HTMLElement>('[data-canvas-brush="try-something-else"]');
      bakedSlotsRef.current = {
        magic: magicEl ? buildRealMagicVariations(magicEl, w, h, dpr) : null,
        tryCta: tryEl ? buildTryCtaVariations(tryEl, copy.tryLines, w, h, dpr) : null,
        scribble: scrAnchor ? buildScribbleCopyVariations(scrAnchor, w, h, dpr) : null,
      };
      lastBrushKeyRef.current = brushKey;
    }

    setCompositorUiReady(true);
  }, [copy.tryLines, disposeBrushSlots, engine, locale]);

  // Repaint pixel-locked GPU UI layers whenever fonts load, window resizes, or state updates
  useLayoutEffect(() => {
    paintDualCanvases();
  }, [paintDualCanvases, activeBeat, locale, highlightedNav, exploreHovered, layoutVersion]);

  useEffect(() => {
    let active = true;
    const bumpLayout = () => {
      if (active) setLayoutVersion((v) => v + 1);
    };
    if (document.fonts?.ready) {
      document.fonts.ready.then(bumpLayout);
    }
    document.fonts?.addEventListener?.('loadingdone', bumpLayout);
    const rafSettle = requestAnimationFrame(bumpLayout);
    window.addEventListener('resize', bumpLayout);

    const observer =
      typeof ResizeObserver !== 'undefined' && liveRootRef.current
        ? new ResizeObserver(bumpLayout)
        : null;
    if (observer && liveRootRef.current) {
      observer.observe(liveRootRef.current);
    }

    return () => {
      active = false;
      cancelAnimationFrame(rafSettle);
      document.fonts?.removeEventListener?.('loadingdone', bumpLayout);
      window.removeEventListener('resize', bumpLayout);
      observer?.disconnect();
    };
  }, []);

  // Animate all 3 hand-brushed slots independently across ~3.5-4.2s draw/hold/wipe cycles + 7.5fps boil jitter
  useEffect(() => {
    if (!engine) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    engine.setHeroBoilRate(reducedMotion ? 0.0 : 7.5);

    interface SlotSchedule {
      slot: 0 | 1 | 2;
      key: 'magic' | 'tryCta' | 'scribble';
      alwaysVisible?: boolean;
      cycleSec: number;
      drawInSec: number;
      holdEndSec: number;
      wipeEndSec: number;
      offsetSec: number;
    }

    // Slot 0 ("Real Magic") stays continuously visible with live boil jitter;
    // Slots 1 & 2 cycle through copy & brush variations on 3.5-3.9s draw/hold/wipe cadences.
    const schedules: ReadonlyArray<SlotSchedule> = [
      { slot: 0, key: 'magic', alwaysVisible: true, cycleSec: 4.0, drawInSec: 0, holdEndSec: 4.0, wipeEndSec: 4.0, offsetSec: 0 },
      { slot: 1, key: 'tryCta', cycleSec: 3.85, drawInSec: 0.42, holdEndSec: 3.20, wipeEndSec: 3.64, offsetSec: 0.55 },
      { slot: 2, key: 'scribble', cycleSec: 3.55, drawInSec: 0.48, holdEndSec: 2.95, wipeEndSec: 3.36, offsetSec: 0.52 },
    ];

    let rafId: number | null = null;
    const startMs = performance.now();

    const tick = (nowMs: number) => {
      const elapsedSec = (nowMs - startMs) * 0.001;
      const allSlots = bakedSlotsRef.current;

      for (const cfg of schedules) {
        const baked = allSlots[cfg.key];
        if (!baked || baked.variations.length === 0) continue;

        if (reducedMotion || cfg.alwaysVisible) {
          const item = baked.variations[0];
          engine.setHeroBrushSlotState(cfg.slot, item.texByReality, baked.rectUv, item.rows, 1.0, 0.0);
          continue;
        }

        const t = elapsedSec + cfg.offsetSec;
        const varIdx = Math.floor(t / cfg.cycleSec) % baked.variations.length;
        const localT = t % cfg.cycleSec;

        let head = 1.0;
        let tail = 0.0;
        if (localT < cfg.drawInSec) {
          head = easeOutCubic(localT / cfg.drawInSec);
          tail = 0.0;
        } else if (localT < cfg.holdEndSec) {
          head = 1.0;
          tail = 0.0;
        } else if (localT < cfg.wipeEndSec) {
          head = 1.0;
          tail = easeInOutCubic((localT - cfg.holdEndSec) / (cfg.wipeEndSec - cfg.holdEndSec));
        } else {
          head = 0.0;
          tail = 0.0;
        }

        const item = baked.variations[varIdx];
        engine.setHeroBrushSlotState(cfg.slot, item.texByReality, baked.rectUv, item.rows, head, tail);
      }

      // Drive the active bottom-left progress bar smoothly (only active section lights up)
      const progress = engine.getCycleProgress();
      for (let i = 0; i < 3; i++) {
        const fillEl = dashFillRefs.current[i];
        if (!fillEl) continue;
        const val = i === activeBeat ? progress : 0;
        if (val === 0) {
          fillEl.style.transitionDuration = '0ms, 480ms';
          fillEl.style.width = '0%';
        } else {
          fillEl.style.transitionDuration = '160ms, 480ms';
          fillEl.style.width = `${val * 100}%`;
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [activeBeat, engine]);

  // Dispose GPU textures cleanly on unmount
  useEffect(() => {
    const texMapRef = texRefs;
    return () => {
      engine?.setHeroUiEnabled(false);
      engine?.setHeroUiTextures({});
      engine?.setHeroBrushSlotState(0, {}, [0, 0, 0, 0], 1, 0, 0);
      engine?.setHeroBrushSlotState(1, {}, [0, 0, 0, 0], 3, 0, 0);
      engine?.setHeroBrushSlotState(2, {}, [0, 0, 0, 0], 4, 0, 0);
      for (const id of REALITY_CYCLE) {
        texMapRef.current[id]?.dispose();
        delete texMapRef.current[id];
      }
      disposeBrushSlots();
    };
  }, [disposeBrushSlots, engine]);

  const formattedSlide = `0${activeBeat + 1} / 03`;

  return (
    <>
      {/* Live Semantic Interactive HTML UI (visually masked pixel-accurately by Compositor when GPU ready) */}
      <div
        ref={liveRootRef}
        className="hero-overlay-root"
        data-reality={dominantReality}
        data-compositor-ui={compositorUiReady ? 'true' : undefined}
      >
        <div className="hero-compositor-shell" style={{ display: 'contents' }}>
          <header className="hero-header">
            <div className="hero-header-left">
              <a
                href="#hero-main"
                className="hero-logo-link"
                aria-label="Coca-Cola Home"
                onClick={(e) => {
                  e.preventDefault();
                  onSelectBeat(0);
                }}
              >
                <CocaColaLogo className="hero-brand-svg" />
              </a>

              <nav className="hero-nav" aria-label="Primary">
                <ul className="hero-nav-list">
                  {(['products', 'story', 'sustainability'] as const).map((section) => {
                    const label =
                      section === 'products'
                        ? copy.navProducts
                        : section === 'story'
                          ? copy.navStory
                          : copy.navSustainability;
                    return (
                      <li key={section}>
                        <button
                          type="button"
                          className="hero-nav-btn"
                          aria-current={drawerOpen && activeSection === section ? 'page' : undefined}
                          onMouseEnter={() => setHoveredNav(section)}
                          onMouseLeave={() => setHoveredNav((prev) => (prev === section ? null : prev))}
                          onClick={() => openDrawerSection(section)}
                        >
                          {label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </div>

            <div className="hero-header-right">
              <button
                type="button"
                className="hero-lang-trigger"
                popoverTarget={langPopoverId}
                popoverTargetAction="toggle"
                aria-label={`Language selector: ${locale}`}
              >
                <span>{locale}</span>
                <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true">
                  <path
                    d="M1 1L5 5L9 1"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              <button
                type="button"
                className="hero-menu-trigger"
                aria-label="Open menu"
                aria-expanded={drawerOpen}
                aria-controls={drawerId}
                onClick={() => openDrawerSection('products')}
              >
                <span className="hero-menu-bar" aria-hidden="true" />
                <span className="hero-menu-bar" aria-hidden="true" />
                <span className="hero-menu-bar" aria-hidden="true" />
              </button>
            </div>
          </header>

          <main id="hero-main" className="hero-main-stage">
            <div className="hero-copy-column">
              <div className="hero-eyebrow">{dominantVariantCopy.eyebrow}</div>

              <h1 className="hero-headline">
                <span
                  className={
                    isZeroDominant
                      ? 'hero-headline-line hero-headline-line--accent'
                      : 'hero-headline-line'
                  }
                >
                  {dominantVariantCopy.line1}
                </span>
                <span
                  className={
                    isZeroDominant
                      ? 'hero-headline-line hero-headline-line--accent'
                      : 'hero-headline-line'
                  }
                >
                  {dominantVariantCopy.line2}
                </span>
              </h1>

              <div className="hero-script-wrap">
                <span className="hero-script-tagline">{copy.scriptTagline}</span>
                <svg
                  className="hero-script-underline"
                  viewBox="0 0 210 18"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 10.5C46 4.2 126 3.5 205 6.8"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M28 14.5C74 10.4 128 9.8 178 11.2"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    opacity="0.75"
                  />
                </svg>
              </div>

              <p className="hero-subcopy">
                <span className="hero-subcopy-line">
                  {dominantVariantCopy.sub1}
                </span>
                <span className="hero-subcopy-line">
                  {dominantVariantCopy.sub2}
                </span>
              </p>

              <button
                type="button"
                className="hero-explore-btn"
                onMouseEnter={() => setExploreHovered(true)}
                onMouseLeave={() => setExploreHovered(false)}
                onClick={() => openDrawerSection('products')}
              >
                <span>{copy.exploreCta}</span>
                <span className="btn-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            </div>

            <button
              type="button"
              className="hero-tryme-cta"
              onClick={onTryMe}
              aria-label="Try Something Else — cycle through Coca-Cola Original, Diet Coke, and Coca-Cola Zero Sugar"
            >
              {copy.tryLines.map((line) => (
                <span key={line} className="hero-tryme-label">
                  {line}
                </span>
              ))}
            </button>

            <div ref={scribbleAnchorRef} className="hero-scribble-anchor" aria-hidden="true">
              GOOD
              <br />
              THINGS
              <br />
              TASTE
              <br />
              BETTER
            </div>
          </main>

          <footer className="hero-footer-bar">
            <div className="hero-progress-group">
              <span className="hero-counter">{formattedSlide}</span>
              <div className="hero-dashes" role="group" aria-label="Reality cycle">
                {([0, 1, 2] as const).map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="hero-dash-btn"
                    aria-label={
                      idx === 0
                        ? 'Cycle via fluid portal to Coca-Cola Original'
                        : idx === 1
                          ? 'Cycle via fluid portal to Diet Coke'
                          : 'Cycle via fluid portal to Coca-Cola Zero Sugar'
                    }
                    aria-current={activeBeat === idx ? 'true' : undefined}
                    onClick={() => onSelectBeat(idx)}
                  >
                    <span className="hero-dash-line" aria-hidden="true">
                      <span
                        ref={(el) => {
                          dashFillRefs.current[idx] = el;
                        }}
                        className="hero-dash-fill"
                        style={{ width: '0%' }}
                      />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="hero-dots-group">
              <div className="hero-dots" role="group" aria-label="Pagination dots">
                {([0, 1, 2] as const).map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="hero-dot-btn"
                    aria-label={`Cycle to reality 0${idx + 1}`}
                    aria-current={activeBeat === idx ? 'true' : undefined}
                    onClick={() => onSelectBeat(idx)}
                  >
                    <span className="hero-dot-circle" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </footer>
        </div>

        {/* Top-Layer Native Popover (Rendered cleanly as HTML DOM above WebGL) */}
        <div
          id={langPopoverId}
          ref={langPopoverRef}
          popover="auto"
          className="hero-lang-popover"
          role="group"
          aria-label="Choose language"
        >
          {(['EN', 'ES', 'FR'] as const).map((code) => (
            <button
              key={code}
              type="button"
              className="hero-lang-option"
              aria-pressed={locale === code}
              onClick={() => selectLocale(code)}
            >
              {code}
            </button>
          ))}
        </div>

        {/* Slide-Over Navigation Drawer (always mounted for simple, zero-jump CSS open/close) */}
        <div
          id={drawerId}
          className="hero-drawer"
          data-reality={dominantReality}
          data-open={drawerOpen ? 'true' : 'false'}
          role="dialog"
          aria-modal="true"
          aria-hidden={!drawerOpen}
          inert={!drawerOpen}
          aria-label="Coca-Cola navigation drawer"
        >
          <div className="hero-drawer-backdrop" onClick={closeDrawer} aria-hidden="true" />
          <div className="hero-drawer-layout">
            <aside className="hero-drawer-sheet">
              <div>
                <div className="hero-drawer-top">
                  <CocaColaLogo className="hero-drawer-logo" />
                  <button
                    type="button"
                    className="hero-drawer-close"
                    onClick={closeDrawer}
                    aria-label="Close menu"
                  >
                    Close
                  </button>
                </div>

                <div className="hero-drawer-tabs" role="tablist" aria-label="Menu sections">
                  {(['products', 'story', 'sustainability'] as const).map((section) => {
                    const label =
                      section === 'products'
                        ? copy.navProducts
                        : section === 'story'
                          ? copy.navStory
                          : copy.navSustainability;
                    const selected = activeSection === section;
                    return (
                      <button
                        key={section}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        className={`hero-drawer-tab ${selected ? 'is-active' : ''}`}
                        onClick={() => setActiveSection(section)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="hero-drawer-body">
                  {activeSection === 'products' && (
                    <>
                      <h2 className="hero-drawer-section-title">Realities</h2>
                      <div className="hero-drawer-cards">
                        {([
                          {
                            beat: 0 as const,
                            id: 'classic' as const,
                            index: '01',
                            title: 'Coca-Cola Original',
                            swatch: '#d60012',
                          },
                          {
                            beat: 1 as const,
                            id: 'diet' as const,
                            index: '02',
                            title: 'Diet Coke',
                            swatch: '#d8dde6',
                          },
                          {
                            beat: 2 as const,
                            id: 'zero' as const,
                            index: '03',
                            title: 'Coca-Cola Zero Sugar',
                            swatch: '#f40009',
                          },
                        ]).map((item) => {
                          const isActive = dominantReality === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              className={`hero-drawer-card ${isActive ? 'is-active' : ''}`}
                              aria-current={isActive ? 'true' : undefined}
                              onClick={() => {
                                onSelectBeat(item.beat);
                                closeDrawer();
                              }}
                            >
                              <div className="hero-drawer-card-head">
                                <span
                                  className="hero-drawer-swatch"
                                  style={{ backgroundColor: item.swatch }}
                                  aria-hidden="true"
                                />
                                <span className="hero-drawer-card-index">{item.index}</span>
                                <span className="hero-drawer-card-title">{item.title}</span>
                                {isActive && (
                                  <span className="hero-drawer-active-badge">Active</span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {activeSection === 'story' && (
                    <>
                      <h2 className="hero-drawer-section-title">Real Magic Since 1886</h2>
                      <p className="hero-drawer-copy">
                        One iconic silhouette bridges generations—rendered in continuous real-time PBR
                        chrome, crimson silk waves, and reactive fluid chemistry with zero scene resets.
                      </p>
                    </>
                  )}

                  {activeSection === 'sustainability' && (
                    <>
                      <h2 className="hero-drawer-section-title">A Brighter Tomorrow</h2>
                      <p className="hero-drawer-copy">
                        Designed around circular infinitely recyclable aluminum packaging, lightweight
                        can architecture, and low-footprint real-time web craft.
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="hero-drawer-footer">Coca-Cola Continuous 3D Experience</div>
            </aside>
          </div>
        </div>
      </div>

      {/* Hidden measurement mirrors placed after live DOM so interactive selectors always resolve cleanly */}
      {REALITY_CYCLE.map((id) => (
        <div
          key={id}
          ref={(el) => {
            mirrorRefs.current[id] = el;
          }}
        >
          <HeroMirrorLayer
            copy={copy}
            realityVariant={id}
            activeBeat={activeBeat}
            activeNav={highlightedNav}
            exploreHovered={exploreHovered}
            locale={locale}
          />
        </div>
      ))}
    </>
  );
}
