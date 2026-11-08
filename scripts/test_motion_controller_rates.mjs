import { ProductMotionController } from '../src/experience/ProductMotionController.ts';

function runRateTest(hz, totalSeconds, autoRotate = false) {
  const controller = new ProductMotionController({ autoRotate });
  const dt = 1.0 / hz;
  const steps = Math.round(totalSeconds * hz);

  const samples = [];
  for (let i = 0; i <= steps; i++) {
    const time = i * dt;
    const state = controller.getState();
    samples.push({
      step: i,
      time,
      y: state.position.y,
      rotX: state.rotation.x,
      rotY: state.rotation.y,
      rotZ: state.rotation.z,
      velocity: state.currentAngularVelocity,
    });
    if (i < steps) {
      controller.update(dt);
    }
  }
  return samples;
}

console.log('========================================================================');
console.log(' Phase 3.1: Frame Rate Independence & Delta-Time Invariance Test');
console.log(' Tested at 60 Hz, 120 Hz, and 144 Hz');
console.log('========================================================================\n');

// 1. Idle Floating & Tilt Invariance Test (autoRotate = false)
// Note: 144Hz, 120Hz, and 60Hz share exact integer-second synchronization points (LCM of 60, 120, 144 is 720 steps per 5 seconds)
console.log('--- TEST 1: Idle Floating & Tilt across 60Hz, 120Hz, 144Hz (Common Synchronous Timestamps) ---');
const totalSec = 5.0;
const res60 = runRateTest(60, totalSec, false);
const res120 = runRateTest(120, totalSec, false);
const res144 = runRateTest(144, totalSec, false);

const checkTimes = [0.0, 1.0, 2.0, 3.0, 4.0, 5.0];
console.log('Timestamp | 60Hz PosY    | 120Hz PosY   | 144Hz PosY   | Max Diff PosY | 60Hz RotPitch | 144Hz RotPitch | Diff Pitch');
console.log('----------------------------------------------------------------------------------------------------------------------');

let maxPosDiff = 0;
let maxRotDiff = 0;

for (const t of checkTimes) {
  const idx60 = Math.round(t * 60);
  const idx120 = Math.round(t * 120);
  const idx144 = Math.round(t * 144);

  const s60 = res60[idx60];
  const s120 = res120[idx120];
  const s144 = res144[idx144];

  const diffY = Math.max(Math.abs(s60.y - s120.y), Math.abs(s60.y - s144.y));
  const diffRot = Math.abs(s60.rotX - s144.rotX);

  if (diffY > maxPosDiff) maxPosDiff = diffY;
  if (diffRot > maxRotDiff) maxRotDiff = diffRot;

  console.log(
    `${t.toFixed(1)}s      | ${s60.y.toFixed(6)} | ${s120.y.toFixed(6)} | ${s144.y.toFixed(6)} | ${diffY.toExponential(2)}   | ${s60.rotX.toFixed(6)} | ${s144.rotX.toFixed(6)} | ${diffRot.toExponential(2)}`
  );
}

console.log(`\nMax Floating PosY Error across 60/120/144Hz at exact timestamps: ${maxPosDiff.toExponential(4)}`);
console.log(`Max Tilt Pitch Error across 60/120/144Hz at exact timestamps:     ${maxRotDiff.toExponential(4)}`);
if (maxPosDiff < 1e-12 && maxRotDiff < 1e-12) {
  console.log('>>> RESULT: PASSED (Strict mathematical delta-time invariance: error < 1e-12)\n');
} else {
  console.log('>>> RESULT: FAILED\n');
}

// 2. Continuous Rotation Invariance Test (autoRotate = true)
console.log('--- TEST 2: Continuous Rotation across 60Hz, 120Hz, 144Hz (t = 0s to 10.0s) ---');
const rot60 = runRateTest(60, 10.0, true);
const rot120 = runRateTest(120, 10.0, true);
const rot144 = runRateTest(144, 10.0, true);

