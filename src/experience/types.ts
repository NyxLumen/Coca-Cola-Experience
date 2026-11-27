import type { FluidConfig, FluidDebugMode, FluidTelemetry } from '../fluid/types';

export type RealityId = 'classic' | 'diet' | 'zero';
export const REALITY_CYCLE: ReadonlyArray<RealityId> = ['classic', 'diet', 'zero'] as const;

export type CompositorMode =
  | 'fluid-composite'
  | 'composite'
  | 'reality-a'
  | 'reality-b'
  | 'reality-c'
  | 'side-by-side'
  | 'organic-mask'
  | 'debug-reveal-mask'
  | 'debug-transition-boundary'
  | 'debug-chromatic-aberration'
  | 'debug-density-threshold'
  | 'fluid-density'
  | 'fluid-velocity'
  | 'fluid-velocity-magnitude'
  | 'fluid-divergence'
  | 'fluid-pressure';

export type TextureTier = '4k' | '2k' | '1k';

export type TransitionPhase =
  | 'ORIGINAL_DOMINANT'
  | 'REVEALING'
  | 'DIET_DOMINANT'
  | 'RETURNING';

export interface TransitionState {
  phase: TransitionPhase;
  coverage: number; // 0.0 to 1.0 (fraction of viewport revealing Portal Reality)
  dominantReality: RealityId;
  isTransitioning: boolean; // true if coverage is actively changing
  coverageVelocity: number; // dCoverage/dt per second
}

export interface TransitionConfig {
  originalThreshold: number; // Exit threshold from ORIGINAL_DOMINANT (0.10)
  originalReturnThreshold: number; // Entry threshold into ORIGINAL_DOMINANT (0.06)
  dietThreshold: number; // Entry threshold into DIET_DOMINANT (0.25)
  dietExitThreshold: number; // Exit threshold from DIET_DOMINANT (0.18)
  velocityDeadband: number; // Minimum dC/dt for active directional change (0.010)
  debounceTimeMs: number; // Minimum residence time before toggling direction (150ms)
}

export interface CompositorConfig {
  densityThreshold: number; // Density threshold to trigger reveal (0.01 to 0.6)
  densityFeather: number; // Transition smoothness (0.02 to 0.5)
  chromaticAberration: number; // Subtle boundary spectral fringe (0.0 to 0.025)
  boundaryNoiseStrength: number; // Micro-organic boundary perturbation (0.0 to 0.08)
  boundaryNoiseScale: number; // Frequency of edge ripples (1.0 to 12.0)
}

export interface ExperienceConfig {
  mode: CompositorMode;
  mixRatio: number; // 0.0 to 1.0 (for manual slider / diagnostic modes)
  splitPosition: number; // 0.0 to 1.0 for side-by-side
  feather: number; // Edge feathering (0.0 to 0.3)
  organicScale: number; // Frequency of organic noise
  textureTier: TextureTier;
  autoRotate: boolean;
  autoRotateSpeed?: number;
  cameraLocked?: boolean;
  exposure: number;
  scribblesEnabled?: boolean;
  fluidConfig?: Partial<FluidConfig>;
  compositorConfig?: Partial<CompositorConfig>;
}

export interface ScribbleTelemetry {
  enabled: boolean;
  activeCount: number;
  totalSpawned: number;
  activeMotifs: string[];
  lastMotif: string | null;
  lastSocket: string | null;
}

export interface ExperienceTelemetry {
  fps: number;
  frameTimeMs: number;
  drawCallsTotal: number;
  drawCallsA: number;
  drawCallsB: number;
  drawCallsCompositor: number;
  trianglesTotal: number;
  trianglesCan: number;
  geometriesCount: number;
  texturesCount: number;
  estimatedVramMb: number;
  renderTargetResolution: string;
  loadTimeMs: number;
  fluid?: FluidTelemetry;
  transition?: TransitionState;
  scribbles?: ScribbleTelemetry;
}

export type { FluidConfig, FluidDebugMode, FluidTelemetry };
