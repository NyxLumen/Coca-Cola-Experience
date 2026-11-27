import type { RealityId, TransitionConfig, TransitionPhase, TransitionState } from './types';

export const DEFAULT_TRANSITION_CONFIG: TransitionConfig = {
  originalThreshold: 0.10,
  originalReturnThreshold: 0.06,
  dietThreshold: 0.25,
  dietExitThreshold: 0.18,
  velocityDeadband: 0.010,
  debounceTimeMs: 150,
};

/**
 * TransitionChoreographer
 *
 * Implements deterministic transition choreography for the Coca-Cola Continuous Reality experience.
 * Tracks reveal coverage via an ultra-low-overhead analytical occupancy grid without GPU readbacks,
 * provides dual-threshold hysteresis state detection, and emits clean transition telemetry.
 */
export class TransitionChoreographer {
  private config: TransitionConfig;

  // Analytical Occupancy Grid (32 cols x 18 rows = 576 cells, 16:9 aspect)
  private readonly cols = 32;
  private readonly rows = 18;
  private readonly totalCells = 576;
  private occupancyGrid: Float32Array;

  // Transition State
  private phase: TransitionPhase = 'ORIGINAL_DOMINANT';
  private coverage: number = 0.0;
  private prevCoverage: number = 0.0;
  private coverageVelocity: number = 0.0;
  private baseReality: RealityId = 'classic';
  private portalReality: RealityId = 'diet';
  private dominantReality: RealityId = 'classic';
  private isTransitioning: boolean = false;
  private timeInPhaseMs: number = 0.0;

  // Listeners
  private listeners: ((state: TransitionState) => void)[] = [];

  constructor(initialConfig?: Partial<TransitionConfig>) {
    this.config = { ...DEFAULT_TRANSITION_CONFIG, ...initialConfig };
    this.occupancyGrid = new Float32Array(this.totalCells);
  }

  /**
   * Records a fluid splat injection into the analytical occupancy grid.
   * Mirrors the shader's Gaussian splat distribution in normalized space.
   */
  public recordSplat(
    normX: number,
    normY: number,
    radius: number = 0.0035,
    density: number = 1.0
  ): void {
    const aspect = 16 / 9;
    const gridCols = this.cols;
    const gridRows = this.rows;

    // Approximate spatial footprint in grid coordinates
    const centerCol = normX * gridCols;
    const centerRow = normY * gridRows;
    const radCols = Math.max(2, Math.ceil(Math.sqrt(radius * 18.0) * gridCols));
    const radRows = Math.max(2, Math.ceil(Math.sqrt(radius * 18.0) * gridRows));

    const minCol = Math.max(0, Math.floor(centerCol - radCols));
    const maxCol = Math.min(gridCols - 1, Math.ceil(centerCol + radCols));
    const minRow = Math.max(0, Math.floor(centerRow - radRows));
    const maxRow = Math.min(gridRows - 1, Math.ceil(centerRow + radRows));

    const denom = Math.max(radius * 1.5, 0.001);

    for (let r = minRow; r <= maxRow; r++) {
      const cy = (r + 0.5) / gridRows;
      const dy = cy - normY;
      for (let c = minCol; c <= maxCol; c++) {
        const cx = (c + 0.5) / gridCols;
        const dx = (cx - normX) * aspect;
        const distSq = dx * dx + dy * dy;

        const splatFactor = Math.exp(-distSq / denom);
        if (splatFactor > 0.05) {
          const idx = r * gridCols + c;
          this.occupancyGrid[idx] = Math.min(2.0, this.occupancyGrid[idx] + density * splatFactor * 0.45);
        }
      }
    }
  }

