import * as THREE from 'three';

export interface ProductMotionConfig {
  /** Base canonical position in world coordinates [0.0, 0.05, 0.0] */
  basePosition: THREE.Vector3;
  /** Base commercial hero orientation (pitch: +3.4°, yaw: +21.8° facing Spencerian script, roll: -10.9°) */
  baseRotation: THREE.Euler;

  /** Cruise angular velocity when auto-rotation is active (rad/s, ~16.0 deg/sec) */
  cruiseAngularVelocity: number;
  /** Minimum yaw offset from baseRotation.y (rad) on the Coca-Cola script side */
  minSweepOffset: number;
  /** Maximum yaw offset from baseRotation.y (rad) on the Coke/Diet side */
  maxSweepOffset: number;
  /** Exponential acceleration rate when starting auto-rotation (1/s) */
  accelerationRate: number;
  /** Exponential deceleration rate when pausing auto-rotation (1/s) */
  decelerationRate: number;

  /** Peak vertical floating amplitude in world units (~16mm) */
  floatAmplitude: number;
  /** Primary floating oscillation period in seconds */
  floatPeriod: number;
  /** Incommensurate harmonic ratio for organic suspension (golden ratio) */
  floatHarmonicRatio: number;
  /** Harmonic weighting for non-mechanical breathing */
  floatHarmonicWeight: number;

  /** Pitch (X-axis) tilt breathing amplitude in radians (~0.69°) */
  tiltPitchAmplitude: number;
  /** Pitch oscillation period in seconds */
  tiltPitchPeriod: number;

  /** Roll (Z-axis) tilt breathing amplitude in radians (~0.57°) */
  tiltRollAmplitude: number;
  /** Roll oscillation period in seconds */
  tiltRollPeriod: number;
}

export interface ProductMotionState {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  currentAngularVelocity: number;
  motionTime: number;
  autoRotate: boolean;
  idleEnabled: boolean;
}

export const DEFAULT_PRODUCT_MOTION_CONFIG: ProductMotionConfig = {
  basePosition: new THREE.Vector3(0.0, 0.05, 0.0),
  baseRotation: new THREE.Euler(0.06, 0.38, -0.19, 'XYZ'),

  // Smooth ~0.55 rad/s peak sweep (~120° arc shifted 40° left)
  cruiseAngularVelocity: 0.55,
  minSweepOffset: -0.94,
  maxSweepOffset: 1.15,
  accelerationRate: 2.5,
  decelerationRate: 3.0,

  // Liquid-air suspension floating
  floatAmplitude: 0.036,
  floatPeriod: 3.2,
  floatHarmonicRatio: 0.6180339887,
  floatHarmonicWeight: 0.15,

  // Micro-tilt breathing
  tiltPitchAmplitude: 0.028,
  tiltPitchPeriod: 4.2,

  tiltRollAmplitude: 0.024,
  tiltRollPeriod: 5.0,
};

/**
 * Shared Motion Controller for Dual-Reality Product Presentation.
 *
 * Enforces a single deterministic motion state across Reality A (Original Coke)
 * and Reality B (Diet Coke), ensuring zero drift, frame-rate independence,
 * and synchronized shadow rendering.
 */
export class ProductMotionController {
  public config: ProductMotionConfig;

  // Active motion variables
  private motionTime: number = 0.0;
  private currentRotationY: number;
  private currentAngularVelocity: number = 0.0;
  private sweepPhase: number = 0.0;
  private activeSpeedRatio: number = 0.0;
  private autoRotate: boolean = false;
  private idleEnabled: boolean = true;

  // Evaluated transforms
  private position: THREE.Vector3;
  private rotation: THREE.Euler;

  // Change detection for shadow pipeline optimization
  private lastEvaluatedPosition: THREE.Vector3;
  private lastEvaluatedRotation: THREE.Euler;

