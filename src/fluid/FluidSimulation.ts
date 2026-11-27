import * as THREE from 'three';
import { DoubleRenderTarget } from './DoubleRenderTarget';
import { DEFAULT_FLUID_CONFIG } from './FluidConfig';
import {
  BASE_VERTEX_SHADER,
  ADVECTION_FRAGMENT_SHADER,
  SPLAT_FRAGMENT_SHADER,
  DIVERGENCE_FRAGMENT_SHADER,
  JACOBI_PRESSURE_FRAGMENT_SHADER,
  GRADIENT_SUBTRACT_FRAGMENT_SHADER,
  DECAY_FRAGMENT_SHADER,
  DEBUG_VISUALIZER_FRAGMENT_SHADER,
} from './FluidShaders';
import type { FluidConfig, FluidDebugMode, FluidTelemetry, PointerState } from './types';

interface SplatQueueItem {
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: THREE.Color;
  radius: number;
}

export class FluidSimulation {
  private renderer: THREE.WebGLRenderer;
  private config: FluidConfig;

  // Viewport and Resolution
  private viewWidth: number = 1920;
  private viewHeight: number = 1080;
  private aspect: number = 16 / 9;

  private simWidth: number = 256;
  private simHeight: number = 144;
  private dyeWidth: number = 512;
  private dyeHeight: number = 288;

  // FBO Buffers
  private velocity: DoubleRenderTarget;
  private density: DoubleRenderTarget;
  private pressure: DoubleRenderTarget;
  private divergence: THREE.WebGLRenderTarget;

  // Fullscreen Rendering Rig
  private quadScene: THREE.Scene;
  private quadCamera: THREE.OrthographicCamera;
  private quadMesh: THREE.Mesh;

  // Shader Materials
  private advectionMat: THREE.ShaderMaterial;
  private splatMat: THREE.ShaderMaterial;
  private divergenceMat: THREE.ShaderMaterial;
  private jacobiMat: THREE.ShaderMaterial;
  private gradientSubtractMat: THREE.ShaderMaterial;
  private decayMat: THREE.ShaderMaterial;
  private debugMat: THREE.ShaderMaterial;

  // Input & Splat Queues
  private pointer: PointerState = {
    x: 0.5,
    y: 0.5,
    prevX: 0.5,
    prevY: 0.5,
    deltaX: 0,
    deltaY: 0,
    isDown: false,
    isMoving: false,
    speed: 0,
  };
  private splatQueue: SplatQueueItem[] = [];

  // Idle state (Lando-inspired curved Bezier path + trailing metaball chain)
  private idleTime: number = 0;
  private lastCycleIndex: number = -1;
  private idleCycleOffset: number = Math.floor(Math.random() * 1024);
  private idleVerticalPhase: number = Math.random();
  private idleTrail: Array<{ x: number; y: number }> = [];
  private idleTrailColors: THREE.Color[] = Array.from({ length: 5 }, () => new THREE.Color());
  private pointerHasMoved: boolean = false;
  private isDestroyed: boolean = false;
  private onSplatCallback?: (x: number, y: number, radius: number, density: number) => void;