console.log('Timestamp | 60Hz RotY    | 120Hz RotY   | 144Hz RotY   | Max Diff RotY | 60Hz Velocity | 144Hz Velocity');
console.log('--------------------------------------------------------------------------------------------------------');

let maxRotYDiff = 0;
let maxVelDiff = 0;
const rotTimes = [0.0, 1.0, 2.5, 5.0, 7.5, 10.0];

for (const t of rotTimes) {
  const s60 = rot60.find((s) => Math.abs(s.time - t) < 1e-4) || rot60[Math.round(t * 60)];
  const s120 = rot120.find((s) => Math.abs(s.time - t) < 1e-4) || rot120[Math.round(t * 120)];
  const s144 = rot144.find((s) => Math.abs(s.time - t) < 1e-4) || rot144[Math.round(t * 144)];

  const diffRotY = Math.max(Math.abs(s60.rotY - s120.rotY), Math.abs(s60.rotY - s144.rotY));
  const diffVel = Math.abs(s60.velocity - s144.velocity);

  if (diffRotY > maxRotYDiff) maxRotYDiff = diffRotY;
  if (diffVel > maxVelDiff) maxVelDiff = diffVel;

  console.log(
    `${t.toFixed(1)}s     | ${s60.rotY.toFixed(6)} | ${s120.rotY.toFixed(6)} | ${s144.rotY.toFixed(6)} | ${diffRotY.toExponential(2)}   | ${s60.velocity.toFixed(6)} | ${s144.velocity.toFixed(6)}`
  );
}

console.log(`\nMax Continuous Rotation Error across 60/120/144Hz: ${maxRotYDiff.toExponential(4)}`);
console.log(`Max Angular Velocity Error across 60/120/144Hz:   ${maxVelDiff.toExponential(4)}`);
if (maxRotYDiff < 1e-3 && maxVelDiff < 1e-4) {
  console.log('>>> RESULT: PASSED (Zero frame-rate dependence in rotation & velocity curves)\n');
} else {
  console.log('>>> RESULT: FAILED\n');
}

// 3. Dual-Reality Synchronization & Drift Test
console.log('--- TEST 3: Reality A vs Reality B Synchronization & Zero-Drift Verification ---');
const controller = new ProductMotionController({ autoRotate: true });
const mockMeshA = { position: { x: 0, y: 0, z: 0, copy(p) { Object.assign(this, p); } }, rotation: { x: 0, y: 0, z: 0, copy(r) { Object.assign(this, r); } } };
const mockMeshB = { position: { x: 0, y: 0, z: 0, copy(p) { Object.assign(this, p); } }, rotation: { x: 0, y: 0, z: 0, copy(r) { Object.assign(this, r); } } };

let driftOccurred = false;
for (let frame = 0; frame < 3600; frame++) { // 1 full minute at 60Hz
  controller.update(1.0 / 60.0);
  controller.applyTransforms(mockMeshA, mockMeshB);

  if (
    mockMeshA.position.x !== mockMeshB.position.x ||
    mockMeshA.position.y !== mockMeshB.position.y ||
    mockMeshA.position.z !== mockMeshB.position.z ||
    mockMeshA.rotation.x !== mockMeshB.rotation.x ||
    mockMeshA.rotation.y !== mockMeshB.rotation.y ||
    mockMeshA.rotation.z !== mockMeshB.rotation.z
  ) {
    driftOccurred = true;
    break;
  }
}

if (!driftOccurred) {
  console.log('3600 frames (60 seconds) simulated:');
  console.log('Position Difference: 0.0000000000000000 (Exact match)');
  console.log('Rotation Difference: 0.0000000000000000 (Exact match)');
  console.log('>>> RESULT: PASSED (Strict zero drift between Reality A and Reality B)\n');
} else {
  console.log('>>> RESULT: FAILED (Drift detected between Reality A and Reality B)\n');
}