  constructor(initialConfig?: Partial<ProductMotionConfig> & { autoRotate?: boolean; idleEnabled?: boolean }) {
    this.config = {
      ...DEFAULT_PRODUCT_MOTION_CONFIG,
      basePosition: DEFAULT_PRODUCT_MOTION_CONFIG.basePosition.clone(),
      baseRotation: DEFAULT_PRODUCT_MOTION_CONFIG.baseRotation.clone(),
      ...initialConfig,
    };

    this.sweepPhase = this.getInitialSweepPhase();

    if (initialConfig?.autoRotate !== undefined) {
      this.autoRotate = initialConfig.autoRotate;
      if (this.autoRotate) {
        this.activeSpeedRatio = 1.0;
        this.currentAngularVelocity = this.config.cruiseAngularVelocity * Math.cos(this.sweepPhase);
      }
    }

    if (initialConfig?.idleEnabled !== undefined) {
      this.idleEnabled = initialConfig.idleEnabled;
    }

    this.currentRotationY = this.config.baseRotation.y;

    this.position = this.config.basePosition.clone();
    this.rotation = this.config.baseRotation.clone();

    this.lastEvaluatedPosition = new THREE.Vector3(Number.NaN, Number.NaN, Number.NaN);
    this.lastEvaluatedRotation = new THREE.Euler(Number.NaN, Number.NaN, Number.NaN, 'XYZ');

    this.evaluateTransforms(0.0);
  }

  /**
   * Advance the motion simulation by deltaSec seconds.
   * Frame-rate independent: all calculations rely strictly on continuous elapsed time.
   *
   * @param deltaSec Clamped time elapsed since last frame
   * @returns true if transforms have changed and shadows require updating
   */
  public update(deltaSec: number): boolean {
    // Clamp delta to protect against massive jumps from tab backgrounding or system lag
    const dt = Math.min(Math.max(deltaSec, 0.0), 0.1);

    if (dt > 0.0) {
      this.motionTime += dt;

      // 1. Speed multiplier easing (Smooth start and pause without reversing direction)
      const targetRatio = this.autoRotate ? 1.0 : 0.0;
      const rate = targetRatio > this.activeSpeedRatio
        ? this.config.accelerationRate
        : this.config.decelerationRate;

      const blend = 1.0 - Math.exp(-rate * dt);
      this.activeSpeedRatio += (targetRatio - this.activeSpeedRatio) * blend;

      if (Math.abs(targetRatio - this.activeSpeedRatio) < 0.0001) {
        this.activeSpeedRatio = targetRatio;
      }

      // 2. Bounded asymmetric pendulum sweep: keeps back labels tucked away on both ends
      const halfSweep = Math.max((this.config.maxSweepOffset - this.config.minSweepOffset) * 0.5, 0.01);
      const centerOffset = (this.config.maxSweepOffset + this.config.minSweepOffset) * 0.5;
      const peakVelocity = this.config.cruiseAngularVelocity * this.activeSpeedRatio;
      this.sweepPhase += (peakVelocity / halfSweep) * dt;

      this.currentRotationY = this.config.baseRotation.y + centerOffset + halfSweep * Math.sin(this.sweepPhase);
      this.currentAngularVelocity = peakVelocity * Math.cos(this.sweepPhase);
    }

    return this.evaluateTransforms(dt);
  }

