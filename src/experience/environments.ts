import * as THREE from 'three';
import type { RealityId } from './types';

export const STUDIO_FLOOR_Y = -1.03;

const CYCLORAMA_SWEEP_TINTS: Record<RealityId, THREE.Vector3> = {
  classic: new THREE.Vector3(0.45, 0.025, 0.04),
  diet: new THREE.Vector3(0.08, 0.085, 0.092),
  zero: new THREE.Vector3(0.12, 0.008, 0.012),
};

const CYCLORAMA_SHADER_NAMES: Record<RealityId, string> = {
  classic: 'Cyclorama_ClassicCoke_Shader',
  diet: 'Cyclorama_DietCoke_Shader',
  zero: 'Cyclorama_CokeZero_Shader',
};

const CYCLORAMA_SHADOW_OPACITY: Record<RealityId, number> = {
  classic: 0.24,
  diet: 0.26,
  zero: 0.34,
};

const CYCLORAMA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CYCLORAMA_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tBaseCyclorama;
  uniform float uTime;
  uniform vec3 uSweepTint;

  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec3 baseCol = texture2D(tBaseCyclorama, vUv).rgb;

    // 1. Slow drifting diagonal studio gobo / softbox sweep across back cove
    float sweepCoord = vUv.x * 0.85 + vUv.y * 0.55;
    float sweepPhase = sin(uTime * 0.24) * 0.14;
    float shaftA = exp(-pow((sweepCoord - (0.62 + sweepPhase)) * 5.2, 2.0));
    float shaftB = exp(-pow((sweepCoord - (0.98 - sweepPhase * 0.7)) * 4.4, 2.0));
    float wallMask = smoothstep(0.28, 0.75, vUv.y);

    baseCol += uSweepTint * (shaftA * 0.28 + shaftB * 0.16) * wallMask;

    // 2. Subtle photographic film grain to enrich large tonal spans
    float grain = (hash12(vUv * 1200.0 + fract(uTime * 0.37) * 91.0) - 0.5) * 0.010;
    baseCol = max(vec3(0.0), baseCol + grain);

    gl_FragColor = vec4(baseCol, 1.0);
  }
