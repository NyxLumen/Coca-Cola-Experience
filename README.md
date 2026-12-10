# Coca-Cola 3D Experience

An interactive 3D web experience built with React, TypeScript, and Three.js where **Coca-Cola Original**, **Diet Coke**, and **Coca-Cola Zero Sugar** inhabit a single, continuous 3D coordinate space. A GPU Navier-Stokes fluid simulation drives a real-time portal compositor, seamlessly revealing one reality inside another alongside synchronized lighting, studio cycloramas, 3D scribble accents, and masked editorial typography.

---

## Key Features

- **Three Synchronized 3D Realities** (`classic`, `diet`, `zero`):
  - **Coca-Cola Original (`RealityA`)**: Signature warm red studio cyclorama, glossy lighting, and soft atmospheric particles.
  - **Diet Coke (`RealityB`)**: High-key matte-silver studio, cooler specular highlights, and wet floor reflections (`WetFloorReflector`).
  - **Coca-Cola Zero Sugar (`RealityC`)**: High-contrast near-black studio punctuated by crimson rim lighting and particles.
- **GPU Fluid Simulation & Cyclic Portal Compositor**:
  - Custom Eulerian Navier-Stokes solver (`src/fluid/FluidSimulation.ts`) with pointer splats and idle vortices.
  - Full-screen GLSL compositor (`src/experience/Compositor.ts`) blending offscreen `WebGLRenderTarget`s for the active base reality and next portal reality, complete with chromatic aberration and organic boundary perturbation.
  - Automatic 12-second cyclic transition and on-demand edge-to-edge zigzag fluid brush wipes.
- **Synchronized Motion & 3D Accents**:
  - Shared `ProductMotionController` keeps floating oscillation and bounded pendulum auto-rotation locked across all realities.
  - `BackgroundAtmosphereSystem` and `ScribbleAccentSystem` render reality-specific particles and 3D scribble motifs.
- **Editorial Hero UI & Intro Reveal**:
  - Pure-black traced Coca-Cola loading screen (`LoadingIntroOverlay`) that exits via a zigzag fluid reveal.
  - Pixel-masked editorial hero overlay (`HeroEditorialOverlay`) with procedural hand-brushed lettering (`handwrittenBrushSystem`), `EN` / `ES` / `FR` localization, navigation drawer, and variant beat controls.

---

## Tech Stack

- **Framework**: React 19 + TypeScript (`~6.0`)
- **Bundler**: Vite (`^8.3`)
- **3D & Shaders**: Three.js (`^0.187`) — `OrbitControls`, custom GLSL `ShaderMaterial`s, offscreen `WebGLRenderTarget` compositing, VSM shadows
- **Typography**: `@fontsource/anton`, `@fontsource/caveat`, `@fontsource/plus-jakarta-sans`
- **Linting**: `oxlint`

---

## Application Views

Routes can be accessed via path or query parameter (`src/App.tsx`):

| Route | Query Alternative | Description |
| :--- | :--- | :--- |
| `/` | — | Public editorial 3D experience (camera locked by default) |
| `/debug` | `?debug=1` or `?view=debug` | Developer telemetry & compositor/fluid tuning workspace (press `H` to toggle HUD) |
| `/viewer` | `?view=viewer` | Standalone 3D asset validation viewer with `1k` / `2k` / `4k` texture tiers |
| `/phase0` | `?view=phase0` | Creative direction & product metadata overview |

---

## Project Structure

```text
src/
├── App.tsx                       # View-mode routing (experience, debug, viewer, phase0)
├── data/products.ts              # Product metadata, palettes, and atmosphere definitions
├── components/                   # Coca-Cola SVG/logo components
├── experience/
│   ├── ExperienceEngine.ts       # Main Three.js loop, realities, cyclic zigzag transitions
│   ├── Compositor.ts             # Dual-reality & masked UI GLSL compositor
│   ├── RealityA.ts / B.ts / C.ts # Original, Diet, and Zero Sugar 3D studio scenes
│   ├── environments.ts           # Procedural studio cycloramas & environment maps
│   ├── materials.ts              # Calibrated PBR can materials & texture tier loading
│   ├── AssetManager.ts           # GLB model & texture loader
│   ├── ProductMotionController.ts# Shared idle float & bounded pendulum rotation
│   ├── TransitionChoreographer.ts# Transition phase & coverage state machine
│   ├── BackgroundAtmosphereSystem.ts
│   ├── ScribbleAccentSystem.ts
│   ├── WetFloorReflector.ts
│   ├── HeroEditorialOverlay.tsx  # Editorial UI, localization, and masked canvas layers
│   ├── LoadingIntroOverlay.tsx   # Traced logo loading intro
│   └── DualRealityExperience.tsx # Experience container & debug HUD
├── fluid/                        # GPU Navier-Stokes fluid solver & shaders
└── viewer/                       # 3D asset validation viewer
public/
├── models/coke-can.glb           # Canonical 3D can asset
└── textures/{1k,2k,4k}/          # Diffuse, metallic-roughness, mask, and normal maps
scripts/                          # Asset processing, texture optimization, and visual audit scripts
```

---

## Development

### Install Dependencies
```bash
npm install
```

### Start Development Server
```bash
npm run dev
```

### Typecheck & Production Build
```bash
npm run build
```

### Lint
```bash
npm run lint
```

### Preview Production Build
```bash
npm run preview
```
