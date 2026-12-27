import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AssetManager } from './AssetManager';
import { RealityA } from './RealityA';
import { RealityB } from './RealityB';
import { RealityC } from './RealityC';
import { Compositor } from './Compositor';
import { FluidSimulation } from '../fluid/FluidSimulation';
import { createStudioEnvironmentMap, updateStudioAtmosphere } from './environments';
import { ProductMotionController } from './ProductMotionController';
import { TransitionChoreographer } from './TransitionChoreographer';
import {
  ScribbleAccentSystem,
  type ScribbleMotifId,
  type ScribbleSocketId,
} from './ScribbleAccentSystem';
import { BackgroundAtmosphereSystem } from './BackgroundAtmosphereSystem';
import {
  REALITY_CYCLE,
  type ExperienceConfig,
  type ExperienceTelemetry,
  type RealityId,
  type TextureTier,
  type TransitionState,
} from './types';

export { REALITY_CYCLE, type RealityId };

const DEFAULT_CAMERA_POSITION = new THREE.Vector3(0, 0.10, 4.95);

function getResponsiveCameraPose(width: number, height: number): {
  position: THREE.Vector3;
  target: THREE.Vector3;
} {
  const aspect = height > 0 ? width / height : 16 / 9;
  if (aspect < 0.85) {
    // Portrait phone: pull camera back and lift can into upper-middle stage so hero copy breathes below it
    const t = Math.max(0, Math.min(1, (0.85 - aspect) / 0.42));
    return {
      position: new THREE.Vector3(0, 0.12 - t * 0.14, 5.25 + t * 1.85),
      target: new THREE.Vector3(0, -0.55 - t * 0.45, 0),
    };
  }
  if (aspect < 1.15) {
    return {
      position: new THREE.Vector3(0, 0.10, 5.25),
      target: new THREE.Vector3(0, -0.08, 0),
    };
  }
  return {
    position: DEFAULT_CAMERA_POSITION.clone(),
    target: new THREE.Vector3(0, 0, 0),
  };
}

const ZIGZAG_CYCLE_INTERVAL_SEC = 12.0;
const ZIGZAG_SWEEP_DURATION_SEC = 1.05;
const ZIGZAG_FILL_START_SEC = 0.94;
const ZIGZAG_HANDOFF_SEC = 1.55;
const ZIGZAG_WAYPOINTS: ReadonlyArray<readonly [number, number]> = [
  [0.0, 0.96],
  [1.0, 0.68],
  [0.0, 0.34],
  [1.0, 0.04],
];
const ZIGZAG_EDGE_FILL_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0.0, 0.0],
  [0.5, 0.0],
  [1.0, 1.0],
  [0.5, 1.0],
  [0.0, 0.66],
  [1.0, 0.34],
  [0.5, 0.5],
];

interface ZigzagTransitionState {
  targetReality: RealityId;
  elapsedSec: number;
  prevX: number;
  prevY: number;
  edgeFillIndex: number;
  isIntro?: boolean;
}

export class ExperienceEngine {
  public container: HTMLElement;
  public renderer: THREE.WebGLRenderer;
  public camera: THREE.PerspectiveCamera;
  public controls: OrbitControls;
  public assetManager: AssetManager;
  public realityA: RealityA | null = null;
  public realityB: RealityB | null = null;
  public realityC: RealityC | null = null;
  public compositor: Compositor | null = null;
  public fluidSimulation: FluidSimulation | null = null;
  public scribbleSystem: ScribbleAccentSystem | null = null;
  public atmosphereSystem: BackgroundAtmosphereSystem | null = null;
  public envTextureA: THREE.Texture | null = null;
  public envTextureB: THREE.Texture | null = null;
  public envTextureC: THREE.Texture | null = null;

  public config: ExperienceConfig = {
    mode: 'fluid-composite',
    mixRatio: 0.5,
    splitPosition: 0.5,
    feather: 0.05,
    organicScale: 4.0,
    textureTier: '2k',
    autoRotate: true,
    autoRotateSpeed: 0.55,
    cameraLocked: true,
    exposure: 1.05,
    scribblesEnabled: true,
  };

  private animationFrameId: number | null = null;
  private isDestroyed: boolean = false;
  public isReady: boolean = false;
  // Shared Motion Controller enforcing identical product transforms across both realities
  public motionController: ProductMotionController;
  // Deterministic Transition Choreographer managing reveal state & hysteresis
  public transitionChoreographer: TransitionChoreographer;

  // Telemetry tracking
  public latestTelemetry: ExperienceTelemetry | null = null;
  private onTelemetryUpdate?: (telemetry: ExperienceTelemetry) => void;
  private lastTime: number = performance.now();
  private frameCount: number = 0;
  private fpsAccumulator: number = 0;
  private loadTimeMs: number = 0;
  private canTriangles: number = 0;

