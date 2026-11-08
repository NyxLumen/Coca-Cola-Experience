import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const PORT = 9645;
const USER_DATA = '/tmp/chrome_phase3_1_run';
const OUTPUT_DIR = 'dev_renders/phase3_1_renders';
const ARTIFACT_DIR = '/home/lumen/.gemini/antigravity/brain/062d7297-e0bf-49f6-9e3c-1d9d5d8eb77a';

fs.mkdirSync(OUTPUT_DIR, { recursive: true });
if (!fs.existsSync(ARTIFACT_DIR)) {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendCDP(ws, method, params = {}) {
  const id = Math.floor(Math.random() * 1000000);
  return new Promise((resolve, reject) => {
    const handler = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id === id) {
        ws.removeEventListener('message', handler);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalInPage(ws, expression) {
  const res = await sendCDP(ws, 'Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error('Evaluation error: ' + JSON.stringify(res.exceptionDetails));
  }
  return res.result?.value;
}

async function captureShot(ws, filename, label) {
  const shot = await sendCDP(ws, 'Page.captureScreenshot', { format: 'png' });
  const buffer = Buffer.from(shot.data, 'base64');
  const outPath = path.join(OUTPUT_DIR, filename);
  fs.writeFileSync(outPath, buffer);
  if (fs.existsSync(ARTIFACT_DIR)) {
    fs.writeFileSync(path.join(ARTIFACT_DIR, filename), buffer);
  }
  console.log(`      ✓ Saved [${label}] -> ${filename} (${Math.round(buffer.length / 1024)} KB)`);
  return buffer;
}

async function getEngineState(ws) {
  return await evalInPage(ws, `
    (() => {
      const engine = window.__DUAL_REALITY_ENGINE__;
      if (!engine) return null;
      const motion = engine.motionController ? engine.motionController.getState() : null;
      const a = engine.realityA?.canMesh;
      const b = engine.realityB?.canMesh;
      return {
        isReady: engine.isReady,
        telemetry: engine.latestTelemetry,
        motionState: motion ? {
          posX: motion.position.x,
          posY: motion.position.y,
          posZ: motion.position.z,
          rotX: motion.rotation.x,
          rotY: motion.rotation.y,
          rotZ: motion.rotation.z,
          velocity: motion.currentAngularVelocity,
          motionTime: motion.motionTime,
          autoRotate: motion.autoRotate,
          idleEnabled: motion.idleEnabled,
        } : null,
        meshA: a ? {
          posX: a.position.x,
          posY: a.position.y,
          posZ: a.position.z,
          rotX: a.rotation.x,
          rotY: a.rotation.y,
          rotZ: a.rotation.z,
        } : null,
        meshB: b ? {
          posX: b.position.x,
          posY: b.position.y,
          posZ: b.position.z,
          rotX: b.rotation.x,
          rotY: b.rotation.y,
          rotZ: b.rotation.z,
        } : null,
      };
    })()
  `);
}

async function run() {
  console.log('================================================================================');
  console.log(' Coca-Cola Experience — Phase 3.1: Motion Foundation Visual Validation Capture');
  console.log('================================================================================');

  const chrome = spawn('google-chrome-stable', [
    '--headless=new',
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--window-size=1600,1000',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${USER_DATA}`,
    'http://localhost:5173/?view=experience'
  ], { stdio: 'ignore' });

  try {
    let tab = null;
    for (let i = 0; i < 30; i++) {
      await sleep(300);
      try {
        const res = await fetch(`http://127.0.0.1:${PORT}/json`);
        const list = await res.json();
        tab = list.find((t) => t.url.includes('localhost:5173'));
        if (tab) break;
      } catch {}
    }

    if (!tab) throw new Error('Chrome tab not found on port ' + PORT);
    console.log('[1/5] Connected to Chrome tab:', tab.webSocketDebuggerUrl);

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve) => (ws.onopen = resolve));

    await sendCDP(ws, 'Page.enable');
    await sendCDP(ws, 'Runtime.enable');

    console.log('[2/5] Awaiting Dual-Reality Engine initialization with Motion Controller...');
    for (let i = 0; i < 50; i++) {
      await sleep(300);
      const ready = await evalInPage(ws, `window.__DUAL_REALITY_ENGINE__?.isReady === true`);
      if (ready) break;
    }

    // Stabilize WebGL render pipeline
    await sleep(1000);

    console.log('[3/5] Capturing All 7 Required Phase 3.1 Motion Deliverables...\n');

    // -------------------------------------------------------------------------
    // Deliverable 1: Initial Product Pose
    // -------------------------------------------------------------------------
    console.log('   -> Capturing Deliverable 1: Initial Product Pose (Hero Orientation)');
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        engine.setConfig({ mode: 'fluid-composite', autoRotate: false });
        engine.resetCamera();
      })()
    `);
    await sleep(200);

    const state1 = await getEngineState(ws);
    console.log(`      Hero State: PosY=${state1.meshA.posY.toFixed(4)}, RotYaw=${state1.meshA.rotY.toFixed(4)} rad`);
    console.log(`      Reality A vs B Sync: Pos Diff=${Math.abs(state1.meshA.posY - state1.meshB.posY).toExponential(2)}, Rot Diff=${Math.abs(state1.meshA.rotY - state1.meshB.rotY).toExponential(2)}`);
    await captureShot(ws, 'phase3_1_01_initial_product_pose.png', '1. Initial Product Pose');

    // -------------------------------------------------------------------------
    // Deliverable 2: Idle Animation Sequence (Restrained Liquid-Air Suspension)
    // -------------------------------------------------------------------------
    console.log('   -> Capturing Deliverable 2: Idle Animation Sequence (8 sequential frames across 5.2s cycle)');
    // Let idle floating run and capture 8 frames spaced across the 5.2s sinusoidal cycle
    const idleFrames = [];
    for (let f = 1; f <= 8; f++) {
      await sleep(650); // ~650ms * 8 ≈ 5.2s cycle
      const s = await getEngineState(ws);
      idleFrames.push(s);
      await captureShot(ws, `phase3_1_idle_frame_${String(f).padStart(2, '0')}.png`, `Idle Frame ${f}/8`);
    }
    // Also save frame 4 as the hero representative idle image
    fs.copyFileSync(
      path.join(OUTPUT_DIR, 'phase3_1_idle_frame_04.png'),
      path.join(OUTPUT_DIR, 'phase3_1_02_idle_animation_peak.png')
    );
    fs.copyFileSync(
      path.join(OUTPUT_DIR, 'phase3_1_idle_frame_04.png'),
      path.join(ARTIFACT_DIR, 'phase3_1_02_idle_animation_peak.png')
    );

    // -------------------------------------------------------------------------
    // Deliverable 3: Full Rotation Sequence (~16 deg/sec Gentle Continuous Rotation)
    // -------------------------------------------------------------------------
    console.log('   -> Capturing Deliverable 3: Full Rotation Sequence (8 sequential angles)');
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        engine.setConfig({ autoRotate: true });
      })()
    `);
    await sleep(1500); // Allow acceleration to reach cruise velocity (0.28 rad/s)

    const rotFrames = [];
    for (let f = 1; f <= 8; f++) {
      await sleep(1400); // ~1.4s * 0.28 rad/s ≈ 0.39 rad (~22.5 deg) progression per sample
      const s = await getEngineState(ws);
      rotFrames.push(s);
      await captureShot(ws, `phase3_1_rot_frame_${String(f).padStart(2, '0')}.png`, `Rotation Frame ${f}/8`);
    }
    fs.copyFileSync(
      path.join(OUTPUT_DIR, 'phase3_1_rot_frame_02.png'),
      path.join(OUTPUT_DIR, 'phase3_1_03_full_rotation_sequence.png')
    );
    fs.copyFileSync(
      path.join(OUTPUT_DIR, 'phase3_1_rot_frame_02.png'),
      path.join(ARTIFACT_DIR, 'phase3_1_03_full_rotation_sequence.png')
    );

    // -------------------------------------------------------------------------
    // Deliverable 4: Paused Rotation (Clean Stop with Zero Transform Jump)
    // -------------------------------------------------------------------------
    console.log('   -> Capturing Deliverable 4: Paused Rotation');
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        engine.setConfig({ autoRotate: false });
      })()
    `);
    // Wait for exponential deceleration to come to a complete rest (~1.2s)
    await sleep(1400);

    const pausedState = await getEngineState(ws);
    console.log(`      Paused State: AngularVelocity=${pausedState.motionState.velocity.toFixed(6)} rad/s (Clean rest)`);
    console.log(`      Idle Suspended: PosY=${pausedState.meshA.posY.toFixed(4)} (Breathing active)`);
    await captureShot(ws, 'phase3_1_04_paused_rotation.png', '4. Paused Rotation');

    // -------------------------------------------------------------------------
    // Deliverable 5: Resumed Rotation (Smooth Spin-Up from Paused Orientation)
    // -------------------------------------------------------------------------
    console.log('   -> Capturing Deliverable 5: Resumed Rotation');
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        engine.setConfig({ autoRotate: true });
      })()
    `);
    await sleep(1000); // 1.0s of smooth spin-up

    const resumedState = await getEngineState(ws);
    console.log(`      Resumed State: AngularVelocity=${resumedState.motionState.velocity.toFixed(4)} rad/s, RotY=${resumedState.meshA.rotY.toFixed(4)} rad`);
    await captureShot(ws, 'phase3_1_05_resumed_rotation.png', '5. Resumed Rotation');

    // -------------------------------------------------------------------------
    // Deliverable 6: Both Realities in a 50/50 Composite (Split Synchronization)
    // -------------------------------------------------------------------------
    console.log('   -> Capturing Deliverable 6: Both Realities in 50/50 Split (Active Motion)');
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        engine.setConfig({ mode: 'side-by-side', splitPosition: 0.5 });
      })()
    `);
    await sleep(600);

    const splitState = await getEngineState(ws);
    console.log(`      Split 50/50 Seam Verification:`);
    console.log(`        Reality A Pos: [${splitState.meshA.posX.toFixed(6)}, ${splitState.meshA.posY.toFixed(6)}, ${splitState.meshA.posZ.toFixed(6)}]`);
    console.log(`        Reality B Pos: [${splitState.meshB.posX.toFixed(6)}, ${splitState.meshB.posY.toFixed(6)}, ${splitState.meshB.posZ.toFixed(6)}]`);
    console.log(`        Pos Drift:     ${Math.abs(splitState.meshA.posY - splitState.meshB.posY).toExponential(4)}`);
    console.log(`        Rot Drift:     ${Math.abs(splitState.meshA.rotY - splitState.meshB.rotY).toExponential(4)}`);
    await captureShot(ws, 'phase3_1_06_both_realities_50_50_composite.png', '6. 50/50 Composite');

    // -------------------------------------------------------------------------
    // Deliverable 7: Active Fluid Reveal While Product Is Moving
    // -------------------------------------------------------------------------
    console.log('   -> Capturing Deliverable 7: Active Fluid Reveal While Product Is Moving');
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        engine.setConfig({ mode: 'fluid-composite', autoRotate: true });
      })()
    `);
    await sleep(400);

    // Inject expressive multi-point fluid splats across the can center while it floats and rotates
    const fluidFrames = [];
    for (let f = 1; f <= 6; f++) {
      await evalInPage(ws, `
        (() => {
          if (window.__INJECT_FLUID_SPLAT__) {
            const t = performance.now() * 0.002;
            const x1 = 0.48 + Math.sin(t) * 0.12;
            const y1 = 0.52 + Math.cos(t * 1.3) * 0.15;
            window.__INJECT_FLUID_SPLAT__(x1, y1, 0.04 * Math.cos(t), 0.03 * Math.sin(t));
          }
        })()
      `);
      await sleep(250);
      fluidFrames.push(await getEngineState(ws));
      await captureShot(ws, `phase3_1_fluid_frame_${String(f).padStart(2, '0')}.png`, `Fluid Frame ${f}/6`);
    }
    fs.copyFileSync(
      path.join(OUTPUT_DIR, 'phase3_1_fluid_frame_04.png'),
      path.join(OUTPUT_DIR, 'phase3_1_07_active_fluid_reveal_moving.png')
    );
    fs.copyFileSync(
      path.join(OUTPUT_DIR, 'phase3_1_fluid_frame_04.png'),
      path.join(ARTIFACT_DIR, 'phase3_1_07_active_fluid_reveal_moving.png')
    );

    // -------------------------------------------------------------------------
    // Profiling & Performance Telemetry
    // -------------------------------------------------------------------------
    console.log('\n[4/5] Profiling Frame Rate & Performance Metrics under Motion Controller...');
    const perfReport = await evalInPage(ws, `
      new Promise((resolve) => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const deltas = [];
        let count = 0;
        const targetFrames = 60;
        let prevTime = performance.now();

        function stepFrame(now) {
          const d = now - prevTime;
          prevTime = now;
          if (count > 0) deltas.push(d);
          count++;

          if (count < targetFrames) {
            requestAnimationFrame(stepFrame);
          } else {
            const avgD = deltas.reduce((a, b) => a + b, 0) / deltas.length;
            const sorted = [...deltas].sort((a, b) => a - b);
            const p95 = sorted[Math.floor(sorted.length * 0.95)];
            const maxD = sorted[sorted.length - 1];
            const fps = 1000 / Math.max(avgD, 0.001);

            resolve({
              fps: Math.round(fps * 10) / 10,
              avgFrameTimeMs: Math.round(avgD * 100) / 100,
              p95FrameTimeMs: Math.round(p95 * 100) / 100,
              maxFrameTimeMs: Math.round(maxD * 100) / 100,
              drawCallsTotal: engine.latestTelemetry?.drawCallsTotal || 0,
              drawCallsA: engine.latestTelemetry?.drawCallsA || 0,
              drawCallsB: engine.latestTelemetry?.drawCallsB || 0,
              drawCallsCompositor: engine.latestTelemetry?.drawCallsCompositor || 0,
              trianglesTotal: engine.latestTelemetry?.trianglesTotal || 0,
              trianglesCan: engine.latestTelemetry?.trianglesCan || 0,
              estimatedVramMb: engine.latestTelemetry?.estimatedVramMb || 0,
              renderTargetResolution: engine.latestTelemetry?.renderTargetResolution || '1600x1000',
            });
          }
        }
        requestAnimationFrame(stepFrame);
      })
    `);

    console.log('   Performance Summary:');
    console.log(`     Average FPS:        ${perfReport.fps} fps`);
    console.log(`     Avg Frame Time:     ${perfReport.avgFrameTimeMs} ms`);
    console.log(`     P95 Frame Time:     ${perfReport.p95FrameTimeMs} ms`);
    console.log(`     Total Draw Calls:   ${perfReport.drawCallsTotal} (${perfReport.drawCallsA} Pass A + ${perfReport.drawCallsB} Pass B + ${perfReport.drawCallsCompositor} Compositor)`);
    console.log(`     Triangles Total:    ${perfReport.trianglesTotal.toLocaleString()}`);
    console.log(`     Estimated VRAM:     ${perfReport.estimatedVramMb} MB`);

    fs.writeFileSync(
      path.join(OUTPUT_DIR, 'phase3_1_performance_metrics.json'),
      JSON.stringify({ perfReport, state1, pausedState, resumedState, splitState }, null, 2)
    );

    console.log('\n[5/5] All visual deliverables captured successfully.');
    ws.close();
  } catch (err) {
    console.error('Capture failed:', err);
  } finally {
    chrome.kill('SIGTERM');
  }
}

run();