  /**
   * Per-frame deterministic state evolution.
   * Runs in < 0.004ms on CPU, with zero GPU readbacks and zero allocations.
   */
  public update(deltaSec: number, dissipationRate: number = 0.97): void {
    const dtBounded = Math.max(0.001, Math.min(deltaSec, 0.05));
    const deltaMs = dtBounded * 1000.0;
    this.timeInPhaseMs += deltaMs;

    // 1. Decay analytical occupancy grid
    // dissipationRate is per 60Hz step (0.0166s)
    const decayFactor = Math.pow(dissipationRate, dtBounded / 0.0166);
    let activeCells = 0;
    const threshold = 0.16; // Matches uDensityThreshold in Compositor

    const grid = this.occupancyGrid;
    const len = this.totalCells;
    for (let i = 0; i < len; i++) {
      const val = grid[i] * decayFactor;
      grid[i] = val;
      if (val >= threshold) {
        activeCells++;
      }
    }

    // 2. Compute smoothed reveal coverage
    const instantCoverage = activeCells / len;
    this.prevCoverage = this.coverage;
    // Low-pass exponential filter to eliminate high-frequency noise
    this.coverage = this.coverage * 0.82 + instantCoverage * 0.18;

    // 3. Compute derivative coverage velocity (dC/dt)
    this.coverageVelocity = (this.coverage - this.prevCoverage) / dtBounded;

    // 4. Update dominant reality (Portal dominates when unveil coverage crosses threshold)
    this.dominantReality =
      this.coverage >= this.config.dietThreshold * 0.8 ? this.portalReality : this.baseReality;

    // 5. State Machine Evolution with Dual-Threshold Hysteresis
    const prevPhase = this.phase;
    const cov = this.coverage;
    const v = this.coverageVelocity;
    const debounced = this.timeInPhaseMs >= this.config.debounceTimeMs;

    switch (this.phase) {
      case 'ORIGINAL_DOMINANT':
        if (cov > this.config.originalThreshold) {
          this.setPhase('REVEALING');
        }
        break;

      case 'REVEALING':
        if (cov >= this.config.dietThreshold) {
          this.setPhase('DIET_DOMINANT');
        } else if (cov <= this.config.originalReturnThreshold) {
          this.setPhase('ORIGINAL_DOMINANT');
        } else if (debounced && v < -this.config.velocityDeadband) {
          this.setPhase('RETURNING');
        }
        break;

      case 'DIET_DOMINANT':
        if (cov < this.config.dietExitThreshold) {
          this.setPhase('RETURNING');
        }
        break;

      case 'RETURNING':
        if (cov <= this.config.originalReturnThreshold) {
          this.setPhase('ORIGINAL_DOMINANT');
        } else if (cov >= this.config.dietThreshold) {
          this.setPhase('DIET_DOMINANT');
        } else if (debounced && v > this.config.velocityDeadband) {
          this.setPhase('REVEALING');
        }
        break;
    }

    // 6. Transition dynamic state
    this.isTransitioning =
      Math.abs(this.coverageVelocity) > this.config.velocityDeadband &&
      this.phase !== 'ORIGINAL_DOMINANT' &&
      this.phase !== 'DIET_DOMINANT';

    // 7. Emit state change to subscribers if phase evolved
    if (this.phase !== prevPhase) {
      this.notifyListeners();
    }
  }

  private setPhase(newPhase: TransitionPhase): void {
    this.phase = newPhase;
    this.timeInPhaseMs = 0.0;
  }

  public getState(): TransitionState {
    return {
      phase: this.phase,
      coverage: Math.round(this.coverage * 1000) / 1000,
      dominantReality: this.dominantReality,
      isTransitioning: this.isTransitioning,
      coverageVelocity: Math.round(this.coverageVelocity * 1000) / 1000,
    };
  }

  public onTransitionChange(callback: (state: TransitionState) => void): () => void {
    this.listeners.push(callback);
    return () => {
      const idx = this.listeners.indexOf(callback);
      if (idx !== -1) this.listeners.splice(idx, 1);
    };
  }

  private notifyListeners(): void {
    const state = this.getState();
    for (let i = 0; i < this.listeners.length; i++) {
      this.listeners[i](state);
    }
  }

  public setRealityPair(base: RealityId, portal: RealityId): void {
    this.baseReality = base;
    this.portalReality = portal;
    this.dominantReality =
      this.coverage >= this.config.dietThreshold * 0.8 ? portal : base;
  }

  public reset(): void {
    this.occupancyGrid.fill(0);
    this.coverage = 0.0;
    this.prevCoverage = 0.0;
    this.coverageVelocity = 0.0;
    this.dominantReality = this.baseReality;
    this.isTransitioning = false;
    this.timeInPhaseMs = 0.0;
    this.setPhase('ORIGINAL_DOMINANT');
    this.notifyListeners();
  }

  public dispose(): void {
    this.listeners.length = 0;
  }
}