  // Narrowest Deterministic Shadow Synchronization State
  private shadowNeedsUpdate: boolean = true;
  private elapsedSec: number = 0;
  private lastPointerNormX: number = 0.5;
  private lastPointerNormY: number = 0.5;
  private hasLastPointer: boolean = false;
  private unsubscribeTransition?: () => void;
  private pendingUiTextures: Partial<Record<RealityId, THREE.Texture | null>> = {};
  private pendingUiEnabled: boolean = false;
  private pendingBoilRate: number = 7.5;
  private baseReality: RealityId = 'classic';
  private autoCycleEnabled: boolean = true;
  private cycleTimerSec: number = 0.0;
  private zigzagTransition: ZigzagTransitionState | null = null;
  private introBlackBase: boolean = false;
  private readyListeners: Array<() => void> = [];
  private introCompleteListeners: Array<() => void> = [];
  private baseRealityListeners: Array<(reality: RealityId) => void> = [];
  private pendingBrushSlots: Array<{
    textures: Partial<Record<RealityId, THREE.Texture | null>>;
    rectUv: readonly [number, number, number, number];
    rows: number;
    head: number;
    tail: number;
  }> = [
    { textures: {}, rectUv: [0, 0, 0, 0], rows: 1, head: 0, tail: 0 },
    { textures: {}, rectUv: [0, 0, 0, 0], rows: 3, head: 0, tail: 0 },
    { textures: {}, rectUv: [0, 0, 0, 0], rows: 4, head: 0, tail: 0 },
  ];

  constructor(
    container: HTMLElement,
    initialConfig?: Partial<ExperienceConfig>,
    onTelemetry?: (telemetry: ExperienceTelemetry) => void
  ) {
    this.container = container;
    this.onTelemetryUpdate = onTelemetry;
    if (initialConfig) {
      this.config = { ...this.config, ...initialConfig };
    }

    this.motionController = new ProductMotionController({
      autoRotate: this.config.autoRotate,
      ...(this.config.autoRotateSpeed !== undefined
        ? { cruiseAngularVelocity: this.config.autoRotateSpeed }
        : {}),
    });

    this.transitionChoreographer = new TransitionChoreographer();
    this.unsubscribeTransition = this.transitionChoreographer.onTransitionChange((state) => {
      if (state.phase === 'REVEALING' || state.phase === 'DIET_DOMINANT') {
        this.scribbleSystem?.notifyBurst(this.lastPointerNormX, this.lastPointerNormY);
      }
    });

    (window as unknown as { THREE: typeof THREE }).THREE = THREE;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // 1. WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(dpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.config.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.info.autoReset = false;
    this.container.appendChild(this.renderer.domElement);

    // 2. Single Shared Camera (38 deg vertical FOV, pulled back for spacious studio framing)
    const initialPose = getResponsiveCameraPose(width, height);
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
    this.camera.position.copy(initialPose.position);
    // Camera observes both Layer 0 (Commercial Product) and Layer 1 (Stage & Cyclorama)
    this.camera.layers.enable(1);

    // 3. OrbitControls (locked by default so user drag/touch drives fluid reveal instead of tumbling the stage)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 1.4;
    this.controls.maxDistance = 8.5;
    this.controls.target.copy(initialPose.target);
    this.controls.addEventListener('change', () => {
      this.shadowNeedsUpdate = true;
    });
    this.applyCameraLock();

    // 4. Asset Manager
    this.assetManager = new AssetManager();

    // 5. GPU Fluid Simulation Engine
    this.fluidSimulation = new FluidSimulation(
      this.renderer,
      width,
      height,
      this.config.fluidConfig
    );
    this.fluidSimulation.setOnSplatCallback((x, y, radius, density) => {
      this.transitionChoreographer.recordSplat(x, y, radius, density);
    });

    // 6. Compositor Pass with Hardware MSAA (samples capped at capabilities.maxSamples)
    this.compositor = new Compositor(width, height, dpr, this.renderer.capabilities.maxSamples);
    this.compositor.setFluidTextures(
      this.fluidSimulation.getDensityTexture(),
      this.fluidSimulation.getVelocityTexture(),
      this.fluidSimulation.getPressureTexture(),
      this.fluidSimulation.getDivergenceTexture()
    );
    this.applyConfigToCompositor();

    // 7. Bind Pointer & Window Event Listeners
    this.bindPointerEvents();
    window.addEventListener('resize', this.handleResize);

    // 8. Initialize Async Assets
    this.initPipeline();
  }

  private cachedContainerRect: DOMRect | null = null;

  private getContainerRect(): DOMRect {
    if (!this.cachedContainerRect || this.cachedContainerRect.width <= 0) {
      this.cachedContainerRect = this.container.getBoundingClientRect();
    }
    return this.cachedContainerRect;
  }

  private handleScrollOrLayoutChange = (): void => {
    if (this.isDestroyed || !this.container) return;
    this.cachedContainerRect = this.container.getBoundingClientRect();
  };

  private bindPointerEvents(): void {
    const el = this.container;

    el.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    el.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    el.addEventListener('pointerenter', this.handlePointerEnter, { passive: true });
    el.addEventListener('pointerleave', this.handlePointerLeave, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('scroll', this.handleScrollOrLayoutChange, { passive: true });
  }

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDestroyed) return;
    const rect = this.getContainerRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const normX = (e.clientX - rect.left) / rect.width;
    const normY = 1.0 - (e.clientY - rect.top) / rect.height; // UV coordinate space (0 at bottom)

    if (this.hasLastPointer) {
      const dx = normX - this.lastPointerNormX;
      const dy = normY - this.lastPointerNormY;
      this.scribbleSystem?.notifyPointerMotion(normX, normY, dx, dy);
    }
    this.atmosphereSystem?.setPointerNormalized(normX, normY);
    this.lastPointerNormX = normX;
    this.lastPointerNormY = normY;
    this.hasLastPointer = true;

