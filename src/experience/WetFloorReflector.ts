import * as THREE from 'three';
import type { RealityId } from './types';

const WET_FLOOR_VERTEX_SHADER = /* glsl */ `
  uniform mat4 uTextureMatrix;
  varying vec4 vProjUv;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vProjUv = uTextureMatrix * vec4(position, 1.0);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WET_FLOOR_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tReflection;
  uniform float uTime;
  uniform vec3 uGlintTint;
  uniform float uReflectStrength;
  uniform vec2 uTexelSize;

  varying vec4 vProjUv;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    if (vProjUv.w <= 0.001) discard;
    vec2 projUv = vProjUv.xy / vProjUv.w;

    // Distance from center floor directly under the can
    vec2 xz = vWorldPos.xz;
    float radialDist = length(xz * vec2(0.85, 1.05));

    // Smooth fade out radially & toward back folds so there is zero plane edge
    float radialFade = exp(-radialDist * radialDist * 0.52);
    float frontBackFade = smoothstep(-2.4, -0.8, vWorldPos.z) * (1.0 - smoothstep(1.3, 2.8, vWorldPos.z));
    float mask = radialFade * frontBackFade;
    if (mask < 0.01) discard;

    // Subtle wet-tabletop condensation micro-ripple distortion
    vec2 rippleCoord = xz * 14.0;
    float n1 = valueNoise(rippleCoord + vec2(uTime * 0.04, -uTime * 0.03)) - 0.5;
    float n2 = valueNoise(rippleCoord * 2.3 + vec2(-uTime * 0.05, uTime * 0.04)) - 0.5;
    float distScale = 0.0028 + 0.0055 * smoothstep(0.0, 1.8, radialDist);
    vec2 distortedUv = projUv + vec2(n1, n2) * distScale;

    // Soft 5-tap glossy blur (tight near base, softer farther forward)
    vec2 blurStep = uTexelSize * (1.4 + radialDist * 2.2);
    vec4 s0 = texture2D(tReflection, clamp(distortedUv, vec2(0.002), vec2(0.998)));
    vec4 s1 = texture2D(tReflection, clamp(distortedUv + vec2(blurStep.x, 0.0), vec2(0.002), vec2(0.998)));
    vec4 s2 = texture2D(tReflection, clamp(distortedUv - vec2(blurStep.x, 0.0), vec2(0.002), vec2(0.998)));
    vec4 s3 = texture2D(tReflection, clamp(distortedUv + vec2(0.0, blurStep.y), vec2(0.002), vec2(0.998)));
    vec4 s4 = texture2D(tReflection, clamp(distortedUv - vec2(0.0, blurStep.y), vec2(0.002), vec2(0.998)));

    vec4 refl = (s0 * 2.0 + s1 + s2 + s3 + s4) / 6.0;

    // Subtle wet-droplet micro-specular glints around the can base
    float dropletNoise = valueNoise(xz * 26.0);
    float glintMask = smoothstep(0.78, 0.94, dropletNoise) * exp(-radialDist * 1.15);

    // Rich glossy reflection strength falling off gracefully away from base
    float reflectionAlpha = refl.a * mask * (uReflectStrength + 0.14 * smoothstep(1.2, 0.0, radialDist));
    vec3 finalRgb = refl.rgb + uGlintTint * glintMask * 0.22;
    float finalAlpha = clamp(reflectionAlpha + glintMask * 0.14 * mask, 0.0, 0.68);

    if (finalAlpha < 0.008) discard;
    gl_FragColor = vec4(finalRgb, finalAlpha);
  }
`;

export interface WetFloorReflectorOptions {
  floorY: number;
  reality?: RealityId;
  isDiet?: boolean;
  resolution?: number;
}

const WET_FLOOR_GLINT_TINTS: Record<RealityId, THREE.Vector3> = {
  classic: new THREE.Vector3(0.95, 0.22, 0.24),
  diet: new THREE.Vector3(0.85, 0.92, 1.0),
  zero: new THREE.Vector3(0.96, 0.14, 0.20),
};

