import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CocaColaLogo } from '../components/CocaColaLogo';
import type { ExperienceEngine } from './ExperienceEngine';
import {
  CLASSIC_PAINT_THEME,
  DIET_PAINT_THEME,
  buildRealMagicVariations,
  buildScribbleCopyVariations,
  buildTryCtaVariations,
  paintHeroOverlayToCanvas,
  type BakedBrushSlotSet,
} from './heroCanvasPainter';
import './HeroEditorialOverlay.css';

type NavSection = 'products' | 'story' | 'sustainability';
type LocaleCode = 'EN' | 'ES' | 'FR';

interface LocaleCopy {
  navProducts: string;
  navStory: string;
  navSustainability: string;
  classicEyebrow: string;
  classicLine1: string;
  classicLine2: string;
  classicSub1: string;
  classicSub2: string;
  dietEyebrow: string;
  dietLine1: string;
  dietLine2: string;
  dietSub1: string;
  dietSub2: string;
  scriptTagline: string;
  exploreCta: string;
  tryLines: ReadonlyArray<string>;
}

const LOCALE_COPY: Record<LocaleCode, LocaleCopy> = {
  EN: {
    navProducts: 'Products',
    navStory: 'Our Story',
    navSustainability: 'Sustainability',
    classicEyebrow: 'The Original',
    classicLine1: 'COCA-',
    classicLine2: 'COLA',
    classicSub1: 'Same Great Taste.',
    classicSub2: 'A Brighter Tomorrow.',
    dietEyebrow: 'Crisp & Light',
    dietLine1: 'DIET',
    dietLine2: 'COKE',
    dietSub1: 'Same Refreshment.',
    dietSub2: 'Less Sugar.',
    scriptTagline: 'Real Magic',
    exploreCta: 'Explore',
    tryLines: ['TRY', 'SOMETHING', 'ELSE'],
  },
  ES: {
    navProducts: 'Productos',
    navStory: 'Nuestra Historia',
    navSustainability: 'Sostenibilidad',
    classicEyebrow: 'El Original',
    classicLine1: 'COCA-',
    classicLine2: 'COLA',
    classicSub1: 'El Mismo Sabor.',
    classicSub2: 'Un Futuro Brillante.',
    dietEyebrow: 'Ligero Y Vivo',
    dietLine1: 'DIET',
    dietLine2: 'COKE',
    dietSub1: 'Misma Frescura.',
    dietSub2: 'Sin Azúcar.',
    scriptTagline: 'Real Magic',
    exploreCta: 'Explorar',
    tryLines: ['PRUEBA', 'ALGO', 'MAS'],
  },
  FR: {
    navProducts: 'Produits',
    navStory: 'Notre Histoire',
    navSustainability: 'Durabilité',
    classicEyebrow: "L'Original",
    classicLine1: 'COCA-',
    classicLine2: 'COLA',
    classicSub1: 'Même Goût Unique.',
    classicSub2: 'Un Avenir Radieux.',
    dietEyebrow: 'Léger Et Vif',
    classicSubAlt: '',
    dietLine1: 'DIET',
    dietLine2: 'COKE',
    dietSub1: 'Même Fraîcheur.',
    dietSub2: 'Moins De Sucre.',
    scriptTagline: 'Real Magic',
    exploreCta: 'Explorer',
    tryLines: ['ESSAYEZ', 'AUTRE', 'CHOSE'],
  } as LocaleCopy,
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
  dominantReality: 'classic' | 'diet';
  activeBeat: 0 | 1 | 2;
  onSelectBeat: (beat: 0 | 1 | 2) => void;
  onTryMe: () => void;
}

interface MirrorChromeProps {
  copy: LocaleCopy;
  realityVariant: 'classic' | 'diet';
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
  const isDiet = realityVariant === 'diet';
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
            <span data-canvas-text="muted">{isDiet ? copy.dietEyebrow : copy.classicEyebrow}</span>
          </div>
          <div className="hero-headline">
            <span className="hero-headline-line" data-canvas-text="primary">
              {isDiet ? copy.dietLine1 : copy.classicLine1}
            </span>
            <span className="hero-headline-line" data-canvas-text="primary">
              {isDiet ? copy.dietLine2 : copy.classicLine2}
            </span>
          </div>
          <div className="hero-script-wrap" data-canvas-rotate="-3.5" data-canvas-brush="real-magic">
            <span className="hero-script-tagline">{copy.scriptTagline}</span>
          </div>
          <div className="hero-subcopy">
            <span className="hero-subcopy-line" data-canvas-text="muted">
              {isDiet ? copy.dietSub1 : copy.classicSub1}
            </span>
            <span className="hero-subcopy-line" data-canvas-text="muted">
              {isDiet ? copy.dietSub2 : copy.classicSub2}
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
          <span className="hero-counter" data-canvas-text="muted">
            {formattedSlide}
          </span>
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

