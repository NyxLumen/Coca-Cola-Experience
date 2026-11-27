import * as THREE from 'three';
import type { CompositorMode } from './types';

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

    // Continuous buoyant vertical cycle in [-1.85, +2.05]
    float span = 3.90;
    float yWrapped = mod(position.y + uTime * aSpeed + 1.85, span) - 1.85;

    // Gentle helical carbonation wobble + subtle pointer parallax wind
    float swayX = sin(uTime * 0.9 + aPhase * 6.283) * 0.09 + uPointerOffset.x * (0.14 * aSpeed);
    float swayZ = cos(uTime * 0.75 + aPhase * 4.1) * 0.06;

    vec3 animatedPos = vec3(position.x + swayX, yWrapped, position.z + swayZ);
    vec4 mvPos = modelViewMatrix * vec4(animatedPos, 1.0);

    // Smooth vertical fade at bottom floor and top ceiling
    float bottomFade = smoothstep(-1.80, -1.15, yWrapped);
    float topFade = 1.0 - smoothstep(1.30, 2.00, yWrapped);
    vAlpha = bottomFade * topFade;

    float camDist = max(-mvPos.z, 0.5);
    vDepthNorm = clamp((camDist - 4.0) / 4.5, 0.0, 1.0);

    gl_PointSize = aSize * uPixelRatio * (5.2 / camDist);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIsDiet;

  varying float vAlpha;
  varying float vPhase;
  varying float vDepthNorm;

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    if (uIsDiet < 0.5) {
      // Reality A: Luminous carbonation micro-bubbles (bright rim + crisp top-left glint)
      float outerRing = smoothstep(1.0, 0.68, r) * smoothstep(0.32, 0.78, r);
      float body = smoothstep(1.0, 0.15, r) * 0.24;
      float glintDist = length(p - vec2(-0.32, 0.34));
      float glint = smoothstep(0.34, 0.04, glintDist) * 0.90;

      // Far particles soften into warm bokeh orbs
      float bokeh = smoothstep(1.0, 0.2, r) * (0.35 + 0.35 * vDepthNorm);
      float shape = mix(outerRing * 0.85 + body + glint, bokeh, vDepthNorm * 0.65);

      vec3 bubbleCol = mix(vec3(1.0, 0.82, 0.78), vec3(1.0, 0.96, 0.94), glint + outerRing * 0.5);
      float alpha = shape * vAlpha * 0.50;
      if (alpha < 0.015) discard;
      gl_FragColor = vec4(bubbleCol, alpha);
    } else {
      // Reality B: Crisp icy diamond sparkles & platinum frost motes
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + vPhase * 12.0);
      float starCross = exp(-abs(p.x) * 8.0) * exp(-abs(p.y) * 2.2)
                      + exp(-abs(p.y) * 8.0) * exp(-abs(p.x) * 2.2);
      float core = smoothstep(0.65, 0.0, r) * 0.55;
      float bokeh = smoothstep(1.0, 0.25, r) * 0.35;
      float shape = mix(starCross * 0.75 + core, bokeh, vDepthNorm * 0.7) * twinkle;

      vec3 iceCol = mix(vec3(0.84, 0.91, 1.0), vec3(1.0, 1.0, 1.0), core);
      float alpha = shape * vAlpha * 0.56;
      if (alpha < 0.015) discard;
      gl_FragColor = vec4(iceCol, alpha);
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
 * Dual-Reality Background Particle Atmosphere System
 *
 * Drives subtle rising depth particles synced across both scenes:
 * - Reality A (Original): Effervescent carbonation micro-bubbles.
 * - Reality B (Diet): Crisp icy diamond sparkle motes.
 */
export class BackgroundAtmosphereSystem {
  public readonly groupA: THREE.Group;
  public readonly groupB: THREE.Group;

  private readonly particlesA: THREE.Points;
  private readonly particlesB: THREE.Points;
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particleMatA: THREE.ShaderMaterial;
  private readonly particleMatB: THREE.ShaderMaterial;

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

    this.particleGeo = this.createParticleGeometry();

    this.particleMatA = new THREE.ShaderMaterial({
      name: 'CarbonationBubbles_RealityA_Mat',
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uPointerOffset: { value: new THREE.Vector2(0, 0) },
        uIsDiet: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    this.particleMatB = new THREE.ShaderMaterial({
      name: 'IceSparkles_RealityB_Mat',
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uPointerOffset: { value: new THREE.Vector2(0, 0) },
        uIsDiet: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    this.particlesA = new THREE.Points(this.particleGeo, this.particleMatA);
    this.particlesA.name = 'Bubbles_RealityA';
    this.particlesA.frustumCulled = false;

    this.particlesB = new THREE.Points(this.particleGeo, this.particleMatB);
    this.particlesB.name = 'Sparkles_RealityB';
    this.particlesB.frustumCulled = false;

    this.groupA.add(this.particlesA);
    this.groupB.add(this.particlesB);
  }

  private createParticleGeometry(): THREE.BufferGeometry {
    const count = 110;
    const rng = createSeededRng(19820708);
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Spread across wide backdrop while keeping center foreground clean around logo
      let x = (rng() * 2 - 1) * 4.1;
      const y = (rng() * 2 - 1) * 1.95;
      const z = -0.8 - rng() * 2.8;

      if (Math.abs(x) < 0.72 && z > -1.8) {
        x += x >= 0 ? 0.85 : -0.85;
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      sizes[i] = 7.0 + rng() * 14.0;
      phases[i] = rng();
      speeds[i] = 0.14 + rng() * 0.24;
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
  }

  public update(deltaSec: number, mode: CompositorMode): void {
    const isDiagnosticMode =
      mode.startsWith('debug-') || (mode.startsWith('fluid-') && mode !== 'fluid-composite');

    if (isDiagnosticMode) {
      this.groupA.visible = false;
      this.groupB.visible = false;
      return;
    }

    this.groupA.visible = true;
    this.groupB.visible = true;

    const dt = Math.min(Math.max(deltaSec, 0), 0.05);
    const motionRate = this.reducedMotion ? 0.15 : 1.0;
    this.elapsedTime += dt * motionRate;

    const blend = 1.0 - Math.exp(-3.5 * dt);
    this.pointerSmoothedX += (this.pointerTargetX - this.pointerSmoothedX) * blend;
    this.pointerSmoothedY += (this.pointerTargetY - this.pointerSmoothedY) * blend;

    const t = this.elapsedTime;
    this.particleMatA.uniforms.uTime.value = t;
    this.particleMatA.uniforms.uPointerOffset.value.set(this.pointerSmoothedX, this.pointerSmoothedY);

    this.particleMatB.uniforms.uTime.value = t;
    this.particleMatB.uniforms.uPointerOffset.value.set(this.pointerSmoothedX, this.pointerSmoothedY);
  }

  public dispose(): void {
    this.particleGeo.dispose();
    this.particleMatA.dispose();
    this.particleMatB.dispose();
  }
}
