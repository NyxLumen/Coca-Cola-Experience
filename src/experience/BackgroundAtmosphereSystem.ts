import * as THREE from 'three';
import type { CompositorMode, RealityId } from './types';

interface WavePaletteSpec {
  deepShadow: THREE.Vector3;
  midSilk: THREE.Vector3;
  richLit: THREE.Vector3;
  crestGlow: THREE.Vector3;
  specPow: number;
  crestScale: number;
  crestHaloWeight: number;
  floorMin: number;
}

const WAVE_PALETTES: Record<RealityId, WavePaletteSpec> = {
  classic: {
    deepShadow: new THREE.Vector3(0.12, 0.002, 0.008),
    midSilk: new THREE.Vector3(0.49, 0.010, 0.032),
    richLit: new THREE.Vector3(0.77, 0.024, 0.056),
    crestGlow: new THREE.Vector3(0.95, 0.072, 0.095),
    specPow: 18.0,
    crestScale: 0.65,
    crestHaloWeight: 0.35,
    floorMin: 0.62,
  },
  diet: {
    deepShadow: new THREE.Vector3(0.45, 0.47, 0.495),
    midSilk: new THREE.Vector3(0.65, 0.67, 0.695),
    richLit: new THREE.Vector3(0.79, 0.805, 0.825),
    crestGlow: new THREE.Vector3(0.89, 0.90, 0.915),
    specPow: 24.0,
    crestScale: 0.20,
    crestHaloWeight: 0.16,
    floorMin: 0.88,
  },
  zero: {
    deepShadow: new THREE.Vector3(0.012, 0.010, 0.011),
    midSilk: new THREE.Vector3(0.030, 0.026, 0.028),
    richLit: new THREE.Vector3(0.056, 0.048, 0.050),
    crestGlow: new THREE.Vector3(0.46, 0.022, 0.036),
    specPow: 24.0,
    crestScale: 0.48,
    crestHaloWeight: 0.28,
    floorMin: 0.56,
  },
};

const WAVE_GROUP_LABELS: Record<RealityId, { group: string; prefix: string }> = {
  classic: { group: 'SilkWaveBackdrop_RealityA', prefix: 'SilkWaveA' },
  diet: { group: 'PlatinumWaveBackdrop_RealityB', prefix: 'PlatinumWaveB' },
  zero: { group: 'ObsidianWaveBackdrop_RealityC', prefix: 'ObsidianWaveC' },
};

interface WaveFoldSpec {
  zBase: number;
  baseY: number;
  riseSpan: number;
  slopeCurve: number;
  slopeOffset: number;
  foldHeight: number;
  crestBulgeZ: number;
  backDropZ: number;
  backDropY: number;
  layerDepthGain: number;
  motionAmpY: number;
  motionAmpZ: number;
  motionPhase: number;
}

/**
 * Shared sculptural backdrop fold geometry used identically across Reality A and
 * Reality B for seamless 1:1 lock in split and fluid-portal transitions.
 *
 * Designed after editorial studio drapery: left side stays low and calm to keep the
 * upper-left halo spacious, while two taut curved folds fan diagonally upward on the right.
 */
const SHARED_WAVE_SPECS: ReadonlyArray<WaveFoldSpec> = [
  // Fold 0 (Foreground sweep): glides low on the left into floor vignette, rising cleanly across right
  {
    zBase: -2.10,
    baseY: -0.78,
    riseSpan: 1.32,
    slopeCurve: 0.30,
    slopeOffset: 1.35,
    foldHeight: 1.55,
    crestBulgeZ: 0.36,
    backDropZ: 0.24,
    backDropY: 0.08,
    layerDepthGain: 1.0,
    motionAmpY: 0.065,
    motionAmpZ: 0.095,
    motionPhase: 0.0,
  },
  // Fold 1 (Upper diagonal cascade): tucked below Fold 0 on left, fanning diagonally high on the right
  {
    zBase: -2.85,
    baseY: -0.95,
    riseSpan: 2.30,
    slopeCurve: 0.34,
    slopeOffset: 1.45,
    foldHeight: 1.85,
    crestBulgeZ: 0.34,
    backDropZ: 0.26,
    backDropY: 0.09,
    layerDepthGain: 0.94,
    motionAmpY: 0.075,
    motionAmpZ: 0.105,
    motionPhase: 1.85,
  },
];

