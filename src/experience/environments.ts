import * as THREE from 'three';

export const STUDIO_FLOOR_Y = -1.03;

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
  uniform float uIsDiet;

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

    vec3 sweepTint = mix(
      vec3(0.45, 0.025, 0.040), // Warm luminous ruby highlight for Classic
      vec3(0.11, 0.12, 0.135),  // Restrained brushed-pewter studio sweep for Diet
      uIsDiet
    );
    baseCol += sweepTint * (shaftA * 0.28 + shaftB * 0.16) * wallMask;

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
export function createStudioCycloramaMesh(reality: 'classic' | 'diet'): THREE.Mesh {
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
    name: reality === 'classic' ? 'Cyclorama_ClassicCoke_Shader' : 'Cyclorama_DietCoke_Shader',
    vertexShader: CYCLORAMA_VERTEX_SHADER,
    fragmentShader: CYCLORAMA_FRAGMENT_SHADER,
    uniforms: {
      tBaseCyclorama: { value: texture },
      uTime: { value: 0.0 },
      uIsDiet: { value: reality === 'diet' ? 1.0 : 0.0 },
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
    opacity: reality === 'classic' ? 0.24 : 0.20,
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
export function createCycloramaTexture(reality: 'classic' | 'diet'): THREE.CanvasTexture {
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

    } else {
      // =======================================================================
      // REALITY B: SOPHISTICATED PLATINUM SILVER (MATCHING ARCHITECTURE TO CLASSIC)
      // Calibrated to match commercial campaign visual reference:
      // True brushed platinum silver tones (#929DAE to #363C46), zero whiteout, zero lines.
      // =======================================================================

      // 1. Continuous vertical tonal ramp in restrained smoked pewter (so bright silver can pops!)
      const baseGrad = ctx.createLinearGradient(0, size, 0, 0);
      baseGrad.addColorStop(0.0, '#2c3037'); // Foreground smoked pewter wet floor
      baseGrad.addColorStop(0.35, '#424750'); // Smooth ground-to-cove blend
      baseGrad.addColorStop(0.65, '#666c76'); // Mid brushed pewter back wall (keeps black ink legible without competing with chrome can)
      baseGrad.addColorStop(0.88, '#4c525c'); // Upper wall slate
      baseGrad.addColorStop(1.0, '#23272d'); // Deep charcoal ceiling vignette
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, size, size);

      // 2. Broad, soft, restrained upper-left platinum aura (no bright whitewash overpowering can)
      const spotGrad = ctx.createRadialGradient(cx, spotY, 0, cx, spotY, size * 0.72);
      spotGrad.addColorStop(0.0, 'rgba(156, 163, 174, 0.42)');
      spotGrad.addColorStop(0.28, 'rgba(122, 129, 139, 0.24)');
      spotGrad.addColorStop(0.58, 'rgba(82, 88, 96, 0.10)');
      spotGrad.addColorStop(0.85, 'rgba(54, 58, 66, 0.03)');
      spotGrad.addColorStop(1.0, 'rgba(26, 29, 34, 0.0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(cx, spotY, size * 0.72, 0, Math.PI * 2);
      ctx.fill();

      // 3. Asymmetric soft studio softbox reflection sweep (subtle pewter sheen)
      const sweepGrad = ctx.createRadialGradient(cx + size * 0.20, spotY - size * 0.05, 10, cx + size * 0.20, spotY - size * 0.05, size * 0.50);
      sweepGrad.addColorStop(0.0, 'rgba(126, 132, 142, 0.10)');
      sweepGrad.addColorStop(0.45, 'rgba(98, 104, 112, 0.05)');
      sweepGrad.addColorStop(1.0, 'rgba(58, 62, 68, 0.0)');
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.arc(cx + size * 0.20, spotY - size * 0.05, size * 0.50, 0, Math.PI * 2);
      ctx.fill();

      // 4. Subtle downward light dispersion
      const downGrad = ctx.createRadialGradient(cx, spotY, size * 0.10, cx, size * 0.60, size * 0.55);
      downGrad.addColorStop(0.0, 'rgba(110, 116, 126, 0.08)');
      downGrad.addColorStop(0.6, 'rgba(84, 89, 98, 0.03)');
      downGrad.addColorStop(1.0, 'rgba(50, 54, 60, 0.0)');
      ctx.fillStyle = downGrad;
      ctx.fillRect(0, size * 0.35, size, size * 0.65);

      // 5. Deep charcoal peripheral vignette matching Reality A mood contrast
      const vignetteGrad = ctx.createRadialGradient(cx, spotY, size * 0.35, cx, spotY, size * 0.85);
      vignetteGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
      vignetteGrad.addColorStop(0.55, 'rgba(16, 18, 22, 0.22)');
      vignetteGrad.addColorStop(0.82, 'rgba(10, 12, 16, 0.52)');
      vignetteGrad.addColorStop(1.0, 'rgba(5, 6, 9, 0.78)');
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
export function createCycloramaRoughnessTexture(reality: 'classic' | 'diet'): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Subtle, restrained roughness variation (NO harsh specular boundary)
    const floorRoughness = reality === 'classic' ? 90 : 86; // ~0.35 / ~0.34
    const wallRoughness = reality === 'classic' ? 104 : 98; // ~0.41 / ~0.38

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
export function createCausticGlowMesh(reality: 'classic' | 'diet'): THREE.Mesh {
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
    } else {
      gradPool.addColorStop(0.0, 'rgba(220, 238, 255, 0.45)');
      gradPool.addColorStop(0.35, 'rgba(180, 208, 235, 0.22)');
      gradPool.addColorStop(0.70, 'rgba(135, 170, 205, 0.06)');
      gradPool.addColorStop(1.0, 'rgba(95, 125, 155, 0.0)');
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
export function createStudioBackgroundTexture(reality: 'classic' | 'diet'): THREE.CanvasTexture {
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
    } else {
      grad.addColorStop(0.0, '#6e7580');
      grad.addColorStop(0.25, '#545b64');
      grad.addColorStop(0.55, '#3b4048');
      grad.addColorStop(0.82, '#262a30');
      grad.addColorStop(1.0, '#14161a');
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
  reality: 'classic' | 'diet'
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
  } else {
    envScene.background = new THREE.Color(0x22262e);

    // Front Hero Softbox: Broad camera-axis platinum diffuser eliminating the dark reflection gap down the hero face
    const frontBoxGeo = new THREE.PlaneGeometry(5.2, 7.5);
    const frontBoxMat = new THREE.MeshBasicMaterial({ color: 0xd8e0eb });
    const frontBox = new THREE.Mesh(frontBoxGeo, frontBoxMat);
    frontBox.position.set(0.0, 1.8, 4.2);
    frontBox.lookAt(0, 0, 0);
    envScene.add(frontBox);

    // Key Softbox: Clean neutral white softbox reflector (front-right key)
    const keyBoxGeo = new THREE.PlaneGeometry(4.8, 6.5);
    const keyBoxMat = new THREE.MeshBasicMaterial({ color: 0xf4f6fa });
    const keyBox = new THREE.Mesh(keyBoxGeo, keyBoxMat);
    keyBox.position.set(2.8, 3.0, 2.6);
    keyBox.lookAt(0, 0, 0);
    envScene.add(keyBox);

    // Fill Softbox: Soft cool platinum reflector (flank fill)
    const fillBoxGeo = new THREE.PlaneGeometry(4.2, 6.5);
    const fillBoxMat = new THREE.MeshBasicMaterial({ color: 0xd4dee8 });
    const fillBox = new THREE.Mesh(fillBoxGeo, fillBoxMat);
    fillBox.position.set(-3.2, 1.8, 1.8);
    fillBox.lookAt(0, 0, 0);
    envScene.add(fillBox);

    // Rim Kicker: Soft top-back reflector
    const rimBoxGeo = new THREE.PlaneGeometry(6.5, 2.8);
    const rimBoxMat = new THREE.MeshBasicMaterial({ color: 0xe8ecf2 });
    const rimBox = new THREE.Mesh(rimBoxGeo, rimBoxMat);
    rimBox.position.set(0.0, 4.0, -3.2);
    rimBox.lookAt(0, 0, 0);
    envScene.add(rimBox);

    // Vertical Highlight Strip: Broad commercial softbox reflection
    const stripGeo = new THREE.PlaneGeometry(1.2, 7.5);
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xdde2eb });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(3.4, 0.0, 1.2);
    strip.lookAt(0, 0, 0);
    envScene.add(strip);

    // Floor Reflector: Clean silver-graphite ground bounce
    const floorGeo = new THREE.PlaneGeometry(14, 14);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x58606c });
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
export function createCampaignContactShadow(reality: 'classic' | 'diet'): THREE.Mesh {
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
    } else {
      gradPenumbra.addColorStop(0.0, 'rgba(18, 22, 28, 0.55)');
      gradPenumbra.addColorStop(0.40, 'rgba(24, 28, 36, 0.28)');
      gradPenumbra.addColorStop(0.70, 'rgba(32, 38, 48, 0.10)');
      gradPenumbra.addColorStop(1.0, 'rgba(40, 48, 60, 0.0)');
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