  /**
   * Internal transform evaluation generating identical Cartesian & Euler state.
   */
  private evaluateTransforms(dt: number): boolean {
    const t = this.motionTime;

    // 1. Subtle Sinusoidal Vertical Floating
    let floatY = 0.0;
    if (this.idleEnabled) {
      const omega1 = (2.0 * Math.PI) / this.config.floatPeriod;
      const omega2 = omega1 * this.config.floatHarmonicRatio;
      const w1 = 1.0 - this.config.floatHarmonicWeight;
      const w2 = this.config.floatHarmonicWeight;

      floatY = this.config.floatAmplitude * (
        w1 * Math.sin(t * omega1) +
        w2 * Math.sin(t * omega2)
      );
    }

    // 2. Controlled Multi-Axis Micro-Tilt
    let tiltPitch = 0.0;
    let tiltRoll = 0.0;
    if (this.idleEnabled) {
      const omegaPitch = (2.0 * Math.PI) / this.config.tiltPitchPeriod;
      const omegaRoll = (2.0 * Math.PI) / this.config.tiltRollPeriod;

      tiltPitch = this.config.tiltPitchAmplitude * Math.sin(t * omegaPitch);
      tiltRoll = this.config.tiltRollAmplitude * Math.sin(t * omegaRoll);
    }

    // 3. Assemble unified product transforms
    this.position.set(
      this.config.basePosition.x,
      this.config.basePosition.y + floatY,
      this.config.basePosition.z
    );

    this.rotation.set(
      this.config.baseRotation.x + tiltPitch,
      this.currentRotationY,
      this.config.baseRotation.z + tiltRoll,
      'XYZ'
    );

    // 4. Change detection
    const positionChanged =
      Math.abs(this.position.x - this.lastEvaluatedPosition.x) > 1e-6 ||
      Math.abs(this.position.y - this.lastEvaluatedPosition.y) > 1e-6 ||
      Math.abs(this.position.z - this.lastEvaluatedPosition.z) > 1e-6;

    const rotationChanged =
      Math.abs(this.rotation.x - this.lastEvaluatedRotation.x) > 1e-6 ||
      Math.abs(this.rotation.y - this.lastEvaluatedRotation.y) > 1e-6 ||
      Math.abs(this.rotation.z - this.lastEvaluatedRotation.z) > 1e-6;

    const changed = positionChanged || rotationChanged || dt === 0.0;

    this.lastEvaluatedPosition.copy(this.position);
    this.lastEvaluatedRotation.copy(this.rotation);

    return changed;
  }

  /**
   * Atomically apply the shared product transform to both reality meshes.
   * Guarantees identical world orientation and zero spatial drift.
   */
  public applyTransforms(meshA: THREE.Mesh | null, meshB: THREE.Mesh | null): void {
    if (meshA) {
      meshA.position.copy(this.position);
      meshA.rotation.copy(this.rotation);
    }
    if (meshB) {
      meshB.position.copy(this.position);
      meshB.rotation.copy(this.rotation);
    }
  }

  /**
   * Enable or pause continuous auto-rotation with clean acceleration/deceleration.
   */
  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  public setAutoRotateSpeed(speed: number): void {
    this.config.cruiseAngularVelocity = speed;
  }

  public isAutoRotating(): boolean {
    return this.autoRotate;
  }

  /**
   * Enable or disable idle floating and micro-tilt.
   */
  public setIdle(enabled: boolean): void {
    this.idleEnabled = enabled;
    this.evaluateTransforms(0.0);
  }

  public isIdleEnabled(): boolean {
    return this.idleEnabled;
  }

  /**
   * Restores the canonical hero presentation.
   * Resets yaw rotation angle to hero orientation (+0.38 rad, presenting the Spencerian script),
   * dampens angular velocity cleanly, and resets motion phase.
   */
  private getInitialSweepPhase(): number {
    const halfSweep = Math.max((this.config.maxSweepOffset - this.config.minSweepOffset) * 0.5, 0.01);
    const centerOffset = (this.config.maxSweepOffset + this.config.minSweepOffset) * 0.5;
    const ratio = Math.max(-1.0, Math.min(1.0, -centerOffset / halfSweep));
    return Math.asin(ratio);
  }

  public resetPresentation(): void {
    this.sweepPhase = this.getInitialSweepPhase();
    this.activeSpeedRatio = this.autoRotate ? 1.0 : 0.0;
    this.currentRotationY = this.config.baseRotation.y;
    this.currentAngularVelocity = this.autoRotate
      ? this.config.cruiseAngularVelocity * Math.cos(this.sweepPhase)
      : 0.0;
    this.motionTime = 0.0;
    this.evaluateTransforms(0.0);
  }

  /**
   * Retrieve active motion state for telemetry, diagnostics, and testing.
   */
  public getState(): ProductMotionState {
    return {
      position: this.position.clone(),
      rotation: this.rotation.clone(),
      currentAngularVelocity: this.currentAngularVelocity,
      motionTime: this.motionTime,
      autoRotate: this.autoRotate,
      idleEnabled: this.idleEnabled,
    };
  }
}