const WAVE_VERTEX_SHADER = /* glsl */ `
  uniform float uWaveTime;
  uniform float uMotionAmpY;
  uniform float uMotionAmpZ;
  uniform float uMotionPhase;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;

    // Anchor bottom floor skirt cleanly; concentrate gentle silk breathing along the rising fold
    float skirtEnv = smoothstep(0.06, 0.72, uv.y);
    float sweepEnv = 0.35 + 0.65 * smoothstep(-3.6, 2.8, position.x);
    float motionEnv = skirtEnv * sweepEnv;

    float arg1 = position.x * 0.24 - uWaveTime * 0.56 + uMotionPhase;
    float arg2 = position.x * 0.42 + uWaveTime * 0.38 - uMotionPhase * 1.2 + uv.y * 1.4;

    float dispY = (sin(arg1) * 0.72 + sin(arg2) * 0.28) * uMotionAmpY * motionEnv;
    float dispZ = (cos(arg1 * 0.9 + 0.5) * 0.68 + cos(arg2 * 0.85) * 0.32) * uMotionAmpZ * motionEnv;

    // Analytical slope update so the satin highlight glides smoothly along the fold crease
    float dYdx = (cos(arg1) * 0.72 * 0.24 + cos(arg2) * 0.28 * 0.42) * uMotionAmpY * motionEnv;
    float dZdv = -sin(arg2) * 0.32 * 1.4 * uMotionAmpZ * motionEnv;

    vec3 animatedPos = vec3(position.x, position.y + dispY, position.z + dispZ);
    vec3 perturbedNormal = normalize(normal + vec3(-dYdx * 0.85, dZdv * 0.35, dYdx * 0.30));

    vec4 worldPos = modelMatrix * vec4(animatedPos, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * perturbedNormal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WAVE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uDeepShadow;
  uniform vec3 uMidSilk;
  uniform vec3 uRichLit;
  uniform vec3 uCrestGlow;
  uniform float uSpecPow;
  uniform float uCrestScale;
  uniform float uCrestHaloWeight;
  uniform float uFloorMin;
  uniform float uLayerDepthGain;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Match the upper-left luminous studio softbox & right-sweeping crease light
    vec3 keyDir = normalize(vec3(-0.34, 0.84, 0.42));
    vec3 rimDir = normalize(vec3(0.45, 0.58, 0.68));

    float wrapDiffuse = smoothstep(0.0, 1.0, clamp((dot(N, keyDir) + 0.42) / 1.42, 0.0, 1.0));
    float fillBounce = clamp((dot(N, rimDir) + 0.30) / 1.30, 0.0, 1.0);

    // Tight crease satin highlight concentrated along the crisp upper ridge turn (v ~ 0.76..0.90)
    float ridgeMask = smoothstep(0.60, 0.86, vUv.y) * (1.0 - smoothstep(0.90, 0.98, vUv.y));
    // Lower left lies softly in floor gradient; right sweep sharpens into taut silk creases
    float sweepHighlight = 0.22 + 0.78 * smoothstep(-2.4, 2.2, vWorldPos.x);

    vec3 halfVec = normalize(keyDir + V);
    float satinSpec = pow(max(dot(N, halfVec), 0.0), uSpecPow);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.1);
    float crestCatch = (satinSpec * 0.34 + fresnel * ridgeMask * 0.42) * sweepHighlight;

    // Valley shadow down lower skirt so behind the foreground fold sits rich natural contrast
    float skirtValleyShade = mix(0.68, 1.0, smoothstep(0.18, 0.76, vUv.y));

    // Match cyclorama upper-left studio halo and corner vignette
    vec2 studioOffset = vWorldPos.xy - vec2(-0.55, 0.75);
    float haloBoost = exp(-dot(studioOffset * vec2(0.28, 0.44), studioOffset * vec2(0.28, 0.44)));
    float sideVignette = 1.0 - smoothstep(3.0, 6.2, abs(vWorldPos.x)) * 0.48;
    float floorDarken = smoothstep(-1.35, 0.10, vWorldPos.y);

    float lightEnergy =
      (0.28 + 0.54 * wrapDiffuse + 0.18 * fillBounce) *
      skirtValleyShade *
      mix(0.76, 1.16, haloBoost) *
      mix(uFloorMin, 1.0, floorDarken) *
      sideVignette *
      uLayerDepthGain;

    vec3 col = mix(uDeepShadow, uMidSilk, smoothstep(0.15, 0.55, lightEnergy));
    col = mix(col, uRichLit, smoothstep(0.49, 0.95, lightEnergy));
    col += uCrestGlow * crestCatch * (uCrestScale + uCrestHaloWeight * haloBoost);

    float filmGrain = (hash12(vUv * 950.0) - 0.5) * 0.008;
    col = max(vec3(0.0), col + filmGrain);

    // Keep the sculpted crest crisp & solid; fade ONLY the bottom floor skirt & tucked-back lip
    float bottomFade = smoothstep(0.0, 0.44, vUv.y);
    float rearRollFade = 1.0 - smoothstep(0.91, 1.0, vUv.y);
    float lateralFade = 1.0 - smoothstep(0.90, 1.0, abs(vUv.x - 0.5) * 2.0);
    float alpha = bottomFade * rearRollFade * lateralFade;

    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec2 uPointerOffset;

  varying float vAlpha;
  varying float vPhase;
  varying float vDepthNorm;

  void main() {
    vPhase = aPhase;

    // Continuous buoyant vertical cycle in [-1.05, +2.05]
    float span = 3.10;
    float yWrapped = mod(position.y + uTime * aSpeed + 1.05, span) - 1.05;

    float swayX = sin(uTime * 0.85 + aPhase * 6.283) * 0.08 + uPointerOffset.x * (0.12 * aSpeed);
    float swayZ = cos(uTime * 0.70 + aPhase * 4.1) * 0.05;

    vec3 animatedPos = vec3(position.x + swayX, yWrapped, position.z + swayZ);
    vec4 mvPos = modelViewMatrix * vec4(animatedPos, 1.0);

    float bottomFade = smoothstep(-0.95, -0.30, yWrapped);
    float topFade = 1.0 - smoothstep(1.30, 2.00, yWrapped);
    vAlpha = bottomFade * topFade;

    float camDist = max(-mvPos.z, 0.5);
    vDepthNorm = clamp((camDist - 4.0) / 4.5, 0.0, 1.0);

    gl_PointSize = aSize * uPixelRatio * (5.0 / camDist);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uParticleMode;

  varying float vAlpha;
  varying float vPhase;
  varying float vDepthNorm;

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    // Shared crisp carbonation bubble anatomy across all 3 worlds
    float outerRing = smoothstep(1.0, 0.66, r) * smoothstep(0.30, 0.76, r);
    float body = smoothstep(1.0, 0.15, r) * 0.24;
    float glintDist = length(p - vec2(-0.32, 0.34));
    float glint = smoothstep(0.36, 0.04, glintDist) * 0.90;
    float bokeh = smoothstep(1.0, 0.2, r) * (0.32 + 0.30 * vDepthNorm);
    float shape = mix(outerRing * 0.85 + body + glint, bokeh, vDepthNorm * 0.55);

    if (uParticleMode < 0.5) {
      // Reality A (Classic): Warm luminous carbonation bubbles on crimson
      vec3 bubbleCol = mix(vec3(1.0, 0.82, 0.78), vec3(1.0, 0.96, 0.94), glint + outerRing * 0.5);
      float alpha = shape * vAlpha * 0.34;
      if (alpha < 0.012) discard;
      gl_FragColor = vec4(bubbleCol, alpha);
    } else if (uParticleMode < 1.5) {
      // Reality B (Diet): Crisp crimson-accented bubble rings with white specular glints (NormalBlending for silver contrast)
      vec3 rimCol = vec3(0.86, 0.04, 0.12);
      vec3 glintCol = vec3(1.0, 0.98, 0.98);
      vec3 bubbleCol = mix(rimCol, glintCol, clamp(glint * 1.10 + body * 0.40, 0.0, 1.0));
      float alpha = shape * vAlpha * 0.56;
      if (alpha < 0.012) discard;
      gl_FragColor = vec4(bubbleCol, alpha);
    } else {
      // Reality C (Zero): Vivid crimson-rimmed carbonation bubbles with bright glints on deep black
      vec3 bubbleCol = mix(vec3(0.98, 0.08, 0.14), vec3(1.0, 0.92, 0.92), clamp(glint * 0.95 + outerRing * 0.28, 0.0, 1.0));
      float alpha = shape * vAlpha * 0.56;
      if (alpha < 0.012) discard;
      gl_FragColor = vec4(bubbleCol, alpha);
    }
  }
`;

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a continuous C^infinity sculpted silk fold whose taut concave apron rises
 * into a tight, crisp crease near v ~ 0.88 without piecewise kinks or blurry tops.
 */
