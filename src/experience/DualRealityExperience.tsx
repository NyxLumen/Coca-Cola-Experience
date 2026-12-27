import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { ExperienceEngine } from './ExperienceEngine';
import { resolveAdaptiveTextureTier } from './AssetManager';
import { DEFAULT_COMPOSITOR_CONFIG } from './Compositor';
import { HeroEditorialOverlay } from './HeroEditorialOverlay';
import { LoadingIntroOverlay } from './LoadingIntroOverlay';
import {
  REALITY_CYCLE,
  type CompositorMode,
  type ExperienceConfig,
  type ExperienceTelemetry,
  type RealityId,
  type TextureTier,
} from './types';
import './DualRealityExperience.css';

interface DualRealityExperienceProps {
  debugMode?: boolean;
  onBackToViewer?: () => void;
  onBackToPhase0?: () => void;
}

export function DualRealityExperience({
  debugMode = false,
  onBackToViewer,
  onBackToPhase0,
}: DualRealityExperienceProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ExperienceEngine | null>(null);
  const [engineInstance, setEngineInstance] = useState<ExperienceEngine | null>(null);

  // Experience Configuration States
  const [mode, setMode] = useState<CompositorMode>('fluid-composite');
  const [mixRatio, setMixRatio] = useState<number>(0.5);
  const [splitPosition, setSplitPosition] = useState<number>(0.5);
  const [feather, setFeather] = useState<number>(0.05);
  const [organicScale, setOrganicScale] = useState<number>(4.0);
  const [textureTier, setTextureTier] = useState<TextureTier>(() => resolveAdaptiveTextureTier());
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [autoRotateSpeed, setAutoRotateSpeed] = useState<number>(0.55);
  const [exposure, setExposure] = useState<number>(1.05);

  // Fluid Simulation, Camera Lock & Scribble Accent Tunable States
  const [idleEnabled, setIdleEnabled] = useState<boolean>(true);
  const [scribblesEnabled, setScribblesEnabled] = useState<boolean>(true);
  const [cameraLocked, setCameraLocked] = useState<boolean>(true);
  const [velocityDissipation, setVelocityDissipation] = useState<number>(0.985);
  const [splatForce, setSplatForce] = useState<number>(4500.0);
  const [showHud, setShowHud] = useState<boolean>(debugMode);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);
  const [fluidCoverage, setFluidCoverage] = useState<number>(0);
  const [baseReality, setBaseReality] = useState<RealityId>('classic');
  const [activeBeat, setActiveBeat] = useState<0 | 1 | 2>(0);
  const [introPhase, setIntroPhase] = useState<'loading' | 'revealing' | 'done'>(
    debugMode ? 'done' : 'loading'
  );

  // Phase 2C Revised Compositor Tunables (Refraction Removed)
  const [chromaticAberration, setChromaticAberration] = useState<number>(DEFAULT_COMPOSITOR_CONFIG.chromaticAberration);
  const [densityThreshold, setDensityThreshold] = useState<number>(DEFAULT_COMPOSITOR_CONFIG.densityThreshold);
  const [densityFeather, setDensityFeather] = useState<number>(DEFAULT_COMPOSITOR_CONFIG.densityFeather);
  const [boundaryNoiseStrength, setBoundaryNoiseStrength] = useState<number>(DEFAULT_COMPOSITOR_CONFIG.boundaryNoiseStrength);

  // Telemetry HUD state
  const [telemetry, setTelemetry] = useState<ExperienceTelemetry>({
    fps: 0,
    frameTimeMs: 0,
    drawCallsTotal: 0,
    drawCallsA: 0,
    drawCallsB: 0,
    drawCallsCompositor: 0,
    trianglesTotal: 0,
    trianglesCan: 0,
    geometriesCount: 0,
    texturesCount: 0,
    estimatedVramMb: 0,
    renderTargetResolution: 'Loading...',
    loadTimeMs: 0,
  });

  // Store initial values in ref to avoid recreating engine
  const initialConfigRef = useRef<Partial<ExperienceConfig>>({
    mode,
    mixRatio,
    splitPosition,
    feather,
    organicScale,
    textureTier,
    autoRotate,
    autoRotateSpeed,
    cameraLocked,
    exposure,
    scribblesEnabled,
    fluidConfig: {
      idleEnabled,
      velocityDissipation,
      splatForce,
    },
    compositorConfig: {
      chromaticAberration,
      densityThreshold,
      densityFeather,
      boundaryNoiseStrength,
    },
  });

  // Initialize Experience Engine outside React's render loop
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new ExperienceEngine(
      container,
      initialConfigRef.current,
      (telemetryData) => {
        setTelemetry(telemetryData);
      }
    );

    const unsubscribeTransition = engine.onTransitionChange((state) => {
      setFluidCoverage(state.coverage);
    });
    const unsubscribeBaseReality = engine.onBaseRealityChange((reality) => {
      setBaseReality(reality);
      setActiveBeat(REALITY_CYCLE.indexOf(reality) as 0 | 1 | 2);
    });
    engine.setAutoCycleEnabled(!debugMode);

    let introTimer: number | null = null;
    let unsubReady = () => {};
    let unsubIntroDone = () => {};

    if (!debugMode) {
      const mountTime = performance.now();
      const MIN_INTRO_MS = 1400;
      engine.setIntroBlackBase(true);

      unsubIntroDone = engine.onIntroComplete(() => {
        setIntroPhase('done');
      });

      unsubReady = engine.onReady(() => {
        const elapsed = performance.now() - mountTime;
        const waitMs = Math.max(0, MIN_INTRO_MS - elapsed);
        introTimer = window.setTimeout(() => {
          setIntroPhase('revealing');
          engine.triggerIntroReveal();
        }, waitMs);
      });
    }

    engineRef.current = engine;
    setEngineInstance(engine);

    // Attach automation hook to window for test scripts & validation
    (window as unknown as { __DUAL_REALITY_ENGINE__: ExperienceEngine }).__DUAL_REALITY_ENGINE__ = engine;
    (window as unknown as {
      __SET_EXPERIENCE_STATE__: (state: Partial<ExperienceConfig>) => void;
      __INJECT_FLUID_SPLAT__: (x: number, y: number, dx: number, dy: number, color?: THREE.Color, radius?: number) => void;
    }).__SET_EXPERIENCE_STATE__ = (state: Partial<ExperienceConfig>) => {
      if (state.mode !== undefined) setMode(state.mode);
      if (state.mixRatio !== undefined) setMixRatio(state.mixRatio);
      if (state.splitPosition !== undefined) setSplitPosition(state.splitPosition);
      if (state.feather !== undefined) setFeather(state.feather);
      if (state.organicScale !== undefined) setOrganicScale(state.organicScale);
      if (state.textureTier !== undefined) setTextureTier(state.textureTier);
      if (state.autoRotate !== undefined) setAutoRotate(state.autoRotate);
      if (state.cameraLocked !== undefined) setCameraLocked(state.cameraLocked);
      if (state.exposure !== undefined) setExposure(state.exposure);
      if (state.scribblesEnabled !== undefined) setScribblesEnabled(state.scribblesEnabled);

      if (state.fluidConfig?.idleEnabled !== undefined) setIdleEnabled(state.fluidConfig.idleEnabled);
      if (state.fluidConfig?.velocityDissipation !== undefined) setVelocityDissipation(state.fluidConfig.velocityDissipation);
      if (state.fluidConfig?.splatForce !== undefined) setSplatForce(state.fluidConfig.splatForce);

      if (state.compositorConfig?.chromaticAberration !== undefined) setChromaticAberration(state.compositorConfig.chromaticAberration);
      if (state.compositorConfig?.densityThreshold !== undefined) setDensityThreshold(state.compositorConfig.densityThreshold);
      if (state.compositorConfig?.densityFeather !== undefined) setDensityFeather(state.compositorConfig.densityFeather);
      if (state.compositorConfig?.boundaryNoiseStrength !== undefined) setBoundaryNoiseStrength(state.compositorConfig.boundaryNoiseStrength);

      engine.setConfig(state);
    };

    (window as unknown as {
      __INJECT_FLUID_SPLAT__: (x: number, y: number, dx: number, dy: number, color?: THREE.Color, radius?: number) => void;
    }).__INJECT_FLUID_SPLAT__ = (x: number, y: number, dx: number, dy: number, color?: THREE.Color, radius?: number) => {
      if (engine.fluidSimulation) {
        engine.fluidSimulation.addSplat(x, y, dx, dy, color, radius);
      }
    };

    (window as unknown as {
      __INJECT_FLUID_SPLAT__: (x: number, y: number, dx: number, dy: number, color?: THREE.Color, radius?: number) => void;
      __GET_TRANSITION_STATE__: () => unknown;
      __TRIGGER_SCRIBBLE__: (motif?: string, socket?: string) => boolean;
    }).__GET_TRANSITION_STATE__ = () => engine.getTransitionState();

    (window as unknown as {
      __TRIGGER_SCRIBBLE__: (motif?: string, socket?: string) => boolean;
    }).__TRIGGER_SCRIBBLE__ = (motif?: string, socket?: string) =>
      engine.triggerScribble(
        motif as Parameters<ExperienceEngine['triggerScribble']>[0],
        socket as Parameters<ExperienceEngine['triggerScribble']>[1]
      );

    (window as unknown as {
      __TRIGGER_CYCLIC_TRANSITION__: (target?: RealityId) => boolean;
    }).__TRIGGER_CYCLIC_TRANSITION__ = (target?: RealityId) =>
      engine.triggerCyclicTransition(target);

    return () => {
      if (introTimer !== null) window.clearTimeout(introTimer);
      unsubReady();
      unsubIntroDone();
      unsubscribeTransition();
      unsubscribeBaseReality();
      engine.dispose();
      engineRef.current = null;
      setEngineInstance(null);
      delete (window as unknown as { __DUAL_REALITY_ENGINE__?: unknown }).__DUAL_REALITY_ENGINE__;
      delete (window as unknown as { __SET_EXPERIENCE_STATE__?: unknown }).__SET_EXPERIENCE_STATE__;
      delete (window as unknown as { __INJECT_FLUID_SPLAT__?: unknown }).__INJECT_FLUID_SPLAT__;
      delete (window as unknown as { __GET_TRANSITION_STATE__?: unknown }).__GET_TRANSITION_STATE__;
      delete (window as unknown as { __TRIGGER_SCRIBBLE__?: unknown }).__TRIGGER_SCRIBBLE__;
      delete (window as unknown as { __TRIGGER_CYCLIC_TRANSITION__?: unknown }).__TRIGGER_CYCLIC_TRANSITION__;
    };
  }, [debugMode]);

  // Sync state changes to engine
  const updateConfig = useCallback((patch: Partial<ExperienceConfig>) => {
    if (patch.mode !== undefined) setMode(patch.mode);
    if (patch.mixRatio !== undefined) setMixRatio(patch.mixRatio);
    if (patch.splitPosition !== undefined) setSplitPosition(patch.splitPosition);
    if (patch.feather !== undefined) setFeather(patch.feather);
    if (patch.organicScale !== undefined) setOrganicScale(patch.organicScale);
    if (patch.textureTier !== undefined) setTextureTier(patch.textureTier);
    if (patch.autoRotate !== undefined) setAutoRotate(patch.autoRotate);
    if (patch.cameraLocked !== undefined) setCameraLocked(patch.cameraLocked);
    if (patch.exposure !== undefined) setExposure(patch.exposure);
    if (patch.scribblesEnabled !== undefined) setScribblesEnabled(patch.scribblesEnabled);

    if (patch.fluidConfig) {
      if (patch.fluidConfig.idleEnabled !== undefined) setIdleEnabled(patch.fluidConfig.idleEnabled);
      if (patch.fluidConfig.velocityDissipation !== undefined) setVelocityDissipation(patch.fluidConfig.velocityDissipation);
      if (patch.fluidConfig.splatForce !== undefined) setSplatForce(patch.fluidConfig.splatForce);
    }

    if (patch.compositorConfig) {
      if (patch.compositorConfig.chromaticAberration !== undefined) setChromaticAberration(patch.compositorConfig.chromaticAberration);
      if (patch.compositorConfig.densityThreshold !== undefined) setDensityThreshold(patch.compositorConfig.densityThreshold);
      if (patch.compositorConfig.densityFeather !== undefined) setDensityFeather(patch.compositorConfig.densityFeather);
      if (patch.compositorConfig.boundaryNoiseStrength !== undefined) setBoundaryNoiseStrength(patch.compositorConfig.boundaryNoiseStrength);
    }

    if (engineRef.current) {
      engineRef.current.setConfig(patch);
    }
  }, []);

  const handleResetCamera = useCallback(() => {
    if (engineRef.current) {
      engineRef.current.resetCamera();
    }
  }, []);

  const toggleIdle = useCallback(() => {
    const nextVal = !idleEnabled;
    setIdleEnabled(nextVal);
    updateConfig({ fluidConfig: { idleEnabled: nextVal } });
  }, [idleEnabled, updateConfig]);

  const toggleScribbles = useCallback(() => {
    const nextVal = !scribblesEnabled;
    setScribblesEnabled(nextVal);
    updateConfig({ scribblesEnabled: nextVal });
  }, [scribblesEnabled, updateConfig]);

  const toggleCameraLock = useCallback(() => {
    const nextVal = !cameraLocked;
    setCameraLocked(nextVal);
    updateConfig({ cameraLocked: nextVal });
  }, [cameraLocked, updateConfig]);

  useEffect(() => {
    if (!debugMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setShowHud((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [debugMode]);

  const handleSelectBeat = useCallback(
    (beat: 0 | 1 | 2) => {
      if (mode !== 'fluid-composite') {
        updateConfig({ mode: 'fluid-composite' });
      }
      const targetReality = REALITY_CYCLE[beat];
      if (targetReality !== baseReality) {
        engineRef.current?.triggerCyclicTransition(targetReality);
      }
    },
    [baseReality, mode, updateConfig]
  );

  const handleTryMe = useCallback(() => {
    if (mode !== 'fluid-composite') {
      updateConfig({ mode: 'fluid-composite' });
    }
    engineRef.current?.triggerCyclicTransition();
  }, [mode, updateConfig]);

  // Reflect cyclic base reality + high manual fluid coverage so keyboard focus rings & accessibility match visible stage
  const nextCycleReality =
    REALITY_CYCLE[(REALITY_CYCLE.indexOf(baseReality) + 1) % REALITY_CYCLE.length];
  const effectiveDominantReality: RealityId =
    fluidCoverage >= 0.62 ? nextCycleReality : baseReality;

  return (
    <div className="dual-reality-container">
      {/* WebGL Canvas Mount */}
      <div ref={mountRef} className="webgl-canvas-container" />

      {/* Public Editorial Hero Overlay (hidden on /debug telemetry workspace) */}
      {!debugMode && (
        <HeroEditorialOverlay
          engine={engineInstance}
          dominantReality={effectiveDominantReality}
          activeBeat={activeBeat}
          onSelectBeat={handleSelectBeat}
          onTryMe={handleTryMe}
        />
      )}

      {/* Pure-Black Traced Coca-Cola Loading Intro (exits via zigzag fluid brush reveal) */}
      {!debugMode && introPhase !== 'done' && (
        <LoadingIntroOverlay phase={introPhase} />
      )}

      {/* Debug Menu Toggle (Rendered strictly on debug endpoint) */}
      {debugMode && (
        <button
          type="button"
          className="nav-button"
          onClick={() => setShowHud((prev) => !prev)}
          title="Toggle Debug Menu (H)"
          style={{
            position: 'fixed',
            top: '1.15rem',
            right: '1.25rem',
            zIndex: 100,
            opacity: showHud ? 1 : 0.65,
            backdropFilter: 'blur(8px)',
          }}
        >
          {showHud ? 'Hide Debug (H)' : 'Show Debug (H)'}
        </button>
      )}

      {debugMode && showHud && (
        <>
          {/* Header Bar */}
          <header className="experience-header">
        <div className="experience-title-group">
          <span className="brand-eyebrow">Coca-Cola Continuous Experience</span>
          <h1 className="experience-title">Clean Fluid-Driven Compositor</h1>
        </div>

        <div className="header-actions">
          {onBackToViewer && (
            <button className="nav-button" onClick={onBackToViewer}>
              ← Phase 1.3 Asset Viewer
            </button>
          )}
          {onBackToPhase0 && (
            <button className="nav-button" onClick={onBackToPhase0}>
              Phase 0 Concept
            </button>
          )}
          <span className="phase-pill">Phase 2C Revised</span>
        </div>
      </header>

      {/* Telemetry HUD Panel */}
      <aside className="experience-telemetry-hud">
        <div className="telemetry-row">
          <span>Target Res:</span>
          <span className="telemetry-val">{telemetry.renderTargetResolution}</span>
        </div>
        <div className="telemetry-row">
          <span>FPS / Delta:</span>
          <span className={`telemetry-val ${telemetry.fps >= 55 ? 'fps-good' : ''}`}>
            {telemetry.fps} fps ({telemetry.frameTimeMs} ms)
          </span>
        </div>
        <div className="telemetry-row">
          <span>Draw Calls (A/B/Q):</span>
          <span className="telemetry-val">
            {telemetry.drawCallsA} + {telemetry.drawCallsB} + {telemetry.drawCallsCompositor} = {telemetry.drawCallsTotal}
          </span>
        </div>
        <div className="telemetry-row">
          <span>Triangles (Can):</span>
          <span className="telemetry-val">{telemetry.trianglesCan.toLocaleString()}</span>
        </div>
        {telemetry.fluid && (
          <>
            <div className="telemetry-row">
              <span>Fluid Grid:</span>
              <span className="telemetry-val fluid-stat">
                {telemetry.fluid.simWidth}×{telemetry.fluid.simHeight} / {telemetry.fluid.dyeWidth}×{telemetry.fluid.dyeHeight}
              </span>
            </div>
            <div className="telemetry-row">
              <span>Chroma Fringe:</span>
              <span className="telemetry-val fluid-stat">
                {(chromaticAberration * 1000).toFixed(1)}‰
              </span>
            </div>
          </>
        )}
        {telemetry.transition && mode === 'fluid-composite' && (
          <div className="telemetry-row">
            <span>Transition:</span>
            <span className="telemetry-val" style={{ color: '#ff4d4d', fontWeight: 600 }}>
              {telemetry.transition.phase} ({(telemetry.transition.coverage * 100).toFixed(0)}%)
            </span>
          </div>
        )}
        {telemetry.scribbles && (
          <div className="telemetry-row">
            <span>Scribbles:</span>
            <span className="telemetry-val">
              {telemetry.scribbles.enabled
                ? `${telemetry.scribbles.activeCount} active (${telemetry.scribbles.lastMotif ?? 'ready'})`
                : 'Off'}
            </span>
          </div>
        )}
        <div className="telemetry-row">
          <span>Total VRAM:</span>
          <span className="telemetry-val">~{telemetry.estimatedVramMb} MB</span>
        </div>
      </aside>

      {/* Floating Control Panel */}
      <nav className="experience-control-panel">
        <div className="mode-selector-group">
          <div className="mode-section-label">Primary Presentation & Baseline Modes</div>
          <div className="mode-selector">
            <button
              className={`mode-btn ${mode === 'fluid-composite' ? 'fluid-active' : ''}`}
              onClick={() => updateConfig({ mode: 'fluid-composite' })}
            >
              🌊 Fluid Liquid Reveal (Clean)
            </button>
            <button
              className={`mode-btn ${mode === 'reality-a' ? 'active' : ''}`}
              onClick={() => updateConfig({ mode: 'reality-a' })}
            >
              100% Reality A (Original)
            </button>
            <button
              className={`mode-btn ${mode === 'reality-b' ? 'diet-active' : ''}`}
              onClick={() => updateConfig({ mode: 'reality-b' })}
            >
              100% Reality B (Diet)
            </button>
            <button
              className={`mode-btn ${mode === 'reality-c' ? 'active' : ''}`}
              onClick={() => updateConfig({ mode: 'reality-c' })}
            >
              100% Reality C (Zero)
            </button>
            <button
              className={`mode-btn ${mode === 'side-by-side' ? 'active' : ''}`}
              onClick={() => updateConfig({ mode: 'side-by-side' })}
            >
              Side-by-Side Split
            </button>
            <button
              className={`mode-btn ${mode === 'composite' ? 'active' : ''}`}
              onClick={() => updateConfig({ mode: 'composite' })}
            >
              Static Slider
            </button>
          </div>
        </div>

        {showDiagnostics && (
          <>
            <div className="mode-selector-group">
              <div className="mode-section-label">Phase 2C Optical & Compositor Diagnostics</div>
              <div className="mode-selector">
                <button
                  className={`mode-btn ${mode === 'debug-reveal-mask' ? 'active' : ''}`}
                  onClick={() => updateConfig({ mode: 'debug-reveal-mask' })}
                >
                  Reveal Mask
                </button>
                <button
                  className={`mode-btn ${mode === 'debug-transition-boundary' ? 'active' : ''}`}
                  onClick={() => updateConfig({ mode: 'debug-transition-boundary' })}
                >
                  Boundary Zone
                </button>
                <button
                  className={`mode-btn ${mode === 'debug-chromatic-aberration' ? 'active' : ''}`}
                  onClick={() => updateConfig({ mode: 'debug-chromatic-aberration' })}
                >
                  Chromatic Aberration
                </button>
                <button
                  className={`mode-btn ${mode === 'debug-density-threshold' ? 'active' : ''}`}
                  onClick={() => updateConfig({ mode: 'debug-density-threshold' })}
                >
                  Density Threshold
                </button>
              </div>
            </div>

            <div className="mode-selector-group">
              <div className="mode-section-label">Phase 2B Navier-Stokes Fluid Diagnostics</div>
              <div className="mode-selector">
                <button
                  className={`mode-btn ${mode === 'fluid-velocity-magnitude' ? 'fluid-active' : ''}`}
                  onClick={() => updateConfig({ mode: 'fluid-velocity-magnitude' })}
                >
                  Velocity Speed
                </button>
                <button
                  className={`mode-btn ${mode === 'fluid-velocity' ? 'fluid-active' : ''}`}
                  onClick={() => updateConfig({ mode: 'fluid-velocity' })}
                >
                  Velocity Vectors
                </button>
                <button
                  className={`mode-btn ${mode === 'fluid-density' ? 'fluid-active' : ''}`}
                  onClick={() => updateConfig({ mode: 'fluid-density' })}
                >
                  Density Field
                </button>
                <button
                  className={`mode-btn ${mode === 'fluid-divergence' ? 'fluid-active' : ''}`}
                  onClick={() => updateConfig({ mode: 'fluid-divergence' })}
                >
                  Divergence
                </button>
                <button
                  className={`mode-btn ${mode === 'fluid-pressure' ? 'fluid-active' : ''}`}
                  onClick={() => updateConfig({ mode: 'fluid-pressure' })}
                >
                  Pressure
                </button>
              </div>
            </div>
          </>
        )}

        {/* Secondary Row: Quick Actions & Toggles */}
        <div className="control-row">
          <div className="secondary-actions">
            <button
              className={`action-btn ${idleEnabled ? 'active-blue' : ''}`}
              onClick={toggleIdle}
            >
              {idleEnabled ? 'Idle Wake: ON' : 'Idle Wake: OFF'}
            </button>
            <button
              className={`action-btn ${scribblesEnabled ? 'active' : ''}`}
              onClick={toggleScribbles}
            >
              {scribblesEnabled ? 'Scribbles: ON' : 'Scribbles: OFF'}
            </button>
            <button
              className={`action-btn ${autoRotate ? 'active' : ''}`}
              onClick={() => updateConfig({ autoRotate: !autoRotate })}
            >
              {autoRotate ? 'Pause Rotation' : 'Auto-Rotate'}
            </button>
            <div className="slider-group" style={{ marginLeft: '4px' }}>
              <label className="slider-label">Rot Speed</label>
              <input
                type="range"
                min="0.05"
                max="2.50"
                step="0.05"
                value={autoRotateSpeed}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setAutoRotateSpeed(val);
                  updateConfig({ autoRotateSpeed: val });
                }}
                className="slider-input"
              />
              <span className="slider-val">{autoRotateSpeed.toFixed(2)}</span>
            </div>
            <button
              className={`action-btn ${cameraLocked ? 'active' : 'active-blue'}`}
              onClick={toggleCameraLock}
              title="Lock or unlock mouse/touch 3D camera orbit & zoom"
            >
              {cameraLocked ? '3D Lock: ON' : '3D Lock: OFF'}
            </button>
            <button className="action-btn" onClick={handleResetCamera}>
              Reset Camera
            </button>
            <select
              className="action-btn"
              value={textureTier}
              onChange={(e) => updateConfig({ textureTier: e.target.value as TextureTier })}
              style={{ background: '#1e293b' }}
            >
              <option value="4k">4K Master</option>
              <option value="2k">2K Production</option>
              <option value="1k">1K Mobile</option>
            </select>
            <button
              className={`action-btn ${showDiagnostics ? 'active' : ''}`}
              onClick={() => setShowDiagnostics((prev) => !prev)}
            >
              {showDiagnostics ? 'Diagnostics ▴' : 'Diagnostics ▾'}
            </button>
          </div>

          {/* Contextual Sliders for Phase 2C Revised */}
          {mode === 'fluid-composite' ? (
            <>
              <div className="slider-group">
                <label className="slider-label">Threshold</label>
                <input
                  type="range"
                  min="0.04"
                  max="0.45"
                  step="0.01"
                  value={densityThreshold}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setDensityThreshold(val);
                    updateConfig({ compositorConfig: { densityThreshold: val } });
                  }}
                  className="slider-input"
                />
                <span className="slider-val">{densityThreshold.toFixed(2)}</span>
              </div>
              <div className="slider-group">
                <label className="slider-label">Feather</label>
                <input
                  type="range"
                  min="0.05"
                  max="0.45"
                  step="0.01"
                  value={densityFeather}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setDensityFeather(val);
                    updateConfig({ compositorConfig: { densityFeather: val } });
                  }}
                  className="slider-input"
                />
                <span className="slider-val">{densityFeather.toFixed(2)}</span>
              </div>
              <div className="slider-group">
                <label className="slider-label">Chroma</label>
                <input
                  type="range"
                  min="0.0"
                  max="0.02"
                  step="0.001"
                  value={chromaticAberration}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setChromaticAberration(val);
                    updateConfig({ compositorConfig: { chromaticAberration: val } });
                  }}
                  className="slider-input"
                />
                <span className="slider-val">{(chromaticAberration * 1000).toFixed(1)}‰</span>
              </div>
              <div className="slider-group">
                <label className="slider-label">Inertia</label>
                <input
                  type="range"
                  min="0.9"
                  max="0.998"
                  step="0.001"
                  value={velocityDissipation}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setVelocityDissipation(val);
                    updateConfig({ fluidConfig: { velocityDissipation: val } });
                  }}
                  className="slider-input"
                />
                <span className="slider-val">{velocityDissipation.toFixed(3)}</span>
              </div>
            </>
          ) : mode === 'side-by-side' ? (
            <div className="slider-group">
              <label className="slider-label">Split Position</label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.005"
                value={splitPosition}
                onChange={(e) => updateConfig({ splitPosition: parseFloat(e.target.value) })}
                className="slider-input"
              />
              <span className="slider-val">{(splitPosition * 100).toFixed(0)}%</span>
            </div>
          ) : mode === 'composite' || mode === 'organic-mask' ? (
            <div className="slider-group">
              <label className="slider-label">Mix Ratio</label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.005"
                value={mixRatio}
                onChange={(e) => updateConfig({ mixRatio: parseFloat(e.target.value) })}
                className="slider-input"
              />
              <span className="slider-val">{(mixRatio * 100).toFixed(0)}%</span>
            </div>
          ) : null}
        </div>
      </nav>
        </>
      )}
    </div>
  );
}