  const drawerRef = useRef<HTMLDialogElement>(null);
  const langPopoverRef = useRef<HTMLDivElement>(null);
  const liveRootRef = useRef<HTMLDivElement>(null);
  const mirrorClassicRef = useRef<HTMLDivElement>(null);
  const mirrorDietRef = useRef<HTMLDivElement>(null);
  const scribbleAnchorRef = useRef<HTMLDivElement>(null);

  const canvasARef = useRef<HTMLCanvasElement | null>(null);
  const canvasBRef = useRef<HTMLCanvasElement | null>(null);
  const texARef = useRef<THREE.CanvasTexture | null>(null);
  const texBRef = useRef<THREE.CanvasTexture | null>(null);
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
        v.texA.dispose();
        v.texB.dispose();
      }
    }
    bakedSlotsRef.current = { magic: null, tryCta: null, scribble: null };
    lastBrushKeyRef.current = '';
  }, []);

  const langPopoverId = useId();
  const drawerId = useId();

  const copy = LOCALE_COPY[locale];
  const isDiet = dominantReality === 'diet';
  const highlightedNav = drawerOpen ? activeSection : hoveredNav;

  const openDrawerSection = (section: NavSection) => {
    setActiveSection(section);
    setDrawerOpen(true);
    const dialog = drawerRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    const dialog = drawerRef.current;
    if (dialog?.open) {
      dialog.close();
    }
  };

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;

    const handleClose = () => setDrawerOpen(false);
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, []);

  const selectLocale = (nextLocale: LocaleCode) => {
    setLocale(nextLocale);
    const pop = langPopoverRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    if (pop?.hidePopover) {
      pop.hidePopover();
    }
  };

  const paintDualCanvases = useCallback(() => {
    const elA = mirrorClassicRef.current;
    const elB = mirrorDietRef.current;
    const scrAnchor = scribbleAnchorRef.current;
    if (!elA || !elB || !engine) return;

    const w = liveRootRef.current?.clientWidth || window.innerWidth;
    const h = liveRootRef.current?.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.floor(w * dpr));
    const pixelH = Math.max(1, Math.floor(h * dpr));

    if (!canvasARef.current) canvasARef.current = document.createElement('canvas');
    if (!canvasBRef.current) canvasBRef.current = document.createElement('canvas');

    paintHeroOverlayToCanvas(elA, canvasARef.current, CLASSIC_PAINT_THEME, w, h, dpr);
    paintHeroOverlayToCanvas(elB, canvasBRef.current, DIET_PAINT_THEME, w, h, dpr);

    // Recreate GPU textures whenever pixel dimensions change so WebGL never keeps stale sub-image bounds
    const dimensionsChanged =
      lastTexSizeRef.current.w !== pixelW || lastTexSizeRef.current.h !== pixelH;

    if (!texARef.current || dimensionsChanged) {
      texARef.current?.dispose();
      texARef.current = new THREE.CanvasTexture(canvasARef.current);
      texARef.current.colorSpace = THREE.NoColorSpace;
      texARef.current.premultiplyAlpha = true;
      texARef.current.minFilter = THREE.LinearFilter;
      texARef.current.magFilter = THREE.LinearFilter;
      texARef.current.generateMipmaps = false;
    } else {
      texARef.current.needsUpdate = true;
    }

    if (!texBRef.current || dimensionsChanged) {
      texBRef.current?.dispose();
      texBRef.current = new THREE.CanvasTexture(canvasBRef.current);
      texBRef.current.colorSpace = THREE.NoColorSpace;
      texBRef.current.premultiplyAlpha = true;
      texBRef.current.minFilter = THREE.LinearFilter;
      texBRef.current.magFilter = THREE.LinearFilter;
      texBRef.current.generateMipmaps = false;
    } else {
      texBRef.current.needsUpdate = true;
    }

    lastTexSizeRef.current = { w: pixelW, h: pixelH };

    engine.setHeroUiTextures(texARef.current, texBRef.current);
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
          engine.setHeroBrushSlotState(cfg.slot, item.texA, item.texB, baked.rectUv, item.rows, 1.0, 0.0);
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
        engine.setHeroBrushSlotState(cfg.slot, item.texA, item.texB, baked.rectUv, item.rows, head, tail);
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [engine]);

  // Dispose GPU textures cleanly on unmount
  useEffect(() => {
    return () => {
      engine?.setHeroUiEnabled(false);
      engine?.setHeroUiTextures(null, null);
      engine?.setHeroBrushSlotState(0, null, null, [0, 0, 0, 0], 1, 0, 0);
      engine?.setHeroBrushSlotState(1, null, null, [0, 0, 0, 0], 3, 0, 0);
      engine?.setHeroBrushSlotState(2, null, null, [0, 0, 0, 0], 4, 0, 0);
      texARef.current?.dispose();
      texBRef.current?.dispose();
      texARef.current = null;
      texBRef.current = null;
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
              <div className="hero-eyebrow">{isDiet ? copy.dietEyebrow : copy.classicEyebrow}</div>

              <h1 className="hero-headline">
                <span className="hero-headline-line">
                  {isDiet ? copy.dietLine1 : copy.classicLine1}
                </span>
                <span className="hero-headline-line">
                  {isDiet ? copy.dietLine2 : copy.classicLine2}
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
                  {isDiet ? copy.dietSub1 : copy.classicSub1}
                </span>
                <span className="hero-subcopy-line">
                  {isDiet ? copy.dietSub2 : copy.classicSub2}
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
              aria-label="Try Something Else — switch between Coca-Cola Original and Diet Coke"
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
              <div className="hero-dashes" role="group" aria-label="Reality presets">
                {([0, 1, 2] as const).map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="hero-dash-btn"
                    aria-label={
                      idx === 0
                        ? 'Interactive Dual-Reality Fluid Mode'
                        : idx === 1
                          ? 'Diet Coke Edition'
                          : 'Coca-Cola Original Edition'
                    }
                    aria-current={activeBeat === idx ? 'true' : undefined}
                    onClick={() => onSelectBeat(idx)}
                  >
                    <span className="hero-dash-line" aria-hidden="true" />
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
                    aria-label={`View slide 0${idx + 1}`}
                    aria-current={activeBeat === idx ? 'true' : undefined}
                    onClick={() => onSelectBeat(idx)}
                  >
                    <span className="hero-dot-circle" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <span className="hero-counter">{formattedSlide}</span>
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

        {/* Top-Layer Modal Navigation & Story Drawer */}
        <dialog
          id={drawerId}
          ref={drawerRef}
          className="hero-drawer"
          aria-label="Coca-Cola navigation drawer"
          onClick={(e) => {
            if (
              e.target === drawerRef.current ||
              (e.target as HTMLElement).classList.contains('hero-drawer-layout')
            ) {
              closeDrawer();
            }
          }}
        >
          <div className="hero-drawer-layout">
            <aside className="hero-drawer-sheet">
              <div>
                <div className="hero-drawer-top">
                  <span className="hero-drawer-eyebrow">
                    {activeSection === 'products'
                      ? copy.navProducts
                      : activeSection === 'story'
                        ? copy.navStory
                        : copy.navSustainability}
                  </span>
                  <button
                    type="button"
                    className="hero-drawer-close"
                    onClick={closeDrawer}
                    autoFocus
                  >
                    Close
                  </button>
                </div>

                <div className="hero-drawer-body">
                  {activeSection === 'products' && (
                    <>
                      <h2 className="hero-drawer-section-title">Choose Your Reality</h2>
                      <p className="hero-drawer-copy">
                        Move or swipe across the canvas to peel between Coca-Cola Original and Diet
                        Coke inside one shared physical world, or jump directly below.
                      </p>
                      <div className="hero-drawer-cards">
                        <button
                          type="button"
                          className="hero-drawer-card"
                          onClick={() => {
                            onSelectBeat(0);
                            closeDrawer();
                          }}
                        >
                          <div className="hero-drawer-card-title">01 — Fluid Interactive Stage</div>
                          <div className="hero-drawer-card-meta">
                            Original Taste foreground with live Diet Coke portal swipe
                          </div>
                        </button>
                        <button
                          type="button"
                          className="hero-drawer-card"
                          onClick={() => {
                            onSelectBeat(1);
                            closeDrawer();
                          }}
                        >
                          <div className="hero-drawer-card-title">02 — Diet Coke</div>
                          <div className="hero-drawer-card-meta">
                            Same refreshment, less sugar in matte platinum studio
                          </div>
                        </button>
                        <button
                          type="button"
                          className="hero-drawer-card"
                          onClick={() => {
                            onSelectBeat(2);
                            closeDrawer();
                          }}
                        >
                          <div className="hero-drawer-card-title">03 — Coca-Cola Original</div>
                          <div className="hero-drawer-card-meta">
                            Signature deep crimson silk stage
                          </div>
                        </button>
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
        </dialog>
      </div>

      {/* Hidden measurement mirrors placed after live DOM so interactive selectors always resolve cleanly */}
      <div ref={mirrorClassicRef}>
        <HeroMirrorLayer
          copy={copy}
          realityVariant="classic"
          activeBeat={activeBeat}
          activeNav={highlightedNav}
          exploreHovered={exploreHovered}
          locale={locale}
        />
      </div>
      <div ref={mirrorDietRef}>
        <HeroMirrorLayer
          copy={copy}
          realityVariant="diet"
          activeBeat={activeBeat}
          activeNav={highlightedNav}
          exploreHovered={exploreHovered}
          locale={locale}
        />
      </div>
    </>
  );
}