function createWaveFoldGeometry(spec: WaveFoldSpec): THREE.BufferGeometry {
  const width = 26;
  const segX = 128;
  const segV = 64;
  const geo = new THREE.PlaneGeometry(width, 1, segX, segV);
  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const v = uvs.getY(i); // 0 = lower apron melting into floor, 1 = tucked rear lip

    const sweep = 0.5 + 0.5 * Math.tanh((x - spec.slopeOffset) * spec.slopeCurve);
    const crestY = spec.baseY + spec.riseSpan * sweep;

    // Tight crease turn concentrated near v = 0.88..1.0 while keeping 0..0.84 sleek and taut
    const y =
      crestY -
      spec.foldHeight * Math.pow(1.0 - v, 1.55) -
      spec.backDropY * Math.pow(v, 10.0);
    const z =
      spec.zBase +
      spec.crestBulgeZ * Math.sin(v * Math.PI * 0.56) -
      spec.backDropZ * Math.pow(v, 9.0);

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Dual-Reality Backdrop Wave & Particle Atmosphere System
 *
 * - Both realities share identical sculpted 2-fold silk geometry (1:1 alignment across
 *   fluid-portal and split-screen) rendered in deep crimson silk (A) vs neutral
 *   brushed platinum silver (B), paired with subtle bubbles / icy sparkles.
 */
export class BackgroundAtmosphereSystem {
  public readonly groupA: THREE.Group;
  public readonly groupB: THREE.Group;
  public readonly groupC: THREE.Group;

  private readonly waveGroupA: THREE.Group;
  private readonly waveGroupB: THREE.Group;
  private readonly waveGroupC: THREE.Group;
  private readonly waveMaterials: THREE.ShaderMaterial[] = [];

  private readonly particlesA: THREE.Points;
  private readonly particlesB: THREE.Points;
  private readonly particlesC: THREE.Points;
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particleMatA: THREE.ShaderMaterial;
  private readonly particleMatB: THREE.ShaderMaterial;
  private readonly particleMatC: THREE.ShaderMaterial;
  private readonly geometriesToDispose: THREE.BufferGeometry[] = [];
  private readonly materialsToDispose: THREE.Material[] = [];

  private readonly reducedMotion: boolean;
  private elapsedTime: number = 0;
  private pointerTargetX: number = 0;
  private pointerTargetY: number = 0;
  private pointerSmoothedX: number = 0;
  private pointerSmoothedY: number = 0;

  constructor(pixelRatio: number = 1) {
    this.reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.groupA = new THREE.Group();
    this.groupA.name = 'BackgroundAtmosphere_RealityA';

    this.groupB = new THREE.Group();
    this.groupB.name = 'BackgroundAtmosphere_RealityB';

    this.groupC = new THREE.Group();
    this.groupC.name = 'BackgroundAtmosphere_RealityC';

    // 1. Shared Crisp Sculpted Folds: Crimson Silk (A) <-> Brushed Platinum (B) <-> Obsidian Carbon (C)
    const sharedGeos = SHARED_WAVE_SPECS.map((spec) => {
      const geo = createWaveFoldGeometry(spec);
      this.geometriesToDispose.push(geo);
      return geo;
    });

    this.waveGroupA = this.buildWaveLayerGroup(SHARED_WAVE_SPECS, sharedGeos, 'classic');
    this.waveGroupB = this.buildWaveLayerGroup(SHARED_WAVE_SPECS, sharedGeos, 'diet');
    this.waveGroupC = this.buildWaveLayerGroup(SHARED_WAVE_SPECS, sharedGeos, 'zero');

    this.groupA.add(this.waveGroupA);
    this.groupB.add(this.waveGroupB);
    this.groupC.add(this.waveGroupC);

    // 2. Subtle Rising Carbonation Bubbles (A) <-> Icy Diamond Sparkles (B) <-> Ruby Micro-Embers (C)
    this.particleGeo = this.createParticleGeometry();
    this.geometriesToDispose.push(this.particleGeo);

    const createParticleMat = (name: string, modeVal: number, blending: THREE.Blending) =>
      new THREE.ShaderMaterial({
        name,
        vertexShader: PARTICLE_VERTEX_SHADER,
        fragmentShader: PARTICLE_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: pixelRatio },
          uPointerOffset: { value: new THREE.Vector2(0, 0) },
          uParticleMode: { value: modeVal },
        },
        transparent: true,
        depthWrite: false,
        blending,
        toneMapped: false,
      });

    this.particleMatA = createParticleMat('CarbonationBubbles_RealityA_Mat', 0.0, THREE.AdditiveBlending);
    this.particleMatB = createParticleMat('DietBubbles_RealityB_Mat', 1.0, THREE.NormalBlending);
    this.particleMatC = createParticleMat('ZeroBubbles_RealityC_Mat', 2.0, THREE.AdditiveBlending);

    this.materialsToDispose.push(this.particleMatA, this.particleMatB, this.particleMatC);

    this.particlesA = new THREE.Points(this.particleGeo, this.particleMatA);
    this.particlesA.name = 'Bubbles_RealityA';
    this.particlesA.renderOrder = -15;
    this.particlesA.frustumCulled = false;
    this.particlesA.userData.excludeFromReflection = true;

    this.particlesB = new THREE.Points(this.particleGeo, this.particleMatB);
    this.particlesB.name = 'Sparkles_RealityB';
    this.particlesB.renderOrder = -15;
    this.particlesB.frustumCulled = false;
    this.particlesB.userData.excludeFromReflection = true;

    this.particlesC = new THREE.Points(this.particleGeo, this.particleMatC);
    this.particlesC.name = 'Embers_RealityC';
    this.particlesC.renderOrder = -15;
    this.particlesC.frustumCulled = false;
    this.particlesC.userData.excludeFromReflection = true;

    this.groupA.add(this.particlesA);
    this.groupB.add(this.particlesB);
    this.groupC.add(this.particlesC);
  }

  private buildWaveLayerGroup(
    specs: ReadonlyArray<WaveFoldSpec>,
    geometries: ReadonlyArray<THREE.BufferGeometry>,
    reality: RealityId
  ): THREE.Group {
    const labels = WAVE_GROUP_LABELS[reality];
    const palette = WAVE_PALETTES[reality];
    const group = new THREE.Group();
    group.name = labels.group;
    // Prevent backdrop wave folds from casting diagonal streaks across the floor reflector
    group.userData.excludeFromReflection = true;

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const geo = geometries[i];

      const mat = new THREE.ShaderMaterial({
        name: `${labels.prefix}_${i}_Mat`,
        vertexShader: WAVE_VERTEX_SHADER,
        fragmentShader: WAVE_FRAGMENT_SHADER,
        uniforms: {
          uWaveTime: { value: 0 },
          uDeepShadow: { value: palette.deepShadow.clone() },
          uMidSilk: { value: palette.midSilk.clone() },
          uRichLit: { value: palette.richLit.clone() },
          uCrestGlow: { value: palette.crestGlow.clone() },
          uSpecPow: { value: palette.specPow },
          uCrestScale: { value: palette.crestScale },
          uCrestHaloWeight: { value: palette.crestHaloWeight },
          uFloorMin: { value: palette.floorMin },
          uLayerDepthGain: { value: spec.layerDepthGain },
          uMotionAmpY: { value: spec.motionAmpY },
          uMotionAmpZ: { value: spec.motionAmpZ },
          uMotionPhase: { value: spec.motionPhase },
        },
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      });

      this.materialsToDispose.push(mat);
      this.waveMaterials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `${labels.prefix}_${i}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      // Sorted strictly back-to-front (-30, -20) after Cyclorama (-100) and before WetFloor (-10)
      mesh.renderOrder = -20 - i * 10;
      mesh.layers.set(0);
      mesh.userData.excludeFromReflection = true;

      group.add(mesh);
    }

    return group;
  }

  private createParticleGeometry(): THREE.BufferGeometry {
    const count = 80;
    const rng = createSeededRng(19820708);
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      let x = (rng() * 2 - 1) * 4.0;
      const y = (rng() * 2 - 1) * 1.55 + 0.45;
      const z = -0.8 - rng() * 2.5;

      if (Math.abs(x) < 0.72 && z > -1.8) {
        x += x >= 0 ? 0.85 : -0.85;
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      sizes[i] = 6.5 + rng() * 12.0;
      phases[i] = rng();
      speeds[i] = 0.14 + rng() * 0.22;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    return geo;
  }

  public setPointerNormalized(normX: number, normY: number): void {
    this.pointerTargetX = (normX - 0.5) * 2.0;
    this.pointerTargetY = (normY - 0.5) * 2.0;
  }

  public setPixelRatio(dpr: number): void {
    this.particleMatA.uniforms.uPixelRatio.value = dpr;
    this.particleMatB.uniforms.uPixelRatio.value = dpr;
    this.particleMatC.uniforms.uPixelRatio.value = dpr;
  }

  public update(deltaSec: number, mode: CompositorMode): void {
    const isDiagnosticMode =
      mode.startsWith('debug-') || (mode.startsWith('fluid-') && mode !== 'fluid-composite');

    if (isDiagnosticMode) {
      this.groupA.visible = false;
      this.groupB.visible = false;
      this.groupC.visible = false;
      return;
    }

    this.groupA.visible = true;
    this.groupB.visible = true;
    this.groupC.visible = true;

    const dt = Math.min(Math.max(deltaSec, 0), 0.05);
    const motionRate = this.reducedMotion ? 0.15 : 1.0;
    this.elapsedTime += dt * motionRate;

    const blend = 1.0 - Math.exp(-3.5 * dt);
    this.pointerSmoothedX += (this.pointerTargetX - this.pointerSmoothedX) * blend;
    this.pointerSmoothedY += (this.pointerTargetY - this.pointerSmoothedY) * blend;

    const t = this.elapsedTime;
    for (const mat of this.waveMaterials) {
      mat.uniforms.uWaveTime.value = t;
    }

    // Subtle parallax response on backdrop waves
    const px = this.pointerSmoothedX * -0.05;
    const py = this.pointerSmoothedY * -0.03;
    this.waveGroupA.position.set(px, py, 0);
    this.waveGroupB.position.set(px, py, 0);
    this.waveGroupC.position.set(px, py, 0);

    this.particleMatA.uniforms.uTime.value = t;
    this.particleMatA.uniforms.uPointerOffset.value.set(this.pointerSmoothedX, this.pointerSmoothedY);

    this.particleMatB.uniforms.uTime.value = t;
    this.particleMatB.uniforms.uPointerOffset.value.set(this.pointerSmoothedX, this.pointerSmoothedY);

    this.particleMatC.uniforms.uTime.value = t;
    this.particleMatC.uniforms.uPointerOffset.value.set(this.pointerSmoothedX, this.pointerSmoothedY);
  }

  public dispose(): void {
    for (const g of this.geometriesToDispose) {
      g.dispose();
    }
    for (const m of this.materialsToDispose) {
      m.dispose();
    }
  }
}
