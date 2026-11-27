import { useId } from 'react';
import { COCA_COLA_LOGO_PATH, COCA_COLA_LOGO_VIEWBOX } from '../components/cocaColaLogoData';
import './LoadingIntroOverlay.css';

interface LoadingIntroOverlayProps {
  phase: 'loading' | 'revealing';
}

// Continuous left-to-right cursive stroke sweeping across the entire Spencerian wordmark
const CURSIVE_WRITE_MASK_PATH =
  'M 136 14 C 65 26, 16 96, 26 164 C 44 192, 148 168, 232 182 C 266 186, 108 114, 156 90 C 198 70, 245 86, 304 60 C 344 46, 418 8, 396 44 C 364 88, 304 148, 342 176 C 378 192, 434 126, 486 94 C 546 56, 578 18, 604 14 C 556 58, 484 136, 514 174 C 544 192, 576 142, 592 106';

/**
 * Pure-black loading screen featuring the solid white Coca-Cola header wordmark
 * with a continuous red write-on fill sweeping across the letters and reverting
 * back to white in a fast loop until the zigzag fluid brush reveals the hero.
 */
export function LoadingIntroOverlay({ phase }: LoadingIntroOverlayProps) {
  const maskId = useId();

  return (
    <div
      className={`loading-intro-overlay loading-intro-overlay--${phase}`}
      role="status"
      aria-label="Loading Coca-Cola experience"
      aria-live="polite"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${COCA_COLA_LOGO_VIEWBOX.width} ${COCA_COLA_LOGO_VIEWBOX.height}`}
        className="loading-intro-logo"
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse">
            <rect
              x="0"
              y="0"
              width={COCA_COLA_LOGO_VIEWBOX.width}
              height={COCA_COLA_LOGO_VIEWBOX.height}
              fill="#000000"
            />
            <path
              d={CURSIVE_WRITE_MASK_PATH}
              pathLength={1000}
              className="loading-intro-write-mask"
            />
          </mask>
        </defs>

        {/* Completely solid white wordmark */}
        <path fill="#ffffff" d={COCA_COLA_LOGO_PATH} />

        {/* Solid red write-on fill masked strictly inside the Coca-Cola letterforms */}
        <path fill="#f40009" d={COCA_COLA_LOGO_PATH} mask={`url(#${maskId})`} />
      </svg>
    </div>
  );
}
