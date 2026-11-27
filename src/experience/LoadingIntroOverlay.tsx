import { CocaColaLogo } from '../components/CocaColaLogo';
import './LoadingIntroOverlay.css';

interface LoadingIntroOverlayProps {
  phase: 'loading' | 'revealing';
}

/**
 * Pure-black loading screen featuring the solid white Coca-Cola header wordmark
 * with a GPU-composited red write-on fill sweeping across the letters and reverting
 * back to white in a fast loop until the zigzag fluid brush reveals the hero.
 */
export function LoadingIntroOverlay({ phase }: LoadingIntroOverlayProps) {
  return (
    <div
      className={`loading-intro-overlay loading-intro-overlay--${phase}`}
      role="status"
      aria-label="Loading Coca-Cola experience"
      aria-live="polite"
    >
      <div className="loading-intro-stage" aria-hidden="true">
        <CocaColaLogo className="loading-intro-logo loading-intro-logo--white" />
        <div className="loading-intro-wipe">
          <div className="loading-intro-wipe-inner">
            <CocaColaLogo className="loading-intro-logo loading-intro-logo--red" />
          </div>
        </div>
      </div>
    </div>
  );
}
