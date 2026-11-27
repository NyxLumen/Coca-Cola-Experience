import * as THREE from 'three';
import { createRealityBMaterial, type RealityTextures } from './materials';
import {
  createStudioCycloramaMesh,
  createCausticGlowMesh,
  createCampaignContactShadow,
  createStudioBackgroundTexture,
  STUDIO_FLOOR_Y,
} from './environments';
import { WetFloorReflector } from './WetFloorReflector';

export class RealityB {
  public scene: THREE.Scene;
  public canMesh: THREE.Mesh;
  public cyclorama: THREE.Mesh;
  public causticGlow: THREE.Mesh;
  public contactShadow: THREE.Mesh;
  public wetFloor: WetFloorReflector;
  public material: THREE.MeshPhysicalMaterial;
  private bgTexture: THREE.CanvasTexture;

  // Commercial Studio Lighting Rig
  public keyLight: THREE.DirectionalLight;
  public fillLight: THREE.DirectionalLight;
  public rimLightTop: THREE.DirectionalLight;
  public rimLightFlank: THREE.DirectionalLight;
  public specularStrip: THREE.DirectionalLight;
  public backdropSpot: THREE.SpotLight;
  public ambientLight: THREE.AmbientLight;
  public stageAmbient: THREE.AmbientLight;

  constructor(
    canonicalGeometry: THREE.BufferGeometry,
    textures: RealityTextures,
    envTexture: THREE.Texture
  ) {
    this.scene = new THREE.Scene();
    this.scene.name = 'RealityB_DietCoke';

    // 1. Dedicated Bright Platinum Silver Background Texture
    this.bgTexture = createStudioBackgroundTexture('diet');
    this.scene.background = this.bgTexture;

    // 2. High-key bright studio wraparound tent reflections (clean brushed aluminum without dark slate gaps)
    this.scene.environment = envTexture;
    this.scene.environmentIntensity = 1.05;

    // 3. Seamless Brushed Platinum Silver Cyclorama Infinity Cove (NOT plain white!)
    this.cyclorama = createStudioCycloramaMesh('diet');
    this.cyclorama.layers.set(1);
    this.scene.add(this.cyclorama);

    // 4. Ground Caustic Glow disabled for clean floating presentation
    this.causticGlow = createCausticGlowMesh('diet');
    this.causticGlow.layers.set(0);
    this.causticGlow.visible = false;
    this.scene.add(this.causticGlow);

    // 5. Contact Shadow disabled; glossy planar wet-floor reflection grounds the can
    this.contactShadow = createCampaignContactShadow('diet');
    this.contactShadow.layers.set(0);
    this.contactShadow.visible = false;
    this.scene.add(this.contactShadow);

    this.wetFloor = new WetFloorReflector({
      floorY: STUDIO_FLOOR_Y + 0.002,
      isDiet: true,
    });
    this.scene.add(this.wetFloor);

    // 6. Canonical PBR Can Mesh with Identical Dynamic Hero Orientation
    this.material = createRealityBMaterial(textures);
    this.canMesh = new THREE.Mesh(canonicalGeometry, this.material);
    this.canMesh.name = 'CokeCan_RealityB';
    this.canMesh.castShadow = true;
    this.canMesh.receiveShadow = true;
    this.canMesh.layers.set(0);

    // Exact identical transform as Reality A ensuring seamless fluid composite
    this.canMesh.position.set(0.0, 0.05, 0.0);
    this.canMesh.rotation.set(0.06, 0.38, -0.19);
    this.canMesh.scale.set(1.0, 1.0, 1.0);
    this.scene.add(this.canMesh);

    // 7. Crisp Matte-Satin Architectural Lighting Rig (even bright aluminum without white hotspot clip)
    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
    this.keyLight.position.set(1.8, 3.2, 3.0);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    this.keyLight.shadow.radius = 5.5;
    this.keyLight.shadow.blurSamples = 14;

    // Matching tuned shadow frustum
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

    // Backdrop Spotlight: Positioned on Layer 1 illuminating ONLY the cyclorama wall behind the can
    // Soft, broad cool platinum diffused aura (NO harsh white hotspot!)
    this.backdropSpot = new THREE.SpotLight(0xa8b8c8, 0.25, 20, Math.PI / 1.7, 1.0);
    this.backdropSpot.position.set(0.0, 0.6, -0.6);
    this.backdropSpot.target.position.set(0.0, 0.8, -3.5);
    this.backdropSpot.layers.set(1);
    this.scene.add(this.backdropSpot);
    this.scene.add(this.backdropSpot.target);

    // Stage Ambient: Dedicated soft ambient on Layer 1 for cyclorama texture clarity
    this.stageAmbient = new THREE.AmbientLight(0xffffff, 0.28);
    this.stageAmbient.layers.set(1);
    this.scene.add(this.stageAmbient);

    // Fill Light: Broad clean neutral studio fill wrapping left & center body evenly
    this.fillLight = new THREE.DirectionalLight(0xf2f4f7, 1.45);
    this.fillLight.position.set(-1.8, 1.8, 3.0);
    this.fillLight.layers.set(0);
    this.scene.add(this.fillLight);

    // Rim Light Top: Refined top rim separating lid and tab without clipping white
    this.rimLightTop = new THREE.DirectionalLight(0xffffff, 1.85);
    this.rimLightTop.position.set(0.0, 3.8, -2.5);
    this.rimLightTop.layers.set(0);
    this.scene.add(this.rimLightTop);

    // Specular Strip: Gentle flank highlight preserving crisp "Diet" & red script contrast
    this.specularStrip = new THREE.DirectionalLight(0xffffff, 1.0);
    this.specularStrip.position.set(3.2, 0.1, 0.8);
    this.specularStrip.layers.set(0);
    this.scene.add(this.specularStrip);

    // Flank Kicker: Clean daylight kicker defining left silhouette
    this.rimLightFlank = new THREE.DirectionalLight(0xeef1f5, 1.25);
    this.rimLightFlank.position.set(-3.2, 0.0, -1.0);
    this.rimLightFlank.layers.set(0);
    this.scene.add(this.rimLightFlank);

    // Ambient: Crisp high-key studio bounce preventing muddy shadows
    this.ambientLight = new THREE.AmbientLight(0xd8dce2, 0.55);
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