  constructor(
    renderer: THREE.WebGLRenderer,
    viewWidth: number,
    viewHeight: number,
    initialConfig?: Partial<FluidConfig>
  ) {
    this.renderer = renderer;
    this.config = { ...DEFAULT_FLUID_CONFIG, ...initialConfig };
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.aspect = viewWidth / Math.max(viewHeight, 1);

    this.computeGridResolutions();

    // 1. Initialize Ping-Pong FBOs
    this.velocity = new DoubleRenderTarget(this.simWidth, this.simHeight);
    this.pressure = new DoubleRenderTarget(this.simWidth, this.simHeight);
    this.divergence = new THREE.WebGLRenderTarget(this.simWidth, this.simHeight, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.density = new DoubleRenderTarget(this.dyeWidth, this.dyeHeight);

    // 2. Fullscreen Quad
    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);

    // 3. Materials
    this.advectionMat = new THREE.ShaderMaterial({
      vertexShader: BASE_VERTEX_SHADER,
      fragmentShader: ADVECTION_FRAGMENT_SHADER,
      uniforms: {
        tVelocity: { value: null },
        tSource: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / this.simWidth, 1 / this.simHeight) },
        uDt: { value: 0.016 },
        uDissipation: { value: this.config.velocityDissipation },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.splatMat = new THREE.ShaderMaterial({
      vertexShader: BASE_VERTEX_SHADER,
      fragmentShader: SPLAT_FRAGMENT_SHADER,
      uniforms: {
        tTarget: { value: null },
        uPoint: { value: new THREE.Vector2(0.5, 0.5) },
        uColor: { value: new THREE.Vector3(0, 0, 0) },
        uRadius: { value: this.config.splatRadius },
        uAspect: { value: this.aspect },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.divergenceMat = new THREE.ShaderMaterial({
      vertexShader: BASE_VERTEX_SHADER,
      fragmentShader: DIVERGENCE_FRAGMENT_SHADER,
      uniforms: {
        tVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / this.simWidth, 1 / this.simHeight) },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.jacobiMat = new THREE.ShaderMaterial({
      vertexShader: BASE_VERTEX_SHADER,
      fragmentShader: JACOBI_PRESSURE_FRAGMENT_SHADER,
      uniforms: {
        tPressure: { value: null },
        tDivergence: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / this.simWidth, 1 / this.simHeight) },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.gradientSubtractMat = new THREE.ShaderMaterial({
      vertexShader: BASE_VERTEX_SHADER,
      fragmentShader: GRADIENT_SUBTRACT_FRAGMENT_SHADER,
      uniforms: {
        tPressure: { value: null },
        tVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / this.simWidth, 1 / this.simHeight) },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.decayMat = new THREE.ShaderMaterial({
      vertexShader: BASE_VERTEX_SHADER,
      fragmentShader: DECAY_FRAGMENT_SHADER,
      uniforms: {
        tSource: { value: null },
        uDecay: { value: this.config.pressureDissipation },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.debugMat = new THREE.ShaderMaterial({
      vertexShader: BASE_VERTEX_SHADER,
      fragmentShader: DEBUG_VISUALIZER_FRAGMENT_SHADER,
      uniforms: {
        tTexture: { value: null },
        uDebugType: { value: 1 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(quadGeo, this.advectionMat);
    this.quadScene.add(this.quadMesh);
  }

  private computeGridResolutions(): void {
    const maxSim = this.config.simResolution;
    const maxDye = this.config.dyeResolution;

    if (this.aspect >= 1.0) {
      this.simWidth = maxSim;
      this.simHeight = Math.max(32, Math.round(maxSim / this.aspect));
      this.dyeWidth = maxDye;
      this.dyeHeight = Math.max(64, Math.round(maxDye / this.aspect));
    } else {
      this.simWidth = Math.max(32, Math.round(maxSim * this.aspect));
      this.simHeight = maxSim;
      this.dyeWidth = Math.max(64, Math.round(maxDye * this.aspect));
      this.dyeHeight = maxDye;
    }
  }

  private renderPass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quadMesh.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  public step(dt: number = 0.016, densityDissipationOverride?: number): void {
    if (this.isDestroyed) return;
    const boundedDt = Math.min(dt, 0.033);

    // 1. Idle Energy Injection (Lando-inspired Curved Bezier Sweep + Spring Trail)
    if (this.config.idleEnabled) {
      this.idleTime += boundedDt * this.config.idleSpeed;
      const cycleDuration = 3.1;
      const activeRatio = 0.54;
      const cycleIndex = Math.floor(this.idleTime / cycleDuration);
      const cycleProgress = (this.idleTime % cycleDuration) / cycleDuration;

      // Pick side/diagonal entry angles (avoiding straight top/bottom where the tall can sits)
      // Randomizes start origin on initial load and after every transition, then alternates cleanly
      const effectiveCycle = cycleIndex + this.idleCycleOffset;
      const side = effectiveCycle % 2 === 0 ? 1 : -1;
      const verticalSpread =
        ((((effectiveCycle * 0.6180339887 + this.idleVerticalPhase) % 1) * 2 - 1) * 0.85); // [-0.85, 0.85] rad (~±49°)
      const entryAngle = (side > 0 ? 0 : Math.PI) + verticalSpread;
      const exitAngle = entryAngle + Math.PI + (verticalSpread * -0.4);

      // Spawn well outside the can's silhouette in open studio space
      const p0x = 0.5 + 0.43 * Math.cos(entryAngle);
      const p0y = 0.5 + 0.42 * Math.sin(entryAngle);
      const p3x = 0.5 + 0.43 * Math.cos(exitAngle);
      const p3y = 0.5 + 0.42 * Math.sin(exitAngle);

      const dirX = p3x - p0x;
      const dirY = p3y - p0y;
      const dirLen = Math.hypot(dirX, dirY) || 1.0;
      const perpX = -dirY / dirLen;
      const perpY = dirX / dirLen;
      const curveSign = ((effectiveCycle >> 1) % 2 === 0) ? 1 : -1;

      // Asymmetric S-curve control points sweeping smoothly across the can
      const p1x = p0x + dirX * 0.33 + perpX * 0.17 * curveSign;
      const p1y = p0y + dirY * 0.33 + perpY * 0.17 * curveSign;
      const p2x = p0x + dirX * 0.67 - perpX * 0.13 * curveSign;
      const p2y = p0y + dirY * 0.67 - perpY * 0.13 * curveSign;

      // Pre-warm trailing chain along entry tangent on new cycle so it arrives already moving
      const trailCount = 5;
      if (cycleIndex !== this.lastCycleIndex) {
        this.lastCycleIndex = cycleIndex;
        const entryTanX = p1x - p0x;
        const entryTanY = p1y - p0y;
        const entryLen = Math.hypot(entryTanX, entryTanY) || 1.0;
        const nx = entryTanX / entryLen;
        const ny = entryTanY / entryLen;
        this.idleTrail = [];
        for (let i = 0; i < trailCount; i++) {
          this.idleTrail.push({
            x: p0x - nx * (i * 0.022),
            y: p0y - ny * (i * 0.022),
          });
        }
      }

      if (cycleProgress < activeRatio) {
        const u = cycleProgress / activeRatio;
        const oneMinusU = 1.0 - u;

        // Cubic Bezier position
        const leadX =
          oneMinusU * oneMinusU * oneMinusU * p0x +
          3 * oneMinusU * oneMinusU * u * p1x +
          3 * oneMinusU * u * u * p2x +
          u * u * u * p3x;
        const leadY =
          oneMinusU * oneMinusU * oneMinusU * p0y +
          3 * oneMinusU * oneMinusU * u * p1y +
          3 * oneMinusU * u * u * p2y +
          u * u * u * p3y;

        // Cubic Bezier tangent velocity
        const tanX =
          3 * oneMinusU * oneMinusU * (p1x - p0x) +
          6 * oneMinusU * u * (p2x - p1x) +
          3 * u * u * (p3x - p2x);
        const tanY =
          3 * oneMinusU * oneMinusU * (p1y - p0y) +
          6 * oneMinusU * u * (p2y - p1y) +
          3 * u * u * (p3y - p2y);
        const tanLen = Math.hypot(tanX, tanY) || 1.0;
        const vx = (tanX / tanLen) * this.config.idleStrength * 1.5;
        const vy = (tanY / tanLen) * this.config.idleStrength * 1.5;

        // Smooth swell-in (0..22%) and taper-out (78..100%) on both radius and density
        // so it never pops abruptly across the compositor threshold
        const fadeInT = Math.max(0, Math.min(1, u / 0.22));
        const fadeOutT = Math.max(0, Math.min(1, (u - 0.78) / 0.22));
        const fadeIn = fadeInT * fadeInT * (3 - 2 * fadeInT);
        const fadeOut = 1.0 - fadeOutT * fadeOutT * (3 - 2 * fadeOutT);
        const envelope = fadeIn * fadeOut;
        const radiusEnvelope = 0.25 + 0.75 * envelope;

        // Update spring-lagged trail chain
        const springFollow = 1.0 - Math.exp(-26.0 * boundedDt);
        this.idleTrail[0].x += (leadX - this.idleTrail[0].x) * springFollow;
        this.idleTrail[0].y += (leadY - this.idleTrail[0].y) * springFollow;
        for (let i = 1; i < trailCount; i++) {
          const prev = this.idleTrail[i - 1];
          const curr = this.idleTrail[i];
          const lag = 1.0 - Math.exp(-(22.0 - i * 2.5) * boundedDt);
          curr.x += (prev.x - curr.x) * lag;
          curr.y += (prev.y - curr.y) * lag;
        }

        // Inject graduated gooey blob head + trailing sub-nodes
        const radiiScales = [1.35, 1.05, 0.80, 0.58, 0.40];
        const densityScales = [1.0, 0.85, 0.68, 0.50, 0.35];
        for (let i = 0; i < trailCount; i++) {
          const node = this.idleTrail[i];
          const nodeColor = this.idleTrailColors[i]
            .copy(this.config.splatDensity)
            .multiplyScalar(envelope * densityScales[i]);
          this.splatQueue.push({
            x: node.x,
            y: node.y,
            dx: vx * densityScales[i],
            dy: vy * densityScales[i],
            color: nodeColor,
            radius: this.config.splatRadius * radiiScales[i] * radiusEnvelope,
          });
        }

        if (this.onSplatCallback) {
          this.onSplatCallback(leadX, leadY, this.config.splatRadius * 1.35 * radiusEnvelope, 0.4 * envelope);
        }
      }
    }

    // 2. Process Pointer & Splat Queue
    while (this.splatQueue.length > 0) {
      const splat = this.splatQueue.shift()!;

      // Inject velocity
      this.splatMat.uniforms.tTarget.value = this.velocity.read.texture;
      this.splatMat.uniforms.uPoint.value.set(splat.x, splat.y);
      this.splatMat.uniforms.uColor.value.set(splat.dx, splat.dy, 0.0);
      this.splatMat.uniforms.uRadius.value = splat.radius;
      this.splatMat.uniforms.uAspect.value = this.aspect;
      this.renderPass(this.splatMat, this.velocity.write);
      this.velocity.swap();

      // Inject density
      this.splatMat.uniforms.tTarget.value = this.density.read.texture;
      this.splatMat.uniforms.uPoint.value.set(splat.x, splat.y);
      this.splatMat.uniforms.uColor.value.set(splat.color.r, splat.color.g, splat.color.b);
      this.splatMat.uniforms.uRadius.value = splat.radius * 1.1;
      this.splatMat.uniforms.uAspect.value = this.aspect;
      this.renderPass(this.splatMat, this.density.write);
      this.density.swap();
    }

    // 3. Velocity Advection
    this.advectionMat.uniforms.tVelocity.value = this.velocity.read.texture;
    this.advectionMat.uniforms.tSource.value = this.velocity.read.texture;
    this.advectionMat.uniforms.uTexelSize.value.set(1 / this.simWidth, 1 / this.simHeight);
    this.advectionMat.uniforms.uDt.value = boundedDt;
    this.advectionMat.uniforms.uDissipation.value = this.config.velocityDissipation;
    this.renderPass(this.advectionMat, this.velocity.write);
    this.velocity.swap();

    // 4. Compute Velocity Divergence
    this.divergenceMat.uniforms.tVelocity.value = this.velocity.read.texture;
    this.divergenceMat.uniforms.uTexelSize.value.set(1 / this.simWidth, 1 / this.simHeight);
    this.renderPass(this.divergenceMat, this.divergence);

    // 5. Warm Start / Dissipate Pressure
    this.decayMat.uniforms.tSource.value = this.pressure.read.texture;
    this.decayMat.uniforms.uDecay.value = this.config.pressureDissipation;
    this.renderPass(this.decayMat, this.pressure.write);
    this.pressure.swap();

    // 6. Jacobi Pressure Poisson Iterations
    this.jacobiMat.uniforms.tDivergence.value = this.divergence.texture;
    this.jacobiMat.uniforms.uTexelSize.value.set(1 / this.simWidth, 1 / this.simHeight);

    const iters = this.config.pressureIterations;
    for (let i = 0; i < iters; i++) {
      this.jacobiMat.uniforms.tPressure.value = this.pressure.read.texture;
      this.renderPass(this.jacobiMat, this.pressure.write);
      this.pressure.swap();
    }

    // 7. Gradient Subtraction (Project Divergence-Free Field)
    this.gradientSubtractMat.uniforms.tPressure.value = this.pressure.read.texture;
    this.gradientSubtractMat.uniforms.tVelocity.value = this.velocity.read.texture;
    this.gradientSubtractMat.uniforms.uTexelSize.value.set(1 / this.simWidth, 1 / this.simHeight);
    this.renderPass(this.gradientSubtractMat, this.velocity.write);
    this.velocity.swap();

    // 8. Density Advection
    this.advectionMat.uniforms.tVelocity.value = this.velocity.read.texture;
    this.advectionMat.uniforms.tSource.value = this.density.read.texture;
    this.advectionMat.uniforms.uTexelSize.value.set(1 / this.dyeWidth, 1 / this.dyeHeight);
    this.advectionMat.uniforms.uDt.value = boundedDt;
    this.advectionMat.uniforms.uDissipation.value =
      densityDissipationOverride ?? this.config.densityDissipation;
    this.renderPass(this.advectionMat, this.density.write);
    this.density.swap();
  }

  public setOnSplatCallback(cb?: (x: number, y: number, radius: number, density: number) => void): void {
    this.onSplatCallback = cb;
  }

  public addSplat(
    x: number,
    y: number,
    dx: number,
    dy: number,
    color?: THREE.Color,
    radius?: number
  ): void {
    const clampedX = Math.max(0.0, Math.min(1.0, x));
    const clampedY = Math.max(0.0, Math.min(1.0, y));
    const splatRad = radius || this.config.splatRadius;

    if (this.onSplatCallback) {
      this.onSplatCallback(clampedX, clampedY, splatRad, 1.0);
    }

    // Cap splat queue length at 8 items to prevent GPU pass spikes on high-refresh/high-polling devices
    if (this.splatQueue.length >= 8) {
      const last = this.splatQueue[this.splatQueue.length - 1];
      last.x = clampedX;
      last.y = clampedY;
      last.dx = (last.dx + dx) * 0.75;
      last.dy = (last.dy + dy) * 0.75;
      return;
    }

    this.splatQueue.push({
      x: clampedX,
      y: clampedY,
      dx,
      dy,
      color: color || this.config.splatDensity,
      radius: splatRad,
    });
  }

  public onPointerEnter(normX: number, normY: number): void {
    const clampedX = Math.max(0.0, Math.min(1.0, normX));
    const clampedY = Math.max(0.0, Math.min(1.0, normY));
    this.pointer.x = clampedX;
    this.pointer.y = clampedY;
    this.pointer.prevX = clampedX;
    this.pointer.prevY = clampedY;
    this.pointer.deltaX = 0;
    this.pointer.deltaY = 0;
    this.pointer.speed = 0;
    this.pointer.isMoving = false;
    this.pointerHasMoved = false;
  }

  public onPointerLeave(): void {
    this.pointer.isDown = false;
    this.pointer.isMoving = false;
    this.pointerHasMoved = false;
    this.pointer.deltaX = 0;
    this.pointer.deltaY = 0;
    this.pointer.speed = 0;
  }

  public onPointerMove(normX: number, normY: number): void {
    const clampedX = Math.max(0.0, Math.min(1.0, normX));
    const clampedY = Math.max(0.0, Math.min(1.0, normY));

    if (!this.pointerHasMoved) {
      this.pointer.x = clampedX;
      this.pointer.y = clampedY;
      this.pointer.prevX = clampedX;
      this.pointer.prevY = clampedY;
      this.pointer.deltaX = 0;
      this.pointer.deltaY = 0;
      this.pointer.speed = 0;
      this.pointer.isMoving = false;
      this.pointerHasMoved = true;
      return;
    }

    const dx = clampedX - this.pointer.x;
    const dy = clampedY - this.pointer.y;
    const distSq = dx * dx + dy * dy;

    // Teleport / Re-entry suppression: jumps > 20% viewport are non-physical cross-screen re-entries
    if (distSq > 0.04) {
      this.pointer.prevX = clampedX;
      this.pointer.prevY = clampedY;
      this.pointer.x = clampedX;
      this.pointer.y = clampedY;
      this.pointer.deltaX = 0;
      this.pointer.deltaY = 0;
      this.pointer.speed = 0;
      this.pointer.isMoving = false;
      return;
    }

    this.pointer.prevX = this.pointer.x;
    this.pointer.prevY = this.pointer.y;
    this.pointer.x = clampedX;
    this.pointer.y = clampedY;
    this.pointer.deltaX = dx;
    this.pointer.deltaY = dy;
    this.pointer.speed = Math.sqrt(distSq);

    // Noise threshold: ignore sub-pixel tremors
    if (distSq > 0.000004) {
      this.pointer.isMoving = true;
      let fx = dx * this.config.splatForce;
      let fy = dy * this.config.splatForce;

      // Soft clamp instantaneous force spike to protect solver stability during extreme flicks/reversals
      const maxForce = this.config.splatForce * 0.12;
      const forceMag = Math.sqrt(fx * fx + fy * fy);
      if (forceMag > maxForce) {
        const scale = maxForce / forceMag;
        fx *= scale;
        fy *= scale;
      }

      this.addSplat(
        clampedX,
        clampedY,
        fx,
        fy,
        this.config.splatDensity,
        this.config.splatRadius
      );
    } else {
      this.pointer.isMoving = false;
    }
  }

  public onPointerDown(normX: number, normY: number): void {
    const clampedX = Math.max(0.0, Math.min(1.0, normX));
    const clampedY = Math.max(0.0, Math.min(1.0, normY));
    this.pointer.isDown = true;
    this.pointer.x = clampedX;
    this.pointer.y = clampedY;
    this.pointer.prevX = clampedX;
    this.pointer.prevY = clampedY;
    this.pointerHasMoved = true;

    // Burst splat on click / tap
    this.addSplat(
      clampedX,
      clampedY,
      (Math.random() - 0.5) * 50.0,
      (Math.random() - 0.5) * 50.0,
      this.config.splatDensity,
      this.config.splatRadius * 1.5
    );
  }

  public onPointerUp(): void {
    this.pointer.isDown = false;
    this.pointer.isMoving = false;
  }

  /**
   * Atomically zeroes density, velocity, and pending splats on cyclic reality handoff
   * so the next portal begins from a clean canvas with zero visual flash.
   */
  public clearFields(): void {
    if (this.isDestroyed) return;
    const prevTarget = this.renderer.getRenderTarget();
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = true;

    for (const rt of [
      this.density.read,
      this.density.write,
      this.velocity.read,
      this.velocity.write,
      this.pressure.read,
      this.pressure.write,
      this.divergence,
    ]) {
      this.renderer.setRenderTarget(rt);
      this.renderer.clearColor();
    }

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.autoClear = prevAutoClear;
    this.splatQueue = [];
    this.idleTrail = [];
    this.idleTime = 0;
    this.lastCycleIndex = -1;
    this.idleCycleOffset = Math.floor(Math.random() * 1024);
    this.idleVerticalPhase = Math.random();
  }

  public renderDebug(
    target: THREE.WebGLRenderTarget | null,
    mode: FluidDebugMode
  ): void {
    if (mode === 'none') return;

    let debugType = 1;
    let tex: THREE.Texture = this.velocity.read.texture;

    switch (mode) {
      case 'velocity':
        debugType = 1;
        tex = this.velocity.read.texture;
        break;
      case 'velocity-magnitude':
        debugType = 2;
        tex = this.velocity.read.texture;
        break;
      case 'density':
        debugType = 3;
        tex = this.density.read.texture;
        break;
      case 'divergence':
        debugType = 4;
        tex = this.divergence.texture;
        break;
      case 'pressure':
        debugType = 5;
        tex = this.pressure.read.texture;
        break;
    }

    this.debugMat.uniforms.tTexture.value = tex;
    this.debugMat.uniforms.uDebugType.value = debugType;
    this.renderPass(this.debugMat, target);
  }

  // Texture Exposure for Compositor
  public getVelocityTexture(): THREE.Texture {
    return this.velocity.read.texture;
  }

  public getDensityTexture(): THREE.Texture {
    return this.density.read.texture;
  }

  public getPressureTexture(): THREE.Texture {
    return this.pressure.read.texture;
  }

  public getDivergenceTexture(): THREE.Texture {
    return this.divergence.texture;
  }

  public setConfig(newConfig: Partial<FluidConfig>): void {
    const oldSimRes = this.config.simResolution;
    const oldDyeRes = this.config.dyeResolution;

    this.config = { ...this.config, ...newConfig };

    if (newConfig.simResolution !== undefined && newConfig.simResolution !== oldSimRes) {
      this.resize(this.viewWidth, this.viewHeight);
    } else if (newConfig.dyeResolution !== undefined && newConfig.dyeResolution !== oldDyeRes) {
      this.resize(this.viewWidth, this.viewHeight);
    }
  }

  public getConfig(): FluidConfig {
    return { ...this.config };
  }

  public getTelemetry(): FluidTelemetry {
    // 8 bytes per pixel (RGBA HalfFloat = 2 bytes * 4 channels = 8 bytes)
    // 2 velocity + 2 pressure + 1 divergence + 2 density
    const simPixels = this.simWidth * this.simHeight;
    const dyePixels = this.dyeWidth * this.dyeHeight;
    const totalBytes = (simPixels * 5 + dyePixels * 2) * 8;
    const gpuMemoryEstMb = Math.round((totalBytes / (1024 * 1024)) * 10) / 10;

    return {
      simWidth: this.simWidth,
      simHeight: this.simHeight,
      dyeWidth: this.dyeWidth,
      dyeHeight: this.dyeHeight,
      passesPerFrame: 4 + this.config.pressureIterations,
      jacobiIterations: this.config.pressureIterations,
      gpuMemoryEstMb,
      activeSplatsCount: this.splatQueue.length,
    };
  }

  public resize(width: number, height: number): void {
    this.viewWidth = width;
    this.viewHeight = height;
    this.aspect = width / Math.max(height, 1);

    this.computeGridResolutions();

    this.velocity.setSize(this.simWidth, this.simHeight);
    this.pressure.setSize(this.simWidth, this.simHeight);
    this.divergence.setSize(this.simWidth, this.simHeight);
    this.density.setSize(this.dyeWidth, this.dyeHeight);

    this.advectionMat.uniforms.uTexelSize.value.set(1 / this.simWidth, 1 / this.simHeight);
    this.divergenceMat.uniforms.uTexelSize.value.set(1 / this.simWidth, 1 / this.simHeight);
    this.jacobiMat.uniforms.uTexelSize.value.set(1 / this.simWidth, 1 / this.simHeight);
    this.gradientSubtractMat.uniforms.uTexelSize.value.set(1 / this.simWidth, 1 / this.simHeight);
    this.splatMat.uniforms.uAspect.value = this.aspect;
  }

  public dispose(): void {
    this.isDestroyed = true;
    this.onSplatCallback = undefined;
    this.velocity.dispose();
    this.density.dispose();
    this.pressure.dispose();
    this.divergence.dispose();

    this.advectionMat.dispose();
    this.splatMat.dispose();
    this.divergenceMat.dispose();
    this.jacobiMat.dispose();
    this.gradientSubtractMat.dispose();
    this.decayMat.dispose();
    this.debugMat.dispose();

    this.quadMesh.geometry.dispose();
  }
}
