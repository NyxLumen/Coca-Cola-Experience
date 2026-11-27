import { COCA_COLA_LOGO_PATH, COCA_COLA_LOGO_VIEWBOX } from './cocaColaLogoData';

interface CocaColaLogoProps {
  className?: string;
}

/**
 * Official Spencerian Coca-Cola vector wordmark rendered via currentColor so it
 * adapts cleanly between Classic Crimson (#ffffff) and Diet Silver (#d60012).
 */
export function CocaColaLogo({ className }: CocaColaLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${COCA_COLA_LOGO_VIEWBOX.width} ${COCA_COLA_LOGO_VIEWBOX.height}`}
      role="img"
      aria-label="Coca-Cola"
      className={className}
    >
      <title>Coca-Cola</title>
      <path fill="currentColor" d={COCA_COLA_LOGO_PATH} />
    </svg>
  );
}