const WET_FLOOR_REFLECT_STRENGTH: Record<RealityId, number> = {
  classic: 0.48,
  diet: 0.48,
  zero: 0.56,
};

/**
 * Lightweight Planar Wet-Floor Reflection Surface.
 *
 * Renders Layer 0 product geometry (excluding scribbles/particles) onto an alpha-cleared
 * render target via a mirrored virtual camera, then composites a softly blurred,
 * condensation-rippled glossy reflection directly onto the studio floor.
 */
export class WetFloorReflector extends THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private readonly reflectionCamera: THREE.PerspectiveCamera = new THREE.PerspectiveCamera();
  private readonly textureMatrix: THREE.Matrix4 = new THREE.Matrix4();

  private readonly reflectorPlane = new THREE.Plane();
  private readonly normal = new THREE.Vector3();
  private readonly reflectorWorldPos = new THREE.Vector3();
  private readonly cameraWorldPos = new THREE.Vector3();
  private readonly rotationMatrix = new THREE.Matrix4();
  private readonly lookAtPos = new THREE.Vector3();
  private readonly clipPlane = new THREE.Vector4();
  private readonly view = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly q = new THREE.Vector4();

  private readonly savedClearColor = new THREE.Color();
  private isRendering = false;

  constructor(options: WetFloorReflectorOptions) {
    const res = options.resolution ?? 512;
    const reality: RealityId = options.reality ?? (options.isDiet ? 'diet' : 'classic');
    const geometry = new THREE.PlaneGeometry(8.5, 6.5);

    const renderTarget = new THREE.WebGLRenderTarget(res, res, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      colorSpace: THREE.LinearSRGBColorSpace,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 2,
    });

    const material = new THREE.ShaderMaterial({
      name: `WetFloorReflection_${reality}_Mat`,
      vertexShader: WET_FLOOR_VERTEX_SHADER,
      fragmentShader: WET_FLOOR_FRAGMENT_SHADER,
      uniforms: {
        tReflection: { value: renderTarget.texture },
        uTextureMatrix: { value: new THREE.Matrix4() },
        uTime: { value: 0 },
        uGlintTint: { value: WET_FLOOR_GLINT_TINTS[reality].clone() },
        uReflectStrength: { value: WET_FLOOR_REFLECT_STRENGTH[reality] },
        uTexelSize: { value: new THREE.Vector2(1 / res, 1 / res) },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });

    super(geometry, material);

    this.renderTarget = renderTarget;
    this.material.uniforms.uTextureMatrix.value = this.textureMatrix;

    this.name = `WetFloorReflector_${reality}`;
    this.rotation.x = -Math.PI / 2;
    this.position.set(0, options.floorY, 0.25);
    this.renderOrder = -10;
    this.layers.set(0);
    this.userData.excludeFromReflection = true;

    this.onBeforeRender = (renderer, scene, camera) => {
      if (this.isRendering || camera === this.reflectionCamera) return;
      if (!(camera instanceof THREE.PerspectiveCamera)) return;

      this.reflectorWorldPos.setFromMatrixPosition(this.matrixWorld);
      this.cameraWorldPos.setFromMatrixPosition(camera.matrixWorld);

      this.rotationMatrix.extractRotation(this.matrixWorld);
      this.normal.set(0, 0, 1).applyMatrix4(this.rotationMatrix);

      this.view.subVectors(this.reflectorWorldPos, this.cameraWorldPos);
      // Skip reflection if camera goes underneath the studio floor
      if (this.view.dot(this.normal) > 0) return;

      this.view.reflect(this.normal).negate().add(this.reflectorWorldPos);

      this.rotationMatrix.extractRotation(camera.matrixWorld);
      this.lookAtPos.set(0, 0, -1).applyMatrix4(this.rotationMatrix).add(this.cameraWorldPos);

      this.target.subVectors(this.reflectorWorldPos, this.lookAtPos);
      this.target.reflect(this.normal).negate().add(this.reflectorWorldPos);

      this.reflectionCamera.position.copy(this.view);
      this.reflectionCamera.up.set(0, 1, 0).applyMatrix4(this.rotationMatrix).reflect(this.normal);
      this.reflectionCamera.lookAt(this.target);

      this.reflectionCamera.fov = camera.fov;
      this.reflectionCamera.aspect = camera.aspect;
      this.reflectionCamera.near = camera.near;
      this.reflectionCamera.far = camera.far;
      this.reflectionCamera.updateMatrixWorld();
      this.reflectionCamera.projectionMatrix.copy(camera.projectionMatrix);

      // Update projective texture matrix
      this.textureMatrix.set(
        0.5, 0.0, 0.0, 0.5,
        0.0, 0.5, 0.0, 0.5,
        0.0, 0.0, 0.5, 0.5,
        0.0, 0.0, 0.0, 1.0
      );
      this.textureMatrix.multiply(this.reflectionCamera.projectionMatrix);
      this.textureMatrix.multiply(this.reflectionCamera.matrixWorldInverse);
      this.textureMatrix.multiply(this.matrixWorld);

      // Oblique near-plane clipping along floor surface
      this.reflectorPlane.setFromNormalAndCoplanarPoint(this.normal, this.reflectorWorldPos);
      this.reflectorPlane.applyMatrix4(this.reflectionCamera.matrixWorldInverse);
      this.clipPlane.set(
        this.reflectorPlane.normal.x,
        this.reflectorPlane.normal.y,
        this.reflectorPlane.normal.z,
        this.reflectorPlane.constant
      );

      const proj = this.reflectionCamera.projectionMatrix;
      this.q.x = (Math.sign(this.clipPlane.x) + proj.elements[8]) / proj.elements[0];
      this.q.y = (Math.sign(this.clipPlane.y) + proj.elements[9]) / proj.elements[5];
      this.q.z = -1.0;
      this.q.w = (1.0 + proj.elements[10]) / proj.elements[14];

      this.clipPlane.multiplyScalar(2.0 / this.clipPlane.dot(this.q));
      proj.elements[2] = this.clipPlane.x;
      proj.elements[6] = this.clipPlane.y;
      proj.elements[10] = this.clipPlane.z + 1.0 - 0.003;
      proj.elements[14] = this.clipPlane.w;

      // Render reflected Layer 0 hero objects against transparent alpha=0
      this.isRendering = true;
      this.visible = false;

      const hiddenObjects: THREE.Object3D[] = [];
      scene.traverse((obj) => {
        if (obj !== this && obj.visible && obj.userData.excludeFromReflection === true) {
          obj.visible = false;
          hiddenObjects.push(obj);
        }
      });

      const prevRenderTarget = renderer.getRenderTarget();
      const prevBg = scene.background;
      const prevXr = renderer.xr.enabled;
      const prevShadowAuto = renderer.shadowMap.autoUpdate;
      renderer.getClearColor(this.savedClearColor);
      const prevClearAlpha = renderer.getClearAlpha();

      this.reflectionCamera.layers.set(0);
      scene.background = null;
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(this.renderTarget);
      renderer.setClearColor(0x000000, 0.0);
      renderer.state.buffers.depth.setMask(true);
      renderer.clear();
      renderer.render(scene, this.reflectionCamera);

      // Restore full renderer & scene state
      scene.background = prevBg;
      renderer.setClearColor(this.savedClearColor, prevClearAlpha);
      renderer.xr.enabled = prevXr;
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.setRenderTarget(prevRenderTarget);

      for (const obj of hiddenObjects) {
        obj.visible = true;
      }
      this.visible = true;
      this.isRendering = false;
    };
  }

  public updateTime(timeSec: number): void {
    this.material.uniforms.uTime.value = timeSec;
  }

  public dispose(): void {
    this.renderTarget.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
