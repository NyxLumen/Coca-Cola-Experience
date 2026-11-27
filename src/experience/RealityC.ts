import * as THREE from 'three';
import { createRealityCMaterial, type RealityTextures } from './materials';
import {
  createStudioCycloramaMesh,
  createCausticGlowMesh,
  createCampaignContactShadow,
  createStudioBackgroundTexture,
  STUDIO_FLOOR_Y,
} from './environments';
import { WetFloorReflector } from './WetFloorReflector';

/**
 * Reality C: Coca-Cola Zero Sugar studio scene.
 *
 * Deep obsidian carbon-black infinity cove with high-contrast rim & flank strip
 * lighting so the satin-black can and crimson lettering separate cleanly against black.
 */
export class RealityC {
  public scene: THREE.Scene;
  public canMesh: THREE.Mesh;
  public cyclorama: THREE.Mesh;
  public causticGlow: THREE.Mesh;
  public contactShadow: THREE.Mesh;
  public wetFloor: WetFloorReflector;
  public material: THREE.MeshPhysicalMaterial;
  private bgTexture: THREE.CanvasTexture;

  public keyLight: THREE.DirectionalLight;
  public fillLight: THREE.DirectionalLight;
  public rimLightTop: THREE.DirectionalLight;
  public rimLightFlank: THREE.DirectionalLight;
  public specularStrip: THREE.DirectionalLight;
  public crimsonKicker: THREE.DirectionalLight;
  public backdropSpot: THREE.SpotLight;
  public ambientLight: THREE.AmbientLight;
  public stageAmbient: THREE.AmbientLight;