`;

/**
 * Creates a seamless studio cyclorama (infinity cove) mesh that seamlessly connects
 * the reflective floor to a curved back wall with continuous C^2 curvature.
 * Eliminates all visible shelf/tabletop horizontal edges, kinking, or horizon seams.
 */
export function createStudioCycloramaMesh(reality: RealityId): THREE.Mesh {
  const width = 26;
  const depth = 18;
  // 8 segments along X, 56 segments along Z for an ultra-smooth continuous curve
  const geo = new THREE.PlaneGeometry(width, depth, 8, 56);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;

  // Continuous Asymptotic Sweep:
  // Instead of an abrupt bend right behind the can (which looks like a desk edge),
  // the cove curves continuously and asymptotically from z = +1.6 all the way back to z = -9.0.
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    const t = Math.min(1.0, Math.max(0.0, (1.6 - z) / 7.4));
    // Smooth power curve with zero first and second derivatives at t = 0
    const curve = Math.pow(t, 2.35);
    pos.setY(i, STUDIO_FLOOR_Y + curve * 7.6);
    pos.setZ(i, z - curve * 1.5);

    const u = (x + width * 0.5) / width;
    const v = (-z + depth * 0.5) / depth;
    uvs.setXY(i, u, v);
  }

  geo.computeVertexNormals();
  uvs.needsUpdate = true;

  const texture = createCycloramaTexture(reality);

  const mat = new THREE.ShaderMaterial({
    name: CYCLORAMA_SHADER_NAMES[reality],
    vertexShader: CYCLORAMA_VERTEX_SHADER,
    fragmentShader: CYCLORAMA_FRAGMENT_SHADER,
    uniforms: {
      tBaseCyclorama: { value: texture },
      uTime: { value: 0.0 },
      uSweepTint: { value: CYCLORAMA_SWEEP_TINTS[reality].clone() },
    },
    depthWrite: false,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `Cyclorama_${reality}`;
  mesh.renderOrder = -100;
  mesh.layers.set(1);

  // Soft directional shadow receiver on Layer 0 for grounded VSM penumbra
  const shadowMat = new THREE.ShadowMaterial({
    opacity: CYCLORAMA_SHADOW_OPACITY[reality],
    depthWrite: false,
  });
  const shadowOverlay = new THREE.Mesh(geo.clone(), shadowMat);
  shadowOverlay.name = `CycloramaShadowOverlay_${reality}`;
  shadowOverlay.receiveShadow = true;
  shadowOverlay.layers.set(0);
  shadowOverlay.userData.excludeFromReflection = true;
  mesh.add(shadowOverlay);

  return mesh;
}

/**
 * Updates animated cyclorama lighting sweeps and caustic pool breathing.
 */
export function updateStudioAtmosphere(
  cyclorama: THREE.Mesh | undefined,
  _causticGlow: THREE.Mesh | undefined,
  timeSec: number
): void {
  if (cyclorama && cyclorama.material instanceof THREE.ShaderMaterial) {
    cyclorama.material.uniforms.uTime.value = timeSec;
  }
}

/**
 * Creates a rich, textured, multi-layered environment canvas texture for the cyclorama.
 * Both Reality A and Reality B share the exact same underlying visual language:
 * - Layered procedural gradients
 * - Organic tonal variation
 * - Soft luminous center hotspots
 * - Asymmetric studio reflector sweeps
 * - Subtle high-frequency micro-noise
 * - Seamless wall-to-floor blending (NO separate desk/platform color blocks)
 */
export function createCycloramaTexture(reality: RealityId): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size * 0.44;
    const spotY = size * 0.30; // Luminous upper-left studio halo behind can shoulder

    if (reality === 'classic') {
      // =======================================================================
      // REALITY A: RICH, LAYERED, LUMINOUS COCA-COLA RED ENVIRONMENT
      // Calibrated to match commercial campaign visual reference:
      // Bright crimson upper-left studio halo rolling into deep burgundy edges.
      // =======================================================================

      // 1. Continuous vertical tonal ramp (seamless floor-to-wall transition)
      const baseGrad = ctx.createLinearGradient(0, size, 0, 0);
      baseGrad.addColorStop(0.0, '#440005'); // Foreground wet-floor deep crimson
      baseGrad.addColorStop(0.35, '#680008'); // Smooth ground-to-cove blend
      baseGrad.addColorStop(0.65, '#a80310'); // Core rich red back wall
      baseGrad.addColorStop(0.88, '#660008'); // Upper wall
      baseGrad.addColorStop(1.0, '#2c0003'); // Deep burgundy ceiling vignette
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, size, size);

      // 2. Broad, soft, luminous upper-left backdrop halo
      const spotGrad = ctx.createRadialGradient(cx, spotY, 0, cx, spotY, size * 0.72);
      spotGrad.addColorStop(0.0, 'rgba(248, 28, 38, 0.56)'); // Radiant Coca-Cola scarlet halo
      spotGrad.addColorStop(0.28, 'rgba(210, 12, 24, 0.34)'); // Rich red mid-ramp
      spotGrad.addColorStop(0.58, 'rgba(130, 0, 14, 0.12)'); // Smooth crimson midtone
      spotGrad.addColorStop(0.85, 'rgba(72, 0, 6, 0.03)');
      spotGrad.addColorStop(1.0, 'rgba(34, 0, 3, 0.0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(cx, spotY, size * 0.72, 0, Math.PI * 2);
      ctx.fill();

      // 3. Asymmetric soft studio softbox reflection sweep (broad, subtle falloff)
      const sweepGrad = ctx.createRadialGradient(cx + size * 0.20, spotY - size * 0.05, 10, cx + size * 0.20, spotY - size * 0.05, size * 0.50);
      sweepGrad.addColorStop(0.0, 'rgba(225, 24, 36, 0.14)');
      sweepGrad.addColorStop(0.45, 'rgba(175, 8, 20, 0.06)');
      sweepGrad.addColorStop(1.0, 'rgba(100, 0, 10, 0.0)');
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.arc(cx + size * 0.20, spotY - size * 0.05, size * 0.50, 0, Math.PI * 2);
      ctx.fill();

      // 4. Subtle downward light dispersion (softly lighting floor without harsh edges)
      const downGrad = ctx.createRadialGradient(cx, spotY, size * 0.10, cx, size * 0.60, size * 0.55);
      downGrad.addColorStop(0.0, 'rgba(210, 15, 25, 0.12)');
      downGrad.addColorStop(0.6, 'rgba(150, 4, 15, 0.05)');
      downGrad.addColorStop(1.0, 'rgba(70, 0, 7, 0.0)');
      ctx.fillStyle = downGrad;
      ctx.fillRect(0, size * 0.35, size, size * 0.65);

      // 5. Rich peripheral vignette (deep crimson-burgundy framing)
      const vignetteGrad = ctx.createRadialGradient(cx, spotY, size * 0.35, cx, spotY, size * 0.85);
      vignetteGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
      vignetteGrad.addColorStop(0.55, 'rgba(38, 0, 4, 0.18)');
      vignetteGrad.addColorStop(0.82, 'rgba(24, 0, 3, 0.48)');
      vignetteGrad.addColorStop(1.0, 'rgba(12, 0, 2, 0.75)');
      ctx.fillStyle = vignetteGrad;
      ctx.fillRect(0, 0, size, size);

      // 6. Subtle tactile organic micro-noise (eliminates 8-bit banding, gives velvet print texture)
      const imgData = ctx.getImageData(0, 0, size, size);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const noise = (Math.random() - 0.5) * 4.5;
        data[i] = Math.max(0, Math.min(255, data[i] + noise));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise * 0.2));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise * 0.2));
      }
      ctx.putImageData(imgData, 0, 0);

    } else if (reality === 'diet') {
      // =======================================================================
      // REALITY B: SOPHISTICATED PLATINUM SILVER (MATCHING ARCHITECTURE TO CLASSIC)
      // Calibrated to match commercial campaign visual reference:
      // True brushed platinum silver tones (#929DAE to #363C46), zero whiteout, zero lines.
      // =======================================================================

      // 1. High-key matte architectural off-white / pale silver studio stage (matching Diet Coke inspiration)
      const baseGrad = ctx.createLinearGradient(0, size, 0, 0);
      baseGrad.addColorStop(0.0, '#7c8189'); // Grounded foreground architectural silver-grey
      baseGrad.addColorStop(0.35, '#a5aab2'); // Smooth matte floor-to-wall curve
      baseGrad.addColorStop(0.65, '#cfd3d8'); // Crisp light matte platinum backdrop wall
      baseGrad.addColorStop(0.88, '#babfc6'); // Soft upper ceiling falloff
      baseGrad.addColorStop(1.0, '#858a92'); // Subtle grounded studio framing
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, size, size);

      // 2. Soft daylight upper-left fill halo (airy matte plaster feel, zero chrome glare)
      const spotGrad = ctx.createRadialGradient(cx, spotY, 0, cx, spotY, size * 0.72);
      spotGrad.addColorStop(0.0, 'rgba(244, 246, 248, 0.44)');
      spotGrad.addColorStop(0.28, 'rgba(222, 226, 230, 0.24)');
      spotGrad.addColorStop(0.58, 'rgba(182, 186, 192, 0.10)');
      spotGrad.addColorStop(0.85, 'rgba(130, 134, 140, 0.03)');
      spotGrad.addColorStop(1.0, 'rgba(80, 84, 90, 0.0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(cx, spotY, size * 0.72, 0, Math.PI * 2);
      ctx.fill();

      // 3. Asymmetric soft studio bounce sweep
      const sweepGrad = ctx.createRadialGradient(cx + size * 0.20, spotY - size * 0.05, 10, cx + size * 0.20, spotY - size * 0.05, size * 0.50);
      sweepGrad.addColorStop(0.0, 'rgba(228, 231, 235, 0.12)');
      sweepGrad.addColorStop(0.45, 'rgba(190, 194, 200, 0.05)');
      sweepGrad.addColorStop(1.0, 'rgba(130, 134, 140, 0.0)');
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.arc(cx + size * 0.20, spotY - size * 0.05, size * 0.50, 0, Math.PI * 2);
      ctx.fill();

      // 4. Soft downward daylight bounce onto floor
      const downGrad = ctx.createRadialGradient(cx, spotY, size * 0.10, cx, size * 0.60, size * 0.55);
      downGrad.addColorStop(0.0, 'rgba(216, 220, 224, 0.10)');
      downGrad.addColorStop(0.6, 'rgba(176, 180, 186, 0.04)');
      downGrad.addColorStop(1.0, 'rgba(120, 124, 130, 0.0)');
      ctx.fillStyle = downGrad;
      ctx.fillRect(0, size * 0.35, size, size * 0.65);

      // 5. Gentle architectural vignette toward outer corners (subtle depth, never muddy charcoal)
      const vignetteGrad = ctx.createRadialGradient(cx, spotY, size * 0.38, cx, spotY, size * 0.88);
      vignetteGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
      vignetteGrad.addColorStop(0.55, 'rgba(42, 46, 52, 0.12)');
      vignetteGrad.addColorStop(0.82, 'rgba(34, 38, 44, 0.28)');
      vignetteGrad.addColorStop(1.0, 'rgba(22, 25, 30, 0.45)');
      ctx.fillStyle = vignetteGrad;
      ctx.fillRect(0, 0, size, size);

      // 6. Subtle tactile organic micro-noise (identical noise scale and amplitude as Classic)
      const imgData = ctx.getImageData(0, 0, size, size);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const noise = (Math.random() - 0.5) * 4.5;
        data[i] = Math.max(0, Math.min(255, data[i] + noise));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
      }
      ctx.putImageData(imgData, 0, 0);
    } else {
      // =======================================================================
      // REALITY C: DEEP OBSIDIAN CARBON-BLACK STUDIO FOR COCA-COLA ZERO SUGAR
      // Rich near-black tonal gradients with subtle graphite key falloff & zero banding.
      // =======================================================================

      const baseGrad = ctx.createLinearGradient(0, size, 0, 0);
      baseGrad.addColorStop(0.0, '#020202'); // Foreground deep carbon wet floor
      baseGrad.addColorStop(0.35, '#040404'); // Smooth black ground-to-cove blend
      baseGrad.addColorStop(0.65, '#080808'); // Core deep matte carbon-black back wall
      baseGrad.addColorStop(0.88, '#050505'); // Upper wall
      baseGrad.addColorStop(1.0, '#010101'); // True black studio ceiling vignette
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, size, size);

      // Subtle low-key neutral carbon studio halo preserving photographic depth on black (zero blue cast)
      const spotGrad = ctx.createRadialGradient(cx, spotY, 0, cx, spotY, size * 0.68);
      spotGrad.addColorStop(0.0, 'rgba(34, 32, 32, 0.34)');
      spotGrad.addColorStop(0.30, 'rgba(20, 19, 19, 0.18)');
      spotGrad.addColorStop(0.60, 'rgba(10, 10, 10, 0.06)');
      spotGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(cx, spotY, size * 0.68, 0, Math.PI * 2);
      ctx.fill();

      // Asymmetric faint neutral-crimson softbox sweep
      const sweepGrad = ctx.createRadialGradient(cx + size * 0.20, spotY - size * 0.05, 10, cx + size * 0.20, spotY - size * 0.05, size * 0.48);
      sweepGrad.addColorStop(0.0, 'rgba(38, 30, 32, 0.12)');
      sweepGrad.addColorStop(0.50, 'rgba(18, 16, 16, 0.04)');
      sweepGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.arc(cx + size * 0.20, spotY - size * 0.05, size * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // Deep pure-black peripheral vignette
      const vignetteGrad = ctx.createRadialGradient(cx, spotY, size * 0.32, cx, spotY, size * 0.86);
      vignetteGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
      vignetteGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
      vignetteGrad.addColorStop(0.85, 'rgba(0, 0, 0, 0.72)');
      vignetteGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.92)');
      ctx.fillStyle = vignetteGrad;
      ctx.fillRect(0, 0, size, size);

      const imgData = ctx.getImageData(0, 0, size, size);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const noise = (Math.random() - 0.5) * 3.0;
        data[i] = Math.max(0, Math.min(255, data[i] + noise));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
      }
      ctx.putImageData(imgData, 0, 0);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  return texture;
}

/**
 * Creates a calibrated roughness map for the cyclorama.
 * Features an imperceptible, continuous roughness gradient (~0.35 on floor to ~0.40 on wall)
 * that eliminates any sharp specular horizon or tabletop appearance while retaining
 * soft, authentic photographic grounding.
 */
export function createCycloramaRoughnessTexture(reality: RealityId): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Subtle, restrained roughness variation (NO harsh specular boundary)
    const floorRoughness = reality === 'classic' ? 90 : reality === 'diet' ? 86 : 82;
    const wallRoughness = reality === 'classic' ? 104 : reality === 'diet' ? 98 : 108;

    // Broad, continuous smooth gradient across the entire cove
    const grad = ctx.createLinearGradient(0, size, 0, 0);
    grad.addColorStop(0.0, `rgb(${floorRoughness}, ${floorRoughness}, ${floorRoughness})`);
    grad.addColorStop(0.30, `rgb(${floorRoughness}, ${floorRoughness}, ${floorRoughness})`);
    grad.addColorStop(0.70, `rgb(${wallRoughness}, ${wallRoughness}, ${wallRoughness})`);
    grad.addColorStop(1.0, `rgb(${wallRoughness}, ${wallRoughness}, ${wallRoughness})`);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

/**
 * Creates a luminous ground caustic and liquid light bloom directly underneath the can.
 * Refined to be soft and diffused, avoiding any hard circular coaster/pad appearance.
 */
export function createCausticGlowMesh(reality: RealityId): THREE.Mesh {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;

    // Soft, diffused liquid light bloom (single smooth falloff, no concentric donut ring)
    const gradPool = ctx.createRadialGradient(cx, cy, 4, cx, cy, 220);
    if (reality === 'classic') {
      gradPool.addColorStop(0.0, 'rgba(255, 50, 58, 0.50)');
      gradPool.addColorStop(0.35, 'rgba(220, 12, 26, 0.26)');
      gradPool.addColorStop(0.70, 'rgba(160, 0, 15, 0.08)');
      gradPool.addColorStop(1.0, 'rgba(120, 0, 10, 0.0)');
    } else if (reality === 'diet') {
      gradPool.addColorStop(0.0, 'rgba(220, 238, 255, 0.45)');
      gradPool.addColorStop(0.35, 'rgba(180, 208, 235, 0.22)');
      gradPool.addColorStop(0.70, 'rgba(135, 170, 205, 0.06)');
      gradPool.addColorStop(1.0, 'rgba(95, 125, 155, 0.0)');
    } else {
      gradPool.addColorStop(0.0, 'rgba(229, 9, 20, 0.34)');
      gradPool.addColorStop(0.35, 'rgba(140, 8, 16, 0.16)');
      gradPool.addColorStop(0.70, 'rgba(70, 4, 10, 0.05)');
      gradPool.addColorStop(1.0, 'rgba(20, 0, 4, 0.0)');
    }
    ctx.fillStyle = gradPool;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const geo = new THREE.PlaneGeometry(2.4, 2.4);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    opacity: 0.36,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -1.146;
  mesh.name = `CausticGlow_${reality}`;
  return mesh;
}

/**
 * Generates an energetic, bright radial studio background texture with rich color saturation
 * and micro-dithering. Used as fallback/scene background.
 */
export function createStudioBackgroundTexture(reality: RealityId): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.40;
    const rInner = 20;
    const rOuter = size * 0.65;

    const grad = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);

    if (reality === 'classic') {
      grad.addColorStop(0.0, '#b80012');
      grad.addColorStop(0.25, '#8c000d');
      grad.addColorStop(0.55, '#5c0008');
      grad.addColorStop(0.82, '#380005');
      grad.addColorStop(1.0, '#1c0002');
    } else if (reality === 'diet') {
      grad.addColorStop(0.0, '#dce0e5');
      grad.addColorStop(0.25, '#c4c9d0');
      grad.addColorStop(0.55, '#a2a7af');
      grad.addColorStop(0.82, '#7d828a');
      grad.addColorStop(1.0, '#5a5e66');
    } else {
      grad.addColorStop(0.0, '#0c0c0c');
      grad.addColorStop(0.25, '#080808');
      grad.addColorStop(0.55, '#050505');
      grad.addColorStop(0.82, '#030303');
      grad.addColorStop(1.0, '#010101');
    }

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const imgData = ctx.getImageData(0, 0, size, size);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const dither = (Math.random() - 0.5) * 3.5;
      data[i] = Math.max(0, Math.min(255, data[i] + dither));
      data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + dither));
      data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + dither));
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

/**
 * Creates a dedicated commercial campaign PMREM studio environment map.
 * Reality A: Clean commercial white softboxes to preserve white script contrast on the can,
 * with saturated red floor bounce and warm atmospheric studio fill.
 * Reality B: Clean neutral cool-white softboxes, ice-silver rims, and razor aluminum streaks.
 */
export function createStudioEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  reality: RealityId
): THREE.Texture {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  if (reality === 'classic') {
    envScene.background = new THREE.Color(0x281216);

    // Front Hero Softbox: Broad camera-axis diffuser eliminating the dark reflection gap down the hero face
    const frontBoxGeo = new THREE.PlaneGeometry(5.2, 7.5);
    const frontBoxMat = new THREE.MeshBasicMaterial({ color: 0xe2e6ee });
    const frontBox = new THREE.Mesh(frontBoxGeo, frontBoxMat);
    frontBox.position.set(0.0, 1.8, 4.2);
    frontBox.lookAt(0, 0, 0);
    envScene.add(frontBox);

    // Key Softbox: Broad commercial white softbox reflector (front-right key)
    const keyBoxGeo = new THREE.PlaneGeometry(4.8, 6.5);
    const keyBoxMat = new THREE.MeshBasicMaterial({ color: 0xf4f6fa });
    const keyBox = new THREE.Mesh(keyBoxGeo, keyBoxMat);
    keyBox.position.set(2.8, 3.0, 2.6);
    keyBox.lookAt(0, 0, 0);
    envScene.add(keyBox);

    // Fill Softbox: Warm ivory soft reflector (flank fill)
    const fillBoxGeo = new THREE.PlaneGeometry(4.2, 6.5);
    const fillBoxMat = new THREE.MeshBasicMaterial({ color: 0xf6eee6 });
    const fillBox = new THREE.Mesh(fillBoxGeo, fillBoxMat);
    fillBox.position.set(-3.2, 1.8, 1.8);
    fillBox.lookAt(0, 0, 0);
    envScene.add(fillBox);

    // Rim Kicker: Soft daylight silver top-back reflector
    const rimBoxGeo = new THREE.PlaneGeometry(6.5, 2.8);
    const rimBoxMat = new THREE.MeshBasicMaterial({ color: 0xe8ecf2 });
    const rimBox = new THREE.Mesh(rimBoxGeo, rimBoxMat);
    rimBox.position.set(0.0, 4.0, -3.2);
    rimBox.lookAt(0, 0, 0);
    envScene.add(rimBox);

    // Vertical Highlight Strip: Broad commercial softbox reflection (w = 1.2 avoids needle streaks)
    const stripGeo = new THREE.PlaneGeometry(1.2, 7.5);
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xe2e6ee });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(3.4, 0.0, 1.2);
    strip.lookAt(0, 0, 0);
    envScene.add(strip);

    // Floor Reflector: Warm Coca-Cola crimson ground bounce
    const floorGeo = new THREE.PlaneGeometry(14, 14);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x9e000c });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.5;
    envScene.add(floor);
  } else if (reality === 'diet') {
    // Bright neutral studio daylight tent eliminating dark slate reflections across silver can center
    envScene.background = new THREE.Color(0x9ea4ac);

    // Front Hero Softbox: Broad wraparound neutral diffuser illuminating brushed silver cleanly
    const frontBoxGeo = new THREE.PlaneGeometry(6.5, 8.5);
    const frontBoxMat = new THREE.MeshBasicMaterial({ color: 0xe6eaef });
    const frontBox = new THREE.Mesh(frontBoxGeo, frontBoxMat);
    frontBox.position.set(0.0, 1.5, 4.4);
    frontBox.lookAt(0, 0, 0);
    envScene.add(frontBox);

    // Key Softbox: Crisp studio softbox (controlled brightness to avoid white clipping)
    const keyBoxGeo = new THREE.PlaneGeometry(5.5, 7.0);
    const keyBoxMat = new THREE.MeshBasicMaterial({ color: 0xf2f4f7 });
    const keyBox = new THREE.Mesh(keyBoxGeo, keyBoxMat);
    keyBox.position.set(2.8, 3.0, 2.6);
    keyBox.lookAt(0, 0, 0);
    envScene.add(keyBox);

    // Fill Softbox: Neutral daylight flank fill
    const fillBoxGeo = new THREE.PlaneGeometry(5.0, 7.5);
    const fillBoxMat = new THREE.MeshBasicMaterial({ color: 0xe2e6ec });
    const fillBox = new THREE.Mesh(fillBoxGeo, fillBoxMat);
    fillBox.position.set(-3.2, 1.8, 2.0);
    fillBox.lookAt(0, 0, 0);
    envScene.add(fillBox);

    // Rim Kicker: Soft top-back reflector
    const rimBoxGeo = new THREE.PlaneGeometry(7.0, 3.2);
    const rimBoxMat = new THREE.MeshBasicMaterial({ color: 0xeceeef });
    const rimBox = new THREE.Mesh(rimBoxGeo, rimBoxMat);
    rimBox.position.set(0.0, 4.0, -3.2);
    rimBox.lookAt(0, 0, 0);
    envScene.add(rimBox);

    // Subtle Side Highlight Strip: Soft vertical metallic gradient without harsh flare
    const stripGeo = new THREE.PlaneGeometry(1.4, 7.5);
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xd8dce2 });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(3.4, 0.0, 1.2);
    strip.lookAt(0, 0, 0);
    envScene.add(strip);

    // Floor Reflector: Clean architectural pale-silver bounce (no muddy bottom shadow on aluminum)
    const floorGeo = new THREE.PlaneGeometry(14, 14);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0xb0b5bd });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.5;
    envScene.add(floor);
  } else {
    // High-contrast dark carbon studio with neutral-white edge strips & crimson rim (zero blue cast)
    envScene.background = new THREE.Color(0x0a0a0a);

    // Front Softbox: Controlled neutral diffuser revealing satin black finish & bold red typography
    const frontBoxGeo = new THREE.PlaneGeometry(4.4, 7.2);
    const frontBoxMat = new THREE.MeshBasicMaterial({ color: 0xf2f0ee });
    const frontBox = new THREE.Mesh(frontBoxGeo, frontBoxMat);
    frontBox.position.set(0.0, 1.7, 4.3);
    frontBox.lookAt(0, 0, 0);
    envScene.add(frontBox);

    // Key Softbox: Crisp studio softbox separating upper-right bevel & silver rim
    const keyBoxGeo = new THREE.PlaneGeometry(4.6, 6.4);
    const keyBoxMat = new THREE.MeshBasicMaterial({ color: 0xfaf8f6 });
    const keyBox = new THREE.Mesh(keyBoxGeo, keyBoxMat);
    keyBox.position.set(2.9, 3.0, 2.5);
    keyBox.lookAt(0, 0, 0);
    envScene.add(keyBox);

    // Fill Softbox: Neutral flank strip so the left dark silhouette separates cleanly without cool-blue tint
    const fillBoxGeo = new THREE.PlaneGeometry(4.0, 7.0);
    const fillBoxMat = new THREE.MeshBasicMaterial({ color: 0xebe8e6 });
    const fillBox = new THREE.Mesh(fillBoxGeo, fillBoxMat);
    fillBox.position.set(-3.2, 1.6, 1.8);
    fillBox.lookAt(0, 0, 0);
    envScene.add(fillBox);

    // Rim Kicker: Razor white top-back highlight framing lid & tab against dark backdrop
    const rimBoxGeo = new THREE.PlaneGeometry(6.8, 3.0);
    const rimBoxMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const rimBox = new THREE.Mesh(rimBoxGeo, rimBoxMat);
    rimBox.position.set(0.0, 4.0, -3.1);
    rimBox.lookAt(0, 0, 0);
    envScene.add(rimBox);

    // Sharp Right Edge Highlight Strip + Crimson Left Kicker for dark-on-dark separation
    const stripGeoR = new THREE.PlaneGeometry(1.1, 7.6);
    const stripMatR = new THREE.MeshBasicMaterial({ color: 0xf8f6f4 });
    const stripR = new THREE.Mesh(stripGeoR, stripMatR);
    stripR.position.set(3.4, 0.0, 0.9);
    stripR.lookAt(0, 0, 0);
    envScene.add(stripR);

    const stripGeoL = new THREE.PlaneGeometry(1.1, 7.2);
    const stripMatL = new THREE.MeshBasicMaterial({ color: 0xe50914 });
    const stripL = new THREE.Mesh(stripGeoL, stripMatL);
    stripL.position.set(-3.4, 0.0, -0.4);
    stripL.lookAt(0, 0, 0);
    envScene.add(stripL);

    // Floor Reflector: Deep obsidian with restrained crimson floor bounce
    const floorGeo = new THREE.PlaneGeometry(14, 14);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x3a0206 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.5;
    envScene.add(floor);
  }

  const envTexture = pmremGenerator.fromScene(envScene, 0.04).texture;
  pmremGenerator.dispose();

  envScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });

  return envTexture;
}

/**
 * Creates an authentic commercial tabletop contact shadow mesh with an intense
 * ambient occlusion core directly under the can base and a soft directional penumbra.
 */
export function createCampaignContactShadow(reality: RealityId): THREE.Mesh {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;

    // Directional soft penumbra lobe
    const penumbraX = cx - 16;
    const penumbraY = cy - 10;
    const gradPenumbra = ctx.createRadialGradient(penumbraX, penumbraY, 20, penumbraX, penumbraY, 175);

    if (reality === 'classic') {
      gradPenumbra.addColorStop(0.0, 'rgba(45, 0, 4, 0.55)');
      gradPenumbra.addColorStop(0.40, 'rgba(60, 0, 5, 0.28)');
      gradPenumbra.addColorStop(0.70, 'rgba(75, 0, 6, 0.10)');
      gradPenumbra.addColorStop(1.0, 'rgba(90, 0, 8, 0.0)');
    } else if (reality === 'diet') {
      gradPenumbra.addColorStop(0.0, 'rgba(18, 22, 28, 0.55)');
      gradPenumbra.addColorStop(0.40, 'rgba(24, 28, 36, 0.28)');
      gradPenumbra.addColorStop(0.70, 'rgba(32, 38, 48, 0.10)');
      gradPenumbra.addColorStop(1.0, 'rgba(40, 48, 60, 0.0)');
    } else {
      gradPenumbra.addColorStop(0.0, 'rgba(0, 0, 0, 0.72)');
      gradPenumbra.addColorStop(0.40, 'rgba(0, 0, 0, 0.40)');
      gradPenumbra.addColorStop(0.70, 'rgba(0, 0, 0, 0.14)');
      gradPenumbra.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    }

    ctx.fillStyle = gradPenumbra;
    ctx.fillRect(0, 0, size, size);

    // Intense Ambient Occlusion Core directly beneath the base chime
    const gradCore = ctx.createRadialGradient(cx, cy, 25, cx, cy, 95);
    gradCore.addColorStop(0.0, 'rgba(0, 0, 0, 0.88)');
    gradCore.addColorStop(0.50, 'rgba(0, 0, 0, 0.75)');
    gradCore.addColorStop(0.80, 'rgba(0, 0, 0, 0.28)');
    gradCore.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

    ctx.fillStyle = gradCore;
    ctx.beginPath();
    ctx.arc(cx, cy, 95, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const shadowGeo = new THREE.PlaneGeometry(2.2, 2.2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  });

  const mesh = new THREE.Mesh(shadowGeo, shadowMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -1.148;
  mesh.name = `ContactShadow_${reality}`;
  return mesh;
}