    if (this.fluidSimulation) {
      this.fluidSimulation.onPointerMove(normX, normY);
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.isDestroyed) return;
    const rect = this.getContainerRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const normX = (e.clientX - rect.left) / rect.width;
    const normY = 1.0 - (e.clientY - rect.top) / rect.height;
    this.lastPointerNormX = normX;
    this.lastPointerNormY = normY;
    this.hasLastPointer = true;
    this.scribbleSystem?.notifyBurst(normX, normY);

    if (this.fluidSimulation) {
      this.fluidSimulation.onPointerDown(normX, normY);
    }
  };

  private handlePointerEnter = (e: PointerEvent): void => {
    if (this.isDestroyed) return;
    const rect = this.getContainerRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const normX = (e.clientX - rect.left) / rect.width;
    const normY = 1.0 - (e.clientY - rect.top) / rect.height;
    this.lastPointerNormX = normX;
    this.lastPointerNormY = normY;
    this.hasLastPointer = true;

    if (this.fluidSimulation) {
      this.fluidSimulation.onPointerEnter(normX, normY);
    }
  };

  private handlePointerLeave = (): void => {
    this.hasLastPointer = false;
    if (!this.fluidSimulation || this.isDestroyed) return;
    this.fluidSimulation.onPointerLeave();
  };

  private handleWindowBlur = (): void => {
    this.hasLastPointer = false;
    if (!this.fluidSimulation || this.isDestroyed) return;
    this.fluidSimulation.onPointerLeave();
  };

  private handlePointerUp = (): void => {
    if (!this.fluidSimulation || this.isDestroyed) return;
    this.fluidSimulation.onPointerUp();
  };

  private async initPipeline(): Promise<void> {
    const startTime = performance.now();
    const yieldFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    // Generate Dedicated Campaign PMREM Studio Environments (yield frames so loading animation stays smooth)
    this.envTextureA = createStudioEnvironmentMap(this.renderer, 'classic');
    await yieldFrame();
    if (this.isDestroyed) return;
    this.envTextureB = createStudioEnvironmentMap(this.renderer, 'diet');
    await yieldFrame();
    if (this.isDestroyed) return;
    this.envTextureC = createStudioEnvironmentMap(this.renderer, 'zero');

    try {
      const maxTex = this.renderer.capabilities.maxTextureSize;
      if (this.config.textureTier === '4k' && maxTex < 4096) {
        this.config.textureTier = '2k';
      }
      const assets = await this.assetManager.loadAll(this.config.textureTier);
      if (this.isDestroyed) return;

      this.canTriangles = assets.canonicalGeometry.index
        ? assets.canonicalGeometry.index.count / 3
        : 0;

      // Instantiate Reality A (Original Coke) with Warm Cinematic Reflections
      this.realityA = new RealityA(
        assets.canonicalGeometry,
        assets.texturesA,
        this.envTextureA
      );
      await yieldFrame();
      if (this.isDestroyed) return;

      // Instantiate Reality B (Diet Coke) with High-Clarity Cool Metallic Reflections
      this.realityB = new RealityB(
        assets.canonicalGeometry,
        assets.texturesB,
        this.envTextureB
      );
      await yieldFrame();
      if (this.isDestroyed) return;

      // Instantiate Reality C (Coke Zero Sugar) with High-Contrast Dark Obsidian Reflections
      this.realityC = new RealityC(
        assets.canonicalGeometry,
        assets.texturesC,
        this.envTextureC
      );

      // Tri-Reality Living Scribble Accent System
      this.scribbleSystem = new ScribbleAccentSystem(
        assets.canDimensions,
        this.config.scribblesEnabled ?? true
      );
      this.scribbleSystem.groupA.userData.excludeFromReflection = true;
      this.scribbleSystem.groupB.userData.excludeFromReflection = true;
      this.scribbleSystem.groupC.userData.excludeFromReflection = true;
      this.realityA.scene.add(this.scribbleSystem.groupA);
      this.realityB.scene.add(this.scribbleSystem.groupB);
      this.realityC.scene.add(this.scribbleSystem.groupC);

      // Tri-Reality 3D Background Worlds (Crimson Silk / Brushed Platinum / Obsidian Black)
      this.atmosphereSystem = new BackgroundAtmosphereSystem(
        Math.min(window.devicePixelRatio || 1, 2)
      );
      this.realityA.scene.add(this.atmosphereSystem.groupA);
      this.realityB.scene.add(this.atmosphereSystem.groupB);
      this.realityC.scene.add(this.atmosphereSystem.groupC);

      // Deterministic Shadow & Pipeline Initialization:
      // 1. Sync initial product transforms across all three realities via shared motion controller
      this.motionController.applyTransforms(
        this.realityA.canMesh,
        this.realityB.canMesh,
        this.realityC.canMesh
      );

      // 2. Synchronously update world matrices across the entire scene graph
      this.camera.updateMatrixWorld(true);
      this.realityA.scene.updateMatrixWorld(true);
      this.realityB.scene.updateMatrixWorld(true);
      this.realityC.scene.updateMatrixWorld(true);

      // 3. Configure shadow cameras and projection bounds
      this.realityA.keyLight.shadow.camera.updateProjectionMatrix();
      this.realityB.keyLight.shadow.camera.updateProjectionMatrix();
      this.realityC.keyLight.shadow.camera.updateProjectionMatrix();

      // 4. Force initial shadow map generation for active Base and Portal realities
      if (this.compositor) {
        const baseObj = this.getRealityScene(this.baseReality) ?? this.realityA;
        const portalObj = this.getRealityScene(this.getPortalReality()) ?? this.realityB;

        this.renderer.shadowMap.needsUpdate = true;
        this.renderer.setRenderTarget(this.compositor.targetA);
        this.renderer.render(baseObj.scene, this.camera);

        // Explicitly re-flag needsUpdate because Three.js WebGLShadowMap clears it after Pass A
        this.renderer.shadowMap.needsUpdate = true;
        this.renderer.setRenderTarget(this.compositor.targetB);
        this.renderer.render(portalObj.scene, this.camera);

        // 5. Pre-render initial compositor presentation
        this.applyConfigToCompositor();
        this.compositor.render(this.renderer);
      }

      // 7. Enable final presentation
      this.loadTimeMs = Math.round(performance.now() - startTime);
      this.isReady = true;
      this.shadowNeedsUpdate = false;
      for (const cb of this.readyListeners) {
        cb();
      }
      this.readyListeners = [];

      // Start the Continuous Render Loop
      this.startLoop();
    } catch (err) {
      console.error('Failed to initialize Dual-Reality Engine:', err);
    }
  }

  private getRealityScene(id: RealityId): RealityA | RealityB | RealityC | null {
    if (id === 'classic') return this.realityA;
    if (id === 'diet') return this.realityB;
    return this.realityC;
  }

  public getPortalReality(): RealityId {
    if (this.zigzagTransition) {
      return this.zigzagTransition.targetReality;
    }
    const idx = REALITY_CYCLE.indexOf(this.baseReality);
    return REALITY_CYCLE[(idx + 1) % REALITY_CYCLE.length];
  }

  public getCycleProgress(): number {
    if (this.zigzagTransition) return 1;
    if (!this.autoCycleEnabled) return 0;
    return Math.max(0, Math.min(1, this.cycleTimerSec / ZIGZAG_CYCLE_INTERVAL_SEC));
  }

  private getEffectiveBaseForMode(mode: ExperienceConfig['mode']): RealityId {
    if (mode === 'reality-a') return 'classic';
    if (mode === 'reality-b') return 'diet';
    if (mode === 'reality-c') return 'zero';
    return this.baseReality;
  }

  private syncCompositorRealityTextures(modeOverride?: ExperienceConfig['mode']): void {
    const mode = modeOverride ?? this.config.mode;
    const base = this.getEffectiveBaseForMode(mode);
    const portal = this.getPortalReality();

    this.transitionChoreographer.setRealityPair(base, portal);
    if (!this.compositor) return;

    this.compositor.setHeroUiTextures(
      this.pendingUiTextures[base] ?? null,
      this.pendingUiTextures[portal] ?? null
    );
    for (let i = 0; i < 3; i++) {
      const s = this.pendingBrushSlots[i];
      this.compositor.setHeroBrushSlotState(
        i as 0 | 1 | 2,
        s.textures[base] ?? null,
        s.textures[portal] ?? null,
        s.rectUv,
        s.rows,
        s.head,
        s.tail
      );
    }
  }

  private applyConfigToCompositor(): void {
    if (!this.compositor) return;
    this.compositor.setMode(this.config.mode);
    this.compositor.setMixRatio(this.config.mixRatio);
    this.compositor.setSplitPosition(this.config.splitPosition);
    this.compositor.setFeather(this.config.feather);
    this.compositor.setOrganicScale(this.config.organicScale);
    if (this.config.compositorConfig) {
      this.compositor.setConfig(this.config.compositorConfig);
    }
    this.compositor.setHeroUiEnabled(this.pendingUiEnabled);
    this.compositor.setHeroBoilRate(this.pendingBoilRate);
    this.compositor.setIntroBlackBase(this.introBlackBase);
    this.syncCompositorRealityTextures();
  }

  public setConfig(newConfig: Partial<ExperienceConfig>): void {
    const oldTier = this.config.textureTier;
    this.config = { ...this.config, ...newConfig };

    if (newConfig.exposure !== undefined) {
      this.renderer.toneMappingExposure = newConfig.exposure;
    }

    if (newConfig.autoRotate !== undefined) {
      this.motionController.setAutoRotate(newConfig.autoRotate);
    }

    if (newConfig.autoRotateSpeed !== undefined) {
      this.motionController.setAutoRotateSpeed(newConfig.autoRotateSpeed);
    }

    if (newConfig.textureTier !== undefined && newConfig.textureTier !== oldTier) {
      this.changeTextureTier(newConfig.textureTier);
    }

    if (newConfig.fluidConfig && this.fluidSimulation) {
      this.fluidSimulation.setConfig(newConfig.fluidConfig);
    }

    if (newConfig.compositorConfig && this.compositor) {
      this.compositor.setConfig(newConfig.compositorConfig);
    }

    if (newConfig.scribblesEnabled !== undefined && this.scribbleSystem) {
      this.scribbleSystem.setEnabled(newConfig.scribblesEnabled);
    }

    if (newConfig.cameraLocked !== undefined) {
      this.applyCameraLock();
    }

    this.applyConfigToCompositor();
    this.shadowNeedsUpdate = true;
  }

  private applyCameraLock(): void {
    const locked = this.config.cameraLocked ?? true;
    this.controls.enabled = !locked;
    this.controls.enableRotate = !locked;
    this.controls.enableZoom = !locked;
    this.controls.enablePan = !locked;
    // Allow page scroll on touch when 3D orbit is locked; restore 'none' when unlocked in debug mode
    this.renderer.domElement.style.touchAction = locked ? 'pan-y' : 'none';
  }

  private changeTextureTier(tier: TextureTier): void {
    if (!this.realityA || !this.realityB || !this.realityC) return;
    const texturesA = this.assetManager.loadProductTextures('classic', tier);
    const texturesB = this.assetManager.loadProductTextures('diet', tier);
    const texturesC = this.assetManager.loadProductTextures('zero', tier);
    this.realityA.updateMaterialTextures(texturesA);
    this.realityB.updateMaterialTextures(texturesB);
    this.realityC.updateMaterialTextures(texturesC);
    this.shadowNeedsUpdate = true;
  }

  public resetCamera(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const pose = getResponsiveCameraPose(width, height);
    this.camera.position.copy(pose.position);
    this.camera.lookAt(pose.target);
    this.controls.target.copy(pose.target);
    this.controls.update();
    this.shadowNeedsUpdate = true;
  }

  public setHeroUiTextures(textures: Partial<Record<RealityId, THREE.Texture | null>>): void {
    this.pendingUiTextures = { ...textures };
    this.syncCompositorRealityTextures();
  }

  public setHeroUiEnabled(enabled: boolean): void {
    this.pendingUiEnabled = enabled;
    this.compositor?.setHeroUiEnabled(enabled);
  }

  public setHeroBoilRate(rate: number): void {
    this.pendingBoilRate = rate;
    this.compositor?.setHeroBoilRate(rate);
  }

  public setHeroBrushSlotState(
    slot: 0 | 1 | 2,
    textures: Partial<Record<RealityId, THREE.Texture | null>>,
    rectUv?: readonly [number, number, number, number],
    rows?: number,
    head?: number,
    tail?: number
  ): void {
    const cur = this.pendingBrushSlots[slot];
    cur.textures = { ...textures };
    if (rectUv) cur.rectUv = rectUv;
    if (rows !== undefined) cur.rows = rows;
    if (head !== undefined) cur.head = head;
    if (tail !== undefined) cur.tail = tail;
    const base = this.getEffectiveBaseForMode(this.config.mode);
    const portal = this.getPortalReality();
    this.compositor?.setHeroBrushSlotState(
      slot,
      cur.textures[base] ?? null,
      cur.textures[portal] ?? null,
      rectUv,
      rows,
      head,
      tail
    );
  }

  public getBaseReality(): RealityId {
    return this.baseReality;
  }

  public onBaseRealityChange(callback: (reality: RealityId) => void): () => void {
    this.baseRealityListeners.push(callback);
    return () => {
      this.baseRealityListeners = this.baseRealityListeners.filter((cb) => cb !== callback);
    };
  }

  public setAutoCycleEnabled(enabled: boolean): void {
    this.autoCycleEnabled = enabled;
    if (!enabled) {
      this.cycleTimerSec = 0;
    }
  }

  public setIntroBlackBase(active: boolean): void {
    this.introBlackBase = active;
    this.compositor?.setIntroBlackBase(active);
    if (active) {
      this.fluidSimulation?.clearFields();
      this.cycleTimerSec = 0;
    }
  }

  public isIntroActive(): boolean {
    return this.introBlackBase;
  }

  public onReady(callback: () => void): () => void {
    if (this.isReady) {
      callback();
      return () => {};
    }
    this.readyListeners.push(callback);
    return () => {
      this.readyListeners = this.readyListeners.filter((cb) => cb !== callback);
    };
  }

  public onIntroComplete(callback: () => void): () => void {
    this.introCompleteListeners.push(callback);
    return () => {
      this.introCompleteListeners = this.introCompleteListeners.filter((cb) => cb !== callback);
    };
  }

  public triggerIntroReveal(): boolean {
    if (this.isDestroyed || !this.isReady || !this.introBlackBase) return false;
    if (this.zigzagTransition) return false;

    this.fluidSimulation?.clearFields();
    this.cycleTimerSec = 0;
    this.zigzagTransition = {
      targetReality: 'classic',
      elapsedSec: 0,
      prevX: ZIGZAG_WAYPOINTS[0][0],
      prevY: ZIGZAG_WAYPOINTS[0][1],
      edgeFillIndex: 0,
      isIntro: true,
    };
    this.syncCompositorRealityTextures();
    this.shadowNeedsUpdate = true;
    return true;
  }

  /**
   * Launches the sweeping 3-step top-to-bottom zigzag fluid transition into the
   * next reality in the cycle (or an explicit target if specified), then atomically
   * hands off the base scene with zero visual flash.
   */
  public triggerCyclicTransition(targetReality?: RealityId): boolean {
    if (this.isDestroyed || !this.isReady) return false;
    if (this.zigzagTransition) return false;

    const currentIdx = REALITY_CYCLE.indexOf(this.baseReality);
    const nextReality =
      targetReality ?? REALITY_CYCLE[(currentIdx + 1) % REALITY_CYCLE.length];
    if (nextReality === this.baseReality) return false;

    this.cycleTimerSec = 0;
    this.zigzagTransition = {
      targetReality: nextReality,
      elapsedSec: 0,
      prevX: ZIGZAG_WAYPOINTS[0][0],
      prevY: ZIGZAG_WAYPOINTS[0][1],
      edgeFillIndex: 0,
    };
    this.syncCompositorRealityTextures();
    this.shadowNeedsUpdate = true;
    this.scribbleSystem?.notifyBurst(0.5, 0.72);
    return true;
  }

  private sampleZigzagPoint(tNorm: number): readonly [number, number] {
    const segCount = ZIGZAG_WAYPOINTS.length - 1;
    const scaled = Math.max(0, Math.min(1, tNorm)) * segCount;
    const segIdx = Math.min(segCount - 1, Math.floor(scaled));
    const localT = scaled - segIdx;
    const [x0, y0] = ZIGZAG_WAYPOINTS[segIdx];
    const [x1, y1] = ZIGZAG_WAYPOINTS[segIdx + 1];
    return [x0 + (x1 - x0) * localT, y0 + (y1 - y0) * localT];
  }

  private updateCyclicTransition(deltaSec: number, mode: ExperienceConfig['mode']): void {
    if (!this.isReady || mode !== 'fluid-composite') return;

    if (!this.zigzagTransition) {
      if (this.introBlackBase) return;
      if (this.autoCycleEnabled) {
        this.cycleTimerSec += deltaSec;
        if (this.cycleTimerSec >= ZIGZAG_CYCLE_INTERVAL_SEC) {
          this.triggerCyclicTransition();
        }
      }
      return;
    }

    const anim = this.zigzagTransition;
    anim.elapsedSec += deltaSec;

    if (anim.elapsedSec <= ZIGZAG_SWEEP_DURATION_SEC && this.fluidSimulation) {
      const progress = anim.elapsedSec / ZIGZAG_SWEEP_DURATION_SEC;
      const [curX, curY] = this.sampleZigzagPoint(progress);
      const dx = curX - anim.prevX;
      const dy = curY - anim.prevY;
      anim.prevX = curX;
      anim.prevY = curY;

      // Dense, wide overlapping splats along edge-to-edge 3-step zigzag (static trail: no shrinkage)
      const subSteps = 4;
      const splatRadius = 0.036;
      const splatColor = new THREE.Color(2.2, 2.2, 2.2);
      for (let s = 1; s <= subSteps; s++) {
        const f = s / subSteps;
        const px = curX - dx * (1 - f);
        const py = curY - dy * (1 - f);
        this.fluidSimulation.addSplat(px, py, dx * 260.0, dy * 260.0, splatColor, splatRadius);
      }
    }

    // Swell actual physical fluid into all corners/edges so 100% of the screen fills with zero gaps
    if (anim.elapsedSec >= ZIGZAG_FILL_START_SEC && this.fluidSimulation) {
      const fillT = Math.min(
        1,
        (anim.elapsedSec - ZIGZAG_FILL_START_SEC) /
          Math.max(0.05, ZIGZAG_HANDOFF_SEC - ZIGZAG_FILL_START_SEC - 0.08)
      );
      const targetIdx = Math.ceil(fillT * ZIGZAG_EDGE_FILL_POINTS.length);
      const edgeColor = new THREE.Color(2.6, 2.6, 2.6);
      while (anim.edgeFillIndex < targetIdx && anim.edgeFillIndex < ZIGZAG_EDGE_FILL_POINTS.length) {
        const [ex, ey] = ZIGZAG_EDGE_FILL_POINTS[anim.edgeFillIndex];
        this.fluidSimulation.addSplat(ex, ey, (0.5 - ex) * 18.0, (0.5 - ey) * 18.0, edgeColor, 0.14);
        anim.edgeFillIndex++;
      }
    }

    if (anim.elapsedSec >= ZIGZAG_HANDOFF_SEC) {
      if (anim.isIntro) {
        this.introBlackBase = false;
        this.compositor?.setIntroBlackBase(false);
        this.zigzagTransition = null;
        this.fluidSimulation?.clearFields();
        this.transitionChoreographer.reset();
        this.cycleTimerSec = 0;
        for (const cb of this.introCompleteListeners) {
          cb();
        }
        return;
      }

      // Atomic handoff: 100% of screen is already covered by physical fluid of targetReality
      this.baseReality = anim.targetReality;
      this.zigzagTransition = null;
      this.compositor?.setCycleFill(0.0);
      this.fluidSimulation?.clearFields();
      this.transitionChoreographer.reset();
      this.syncCompositorRealityTextures();
      this.shadowNeedsUpdate = true;
      this.cycleTimerSec = 0;

      for (const cb of this.baseRealityListeners) {
        cb(this.baseReality);
      }
    }
  }

  public getTransitionState(): TransitionState {
    return this.transitionChoreographer.getState();
  }

  public onTransitionChange(callback: (state: TransitionState) => void): () => void {
    return this.transitionChoreographer.onTransitionChange(callback);
  }

  public resetTransition(): void {
    this.transitionChoreographer.reset();
  }

  public triggerScribble(motifId?: ScribbleMotifId, socketId?: ScribbleSocketId): boolean {
    if (!this.scribbleSystem) return false;
    return this.scribbleSystem.triggerScribble(motifId, socketId);
  }

  private handleResize = (): void => {
    if (this.isDestroyed || !this.container) return;
    this.cachedContainerRect = this.container.getBoundingClientRect();
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.config.cameraLocked) {
      const pose = getResponsiveCameraPose(width, height);
      this.camera.position.copy(pose.position);
      this.controls.target.copy(pose.target);
      this.controls.update();
    }

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(dpr);

    if (this.atmosphereSystem) {
      this.atmosphereSystem.setPixelRatio(dpr);
    }

    if (this.fluidSimulation) {
      this.fluidSimulation.resize(width, height);
    }

    if (this.compositor) {
      this.compositor.setSize(width, height, dpr);
      if (this.fluidSimulation) {
        this.compositor.setFluidTextures(
          this.fluidSimulation.getDensityTexture(),
          this.fluidSimulation.getVelocityTexture(),
          this.fluidSimulation.getPressureTexture(),
          this.fluidSimulation.getDivergenceTexture()
        );
      }
    }
  };

  private startLoop(): void {
    const animate = (currentTime: number) => {
      if (this.isDestroyed) return;
      this.animationFrameId = requestAnimationFrame(animate);

      const delta = currentTime - this.lastTime;
      this.lastTime = currentTime;
      this.frameCount++;
      this.fpsAccumulator += 1000 / (delta || 16.6);

      // Delta in seconds, clamped to avoid jumps if browser tab was backgrounded or delayed
      const deltaSec = Math.min(Math.max(delta * 0.001, 0.0), 0.1);

      // Shared Motion Controller: updates product floating, tilt, and continuous rotation
      // Guarantees identical product transforms across all three realities and delta-time invariance across 60, 120, 144 Hz
      let transformChanged = false;
      if (this.realityA && this.realityB && this.realityC) {
        transformChanged = this.motionController.update(deltaSec);
        this.motionController.applyTransforms(
          this.realityA.canMesh,
          this.realityB.canMesh,
          this.realityC.canMesh
        );
      }

      const controlsMoved = !(this.config.cameraLocked ?? true) && this.controls.update();
      if (controlsMoved) {
        this.shadowNeedsUpdate = true;
      }

      const shouldUpdateShadows = transformChanged || this.shadowNeedsUpdate;

      const currentMode = this.config.mode;
      const isSingleRealityMode =
        currentMode === 'reality-a' ||
        currentMode === 'reality-b' ||
        currentMode === 'reality-c';
      this.elapsedSec += deltaSec;

      // Update sparse tri-reality scribble accents around the can silhouette
      if (this.scribbleSystem && this.realityA) {
        this.scribbleSystem.update(deltaSec, this.camera, this.realityA.canMesh, currentMode);
      }

      // Update tri-reality background atmosphere, props, and animated studio sweeps
      if (this.atmosphereSystem) {
        this.atmosphereSystem.update(deltaSec, currentMode);
      }
      if (this.realityA && this.realityB && this.realityC) {
        updateStudioAtmosphere(this.realityA.cyclorama, this.realityA.causticGlow, this.elapsedSec);
        updateStudioAtmosphere(this.realityB.cyclorama, this.realityB.causticGlow, this.elapsedSec);
        updateStudioAtmosphere(this.realityC.cyclorama, this.realityC.causticGlow, this.elapsedSec);
        this.realityA.wetFloor.updateTime(this.elapsedSec);
        this.realityB.wetFloor.updateTime(this.elapsedSec);
        this.realityC.wetFloor.updateTime(this.elapsedSec);
      }

      // Advance 10-second autonomous cyclic 3-step zigzag portal transition
      this.updateCyclicTransition(deltaSec, currentMode);

      // Step GPU Fluid Simulation (hold densityDissipation = 1.0 during zigzag so trail stays static & never shrinks)
      if (
        this.fluidSimulation &&
        !isSingleRealityMode &&
        !(this.introBlackBase && !this.zigzagTransition)
      ) {
        const dissipationOverride = this.zigzagTransition ? 1.0 : undefined;
        this.fluidSimulation.step(Math.min(delta * 0.001, 0.033), dissipationOverride);
      }

      // Update deterministic transition choreography state and hysteresis
      this.transitionChoreographer.update(
        deltaSec,
        this.fluidSimulation?.getConfig().densityDissipation ?? 0.97
      );

      const baseObj = this.getRealityScene(this.getEffectiveBaseForMode(currentMode));
      const portalObj = this.getRealityScene(this.getPortalReality());

      if (this.isReady && baseObj && portalObj && this.compositor) {
        // Reset renderer calls count for per-frame metric tracking
        this.renderer.info.reset();

        let callsA = 0;
        let callsB = 0;

        if (shouldUpdateShadows) {
          baseObj.scene.updateMatrixWorld();
          if (!isSingleRealityMode) {
            portalObj.scene.updateMatrixWorld();
          }
        }

        if (isSingleRealityMode) {
          if (shouldUpdateShadows) {
            this.renderer.shadowMap.needsUpdate = true;
          }
          this.renderer.setRenderTarget(this.compositor.targetA);
          this.renderer.render(baseObj.scene, this.camera);
          callsA = this.renderer.info.render.calls;
          callsB = 0;
        } else {
          // 1. Base Pass: Render active Base Reality into Target A
          if (shouldUpdateShadows) {
            this.renderer.shadowMap.needsUpdate = true;
          }
          this.renderer.setRenderTarget(this.compositor.targetA);
          this.renderer.render(baseObj.scene, this.camera);
          callsA = this.renderer.info.render.calls;

          // 2. Portal Pass: Render active Portal Target Reality into Target B
          // Re-flag needsUpdate because Three.js WebGLShadowMap clears it after Base Pass
          if (shouldUpdateShadows) {
            this.renderer.shadowMap.needsUpdate = true;
          }
          this.renderer.setRenderTarget(this.compositor.targetB);
          this.renderer.render(portalObj.scene, this.camera);
          callsB = this.renderer.info.render.calls - callsA;
        }

        if (shouldUpdateShadows) {
          this.shadowNeedsUpdate = false;
        }

        // Pass C: Fullscreen Compositor Render (Blits MSAA targets to screen)
        this.compositor.updateTime(currentTime * 0.001);
        this.compositor.render(this.renderer);
        const totalCalls = this.renderer.info.render.calls;
        const callsCompositor = totalCalls - (callsA + callsB);

        // Telemetry calculation every 60 frames (~1Hz update rate to prevent React render spikes)
        if (this.frameCount >= 60) {
          const avgFps = Math.round(this.fpsAccumulator / this.frameCount);
          const avgDelta = (1000 / avgFps).toFixed(1);
          this.frameCount = 0;
          this.fpsAccumulator = 0;

          const rtWidth = this.compositor.targetA.width;
          const rtHeight = this.compositor.targetA.height;
          const fluidTele = this.fluidSimulation ? this.fluidSimulation.getTelemetry() : undefined;
          const fluidVram = fluidTele ? fluidTele.gpuMemoryEstMb : 0;

          this.latestTelemetry = {
            fps: avgFps,
            frameTimeMs: parseFloat(avgDelta),
            drawCallsTotal: totalCalls,
            drawCallsA: callsA,
            drawCallsB: callsB,
            drawCallsCompositor: callsCompositor,
            trianglesTotal: this.renderer.info.render.triangles,
            trianglesCan: this.canTriangles,
            geometriesCount: this.renderer.info.memory.geometries,
            texturesCount: this.renderer.info.memory.textures,
            estimatedVramMb: Math.round(
              ((rtWidth * rtHeight * 8 * 2) / (1024 * 1024)) + 48 + fluidVram
            ),
            renderTargetResolution: `${rtWidth} × ${rtHeight}`,
            loadTimeMs: this.loadTimeMs,
            fluid: fluidTele,
            transition: this.transitionChoreographer.getState(),
            scribbles: this.scribbleSystem ? this.scribbleSystem.getTelemetry() : undefined,
          };

          if (this.onTelemetryUpdate) {
            this.onTelemetryUpdate(this.latestTelemetry);
          }
        }
      }
    };

    this.animationFrameId = requestAnimationFrame(animate);
  }

  public dispose(): void {
    this.isDestroyed = true;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('scroll', this.handleScrollOrLayoutChange);
    window.removeEventListener('blur', this.handleWindowBlur);

    const el = this.container;
    el.removeEventListener('pointermove', this.handlePointerMove);
    el.removeEventListener('pointerdown', this.handlePointerDown);
    el.removeEventListener('pointerenter', this.handlePointerEnter);
    el.removeEventListener('pointerleave', this.handlePointerLeave);
    window.removeEventListener('pointerup', this.handlePointerUp);

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }

    this.controls.dispose();

    if (this.fluidSimulation) {
      this.fluidSimulation.dispose();
      this.fluidSimulation = null;
    }

    if (this.realityA) {
      this.realityA.dispose();
      this.realityA = null;
    }

    if (this.realityB) {
      this.realityB.dispose();
      this.realityB = null;
    }

    if (this.realityC) {
      this.realityC.dispose();
      this.realityC = null;
    }

    if (this.compositor) {
      this.compositor.dispose();
      this.compositor = null;
    }

    if (this.scribbleSystem) {
      this.scribbleSystem.dispose();
      this.scribbleSystem = null;
    }

    if (this.atmosphereSystem) {
      this.atmosphereSystem.dispose();
      this.atmosphereSystem = null;
    }

    if (this.unsubscribeTransition) {
      this.unsubscribeTransition();
      this.unsubscribeTransition = undefined;
    }

    this.transitionChoreographer.dispose();

    if (this.envTextureA) {
      this.envTextureA.dispose();
      this.envTextureA = null;
    }

    if (this.envTextureB) {
      this.envTextureB.dispose();
      this.envTextureB = null;
    }

    if (this.envTextureC) {
      this.envTextureC.dispose();
      this.envTextureC = null;
    }

    if (this.assetManager) {
      this.assetManager.dispose();
    }

    this.renderer.dispose();
    if (this.container.contains(this.renderer.domElement)) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
