import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { RealityId, TextureTier } from './types';

export interface LoadedAssets {
  canonicalGeometry: THREE.BufferGeometry;
  canDimensions: THREE.Vector3;
  texturesA: {
    diffuse: THREE.Texture;
    normal: THREE.Texture;
    metallicRoughness: THREE.Texture;
  };
  texturesB: {
    diffuse: THREE.Texture;
    normal: THREE.Texture;
    metallicRoughness: THREE.Texture;
  };
  texturesC: {
    diffuse: THREE.Texture;
    normal: THREE.Texture;
    metallicRoughness: THREE.Texture;
  };
}

interface NetworkInfoLike {
  saveData?: boolean;
  effectiveType?: string;
}

/**
 * Picks an optimal texture tier (1k / 2k / 4k) from effective viewport pixels,
 * device connection hints, and optional WebGL MAX_TEXTURE_SIZE limit.
 */
export function resolveAdaptiveTextureTier(maxTextureSize?: number): TextureTier {
  if (typeof window === 'undefined') return '2k';

  const nav = navigator as Navigator & { connection?: NetworkInfoLike };
  const conn = nav.connection;
  if (conn?.saveData) return '1k';
  if (
    conn?.effectiveType === 'slow-2g' ||
    conn?.effectiveType === '2g' ||
    conn?.effectiveType === '3g'
  ) {
    return '1k';
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const effectivePx = Math.max(window.innerWidth, window.innerHeight) * dpr;

  if (effectivePx < 1200) return '1k';
  if (effectivePx >= 2800 && (maxTextureSize === undefined || maxTextureSize >= 4096)) {
    return '4k';
  }
  return '2k';
}

export class AssetManager {
  private gltfLoader: GLTFLoader;
  private textureLoader: THREE.TextureLoader;
  private textureCache: Map<string, THREE.Texture> = new Map();
  private canonicalGeometry: THREE.BufferGeometry | null = null;
  private canDimensions: THREE.Vector3 = new THREE.Vector3();

  constructor() {
    this.gltfLoader = new GLTFLoader();
    this.textureLoader = new THREE.TextureLoader();
  }

  public getTexture(path: string, isColor: boolean = false): THREE.Texture {
    if (this.textureCache.has(path)) {
      return this.textureCache.get(path)!;
    }
    const texture = this.textureLoader.load(path);
    texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    // CRITICAL: glTF UV convention requires flipY = false to match UV mapping
    texture.flipY = false;
    // Phase 2D: Apply 16x anisotropic filtering on product textures for oblique sharpness
    texture.anisotropy = 16;
    this.textureCache.set(path, texture);
    return texture;
  }

  public async loadAll(tier: TextureTier = '2k'): Promise<LoadedAssets> {
    const glbPromise = new Promise<{ geom: THREE.BufferGeometry; dims: THREE.Vector3 }>((resolve, reject) => {
      this.gltfLoader.load(
        '/models/coke-can.glb',
        (gltf) => {
          let foundMesh: THREE.Mesh | null = null;
          gltf.scene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh && !foundMesh) {
              foundMesh = child as THREE.Mesh;
            }
          });

          if (!foundMesh) {
            reject(new Error('No mesh found in canonical coke-can.glb'));
            return;
          }

          const mesh = foundMesh as THREE.Mesh;
          const geom = mesh.geometry.clone();

          geom.computeBoundingBox();
          const bbox = geom.boundingBox!;
          const dims = new THREE.Vector3();
          bbox.getSize(dims);

          this.canonicalGeometry = geom;
          this.canDimensions.copy(dims);
          resolve({ geom, dims });
        },
        undefined,
        (err) => reject(err)
      );
    });

    const { geom, dims } = await glbPromise;

    // Load textures according to tier
    const texturesA = this.loadProductTextures('classic', tier);
    const texturesB = this.loadProductTextures('diet', tier);
    const texturesC = this.loadProductTextures('zero', tier);

    return {
      canonicalGeometry: geom,
      canDimensions: dims,
      texturesA,
      texturesB,
      texturesC,
    };
  }

  public loadProductTextures(product: RealityId, tier: TextureTier) {
    return {
      diffuse: this.getTexture(`/textures/${tier}/coke_${product}_diffuse_${tier}.webp`, true),
      normal: this.getTexture(`/textures/${tier}/coke_normal_${tier}.webp`, false),
      metallicRoughness: this.getTexture(`/textures/${tier}/coke_metallic_roughness_${tier}.webp`, false),
    };
  }

  public getGeometry(): THREE.BufferGeometry | null {
    return this.canonicalGeometry;
  }

  public getDimensions(): THREE.Vector3 {
    return this.canDimensions;
  }

  public dispose(): void {
    this.textureCache.forEach((tex) => tex.dispose());
    this.textureCache.clear();
    if (this.canonicalGeometry) {
      this.canonicalGeometry.dispose();
      this.canonicalGeometry = null;
    }
  }
}