  constructor(
    canonicalGeometry: THREE.BufferGeometry,
    textures: RealityTextures,
    envTexture: THREE.Texture
  ) {
    this.scene = new THREE.Scene();
    this.scene.name = 'RealityC_CokeZero';

    // 1. Deep Obsidian Carbon-Black Studio Background Texture
    this.bgTexture = createStudioBackgroundTexture('zero');
    this.scene.background = this.bgTexture;

    // 2. High-Contrast Dark Studio PMREM Reflections with Crisp White Silhouette Strips
    this.scene.environment = envTexture;
    this.scene.environmentIntensity = 1.25;

    // 3. Seamless Deep Black Cyclorama Infinity Cove
    this.cyclorama = createStudioCycloramaMesh('zero');
    this.cyclorama.layers.set(1);
    this.scene.add(this.cyclorama);

    // 4. Ground Caustic Glow disabled for clean floating presentation
    this.causticGlow = createCausticGlowMesh('zero');
    this.causticGlow.layers.set(0);
    this.causticGlow.visible = false;
    this.scene.add(this.causticGlow);

    // 5. Contact Shadow disabled; obsidian wet-floor reflection grounds the can
    this.contactShadow = createCampaignContactShadow('zero');
    this.contactShadow.layers.set(0);
    this.contactShadow.visible = false;
    this.scene.add(this.contactShadow);

    this.wetFloor = new WetFloorReflector({
      floorY: STUDIO_FLOOR_Y + 0.002,
      reality: 'zero',
    });
    this.scene.add(this.wetFloor);

    // 6. Canonical PBR Can Mesh with Identical Dynamic Hero Orientation
    this.material = createRealityCMaterial(textures);
    this.canMesh = new THREE.Mesh(canonicalGeometry, this.material);
    this.canMesh.name = 'CokeCan_RealityC';
    this.canMesh.castShadow = true;
    this.canMesh.receiveShadow = true;
    this.canMesh.layers.set(0);

    // Exact identical transform as Realities A and B ensuring 1:1 fluid portal alignment
    this.canMesh.position.set(0.0, 0.05, 0.0);
    this.canMesh.rotation.set(0.06, 0.38, -0.19);
    this.canMesh.scale.set(1.0, 1.0, 1.0);
    this.scene.add(this.canMesh);

    // 7. Dramatic Obsidian Studio Lighting Rig
    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
    this.keyLight.position.set(1.8, 3.2, 3.0);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    this.keyLight.shadow.radius = 5.5;
    this.keyLight.shadow.blurSamples = 14;

    const shadowD = 1.25;
    this.keyLight.shadow.camera.left = -shadowD;
    this.keyLight.shadow.camera.right = shadowD;
    this.keyLight.shadow.camera.top = shadowD * 1.15;
    this.keyLight.shadow.camera.bottom = -shadowD * 1.15;
    this.keyLight.shadow.camera.near = 1.6;
    this.keyLight.shadow.camera.far = 8.8;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.layers.set(0);
    this.scene.add(this.keyLight);

    // Layer 1 Backdrop Spot & Ambient kept ultra-low so backdrop reads truly black (zero blue tint)
    this.backdropSpot = new THREE.SpotLight(0x2a080c, 0.22, 20, Math.PI / 1.7, 1.0);
    this.backdropSpot.position.set(0.0, 0.6, -0.6);
    this.backdropSpot.target.position.set(0.0, 0.8, -3.5);
    this.backdropSpot.layers.set(1);
    this.scene.add(this.backdropSpot);
    this.scene.add(this.backdropSpot.target);

    this.stageAmbient = new THREE.AmbientLight(0xffffff, 0.16);
    this.stageAmbient.layers.set(1);
    this.scene.add(this.stageAmbient);

    // Neutral-white front fill clarifying the satin-black finish & bold crimson graphics
    this.fillLight = new THREE.DirectionalLight(0xf4f2f0, 1.45);
    this.fillLight.position.set(-1.8, 1.8, 3.0);
    this.fillLight.layers.set(0);
    this.scene.add(this.fillLight);

    // Razor white top rim separating metallic aluminum lid from deep black background
    this.rimLightTop = new THREE.DirectionalLight(0xffffff, 3.1);
    this.rimLightTop.position.set(0.0, 3.8, -2.4);
    this.rimLightTop.layers.set(0);
    this.scene.add(this.rimLightTop);

    // Crisp right specular strip & left neutral flank kicker carving out the dark cylinder
    this.specularStrip = new THREE.DirectionalLight(0xffffff, 2.4);
    this.specularStrip.position.set(3.2, 0.1, 0.9);
    this.specularStrip.layers.set(0);
    this.scene.add(this.specularStrip);

    this.rimLightFlank = new THREE.DirectionalLight(0xf6f2f2, 2.0);
    this.rimLightFlank.position.set(-3.2, 0.2, -0.8);
    this.rimLightFlank.layers.set(0);
    this.scene.add(this.rimLightFlank);

    // Crimson edge kicker echoing Coke Zero Red accent identity
    this.crimsonKicker = new THREE.DirectionalLight(0xf40009, 0.85);
    this.crimsonKicker.position.set(2.4, -1.6, 1.2);
    this.crimsonKicker.layers.set(0);
    this.scene.add(this.crimsonKicker);

    this.ambientLight = new THREE.AmbientLight(0x2a2626, 0.52);
    this.ambientLight.layers.set(0);
    this.scene.add(this.ambientLight);
  }

  public updateMaterialTextures(textures: RealityTextures): void {
    this.material.map = textures.diffuse;
    this.material.normalMap = textures.normal;
    this.material.roughnessMap = textures.metallicRoughness;
    this.material.metalnessMap = textures.metallicRoughness;
    this.material.needsUpdate = true;
  }

  public dispose(): void {
    this.material.dispose();
    this.bgTexture.dispose();
    this.stageAmbient.dispose();
    this.cyclorama.geometry.dispose();
    if (Array.isArray(this.cyclorama.material)) {
      this.cyclorama.material.forEach((m) => m.dispose());
    } else {
      this.cyclorama.material.dispose();
    }
    this.causticGlow.geometry.dispose();
    (this.causticGlow.material as THREE.Material).dispose();
    this.wetFloor.dispose();
    this.contactShadow.geometry.dispose();
    if (Array.isArray(this.contactShadow.material)) {
      this.contactShadow.material.forEach((m) => m.dispose());
    } else {
      this.contactShadow.material.dispose();
    }
  }
}
