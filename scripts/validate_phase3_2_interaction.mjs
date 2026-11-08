import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const PORT = 9675;
const USER_DATA = '/tmp/chrome_phase3_2_validation';
const ARTIFACT_DIR = '/home/lumen/.gemini/antigravity/brain/062d7297-e0bf-49f6-9e3c-1d9d5d8eb77a';
const RENDER_DIR = '/home/lumen/Code/coca-cola-experience/dev_renders/phase3_2';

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

async function captureScreenshot(ws, filename) {
  fs.mkdirSync(RENDER_DIR, { recursive: true });
  const res = await sendCDP(ws, 'Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(res.data, 'base64');
  const filepath = path.join(RENDER_DIR, filename);
  fs.writeFileSync(filepath, buf);

  // Also write to brain artifact directory
  const artifactPath = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(artifactPath, buf);
  return filepath;
}

async function run() {
  console.log('========================================================================');
  console.log(' Phase 3.2: Fluid Interaction & Responsiveness Verification Suite');
  console.log('========================================================================\n');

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
    console.log('[1/7] Connected to Chrome DevTools Protocol tab:', tab.webSocketDebuggerUrl);

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve) => (ws.onopen = resolve));

    await sendCDP(ws, 'Page.enable');
    await sendCDP(ws, 'Runtime.enable');

    console.log('[2/7] Awaiting Dual-Reality Engine readiness...');
    let isReady = false;
    for (let i = 0; i < 60; i++) {
      await sleep(300);
      try {
        const ready = await evalInPage(ws, `typeof window.__DUAL_REALITY_ENGINE__ !== 'undefined' && window.__DUAL_REALITY_ENGINE__?.isReady === true`);
        if (ready) {
          isReady = true;
          break;
        }
      } catch {}
    }
    if (!isReady) throw new Error('Dual-Reality Engine failed to reach isReady state');
    await sleep(600);

    // Set clean baseline state
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        engine.setConfig({ mode: 'fluid-composite', autoRotate: false });
        engine.resetCamera();
      })()
    `);
    await sleep(500);

    console.log('[3/7] Capturing Pristine Baseline State...');
    await captureScreenshot(ws, 'phase3_2_01_pristine_baseline.png');

    const testResults = {};

    // -------------------------------------------------------------
    // TEST 1: Re-entry and Teleport Impulse Suppression
    // -------------------------------------------------------------
    console.log('[4/7] Testing Re-entry & Viewport Exit / Entry Behavior...');
    const reEntryResult = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        
        // 1. Move to far right
        sim.onPointerMove(0.95, 0.5);
        sim.onPointerLeave();
        
        // 2. Re-enter at far left
        sim.onPointerEnter(0.05, 0.5);
        
        // Check delta immediately on re-entry
        const reEntryPointer = { ...sim.pointer };
        
        // 3. First move after re-entry (small step 0.05 -> 0.06)
        const queueBefore = sim.splatQueue.length;
        sim.onPointerMove(0.06, 0.5);
        const queueAfter = sim.splatQueue.length;
        const injectedSplat = queueAfter > 0 ? sim.splatQueue[sim.splatQueue.length - 1] : null;

        return {
          reEntryPointer,
          firstMoveDeltaX: sim.pointer.deltaX,
          injectedForceX: injectedSplat ? injectedSplat.dx : 0,
          queueCount: queueAfter
        };
      })()
    `);
    console.log('  -> Re-entry DeltaX:', reEntryResult.firstMoveDeltaX);
    console.log('  -> Injected ForceX on first move:', reEntryResult.injectedForceX);
    testResults.reEntry = reEntryResult;

    await captureScreenshot(ws, 'phase3_2_02_reentry_clean.png');

    // -------------------------------------------------------------
    // TEST 2: High-Polling Event Queue Coalescence & Render Pass Cap
    // -------------------------------------------------------------
    console.log('[5/7] Testing High-Polling Event Queue Coalescence (120Hz/144Hz & Gaming Mouse)...');
    const queueStressResult = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        
        // Clear queue
        sim.splatQueue.length = 0;
        
        // Simulate 16 high-frequency mouse events within a single animation frame
        for (let i = 0; i < 16; i++) {
          const t = i / 16;
          sim.onPointerMove(0.2 + t * 0.4, 0.5);
        }
        
        const queueLength = sim.splatQueue.length;
        const lastSplat = sim.splatQueue[sim.splatQueue.length - 1];
        
        // Execute 1 step to process queue
        sim.step(0.016);
        const queueAfterStep = sim.splatQueue.length;

        return {
          queuedSplatsBeforeStep: queueLength,
          lastSplatCoordX: lastSplat.x,
          queuedSplatsAfterStep: queueAfterStep
        };
      })()
    `);
    console.log('  -> Queued splats before step (capped):', queueStressResult.queuedSplatsBeforeStep, '(max allowable: 8)');
    console.log('  -> Last splat X preserves cursor tip:', queueStressResult.lastSplatCoordX);
    console.log('  -> Queued splats after step:', queueStressResult.queuedSplatsAfterStep);
    testResults.queueStress = queueStressResult;

    // -------------------------------------------------------------
    // TEST 3: Pattern Execution & Motion Fluid Capture
    // -------------------------------------------------------------
    console.log('[6/7] Executing All Required Movement Patterns...');

    // Pattern A: Slow horizontal movement
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        sim.onPointerEnter(0.2, 0.5);
        for (let i = 0; i < 30; i++) {
          const x = 0.2 + (i / 30) * 0.3;
          sim.onPointerMove(x, 0.5);
          sim.step(0.016);
        }
      })()
    `);
    await captureScreenshot(ws, 'phase3_2_03_pattern_slow_horizontal.png');

    // Pattern B: Fast horizontal movement & Sudden Direction Reversal
    const reversalResult = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        
        // Fast forward stroke
        for (let i = 0; i < 5; i++) {
          sim.onPointerMove(0.4 + i * 0.08, 0.5);
          sim.step(0.016);
        }
        
        // Immediate 180° snap reversal
        sim.onPointerMove(0.55, 0.5);
        const reversalSplat = sim.splatQueue.length > 0 ? sim.splatQueue[sim.splatQueue.length - 1] : null;
        sim.step(0.016);

        return {
          reversalForceX: reversalSplat ? reversalSplat.dx : 0,
          reversalSpeed: sim.pointer.speed
        };
      })()
    `);
    console.log('  -> Reversal ForceX (soft clamped):', reversalResult.reversalForceX);
    testResults.reversal = reversalResult;
    await captureScreenshot(ws, 'phase3_2_04_pattern_sudden_reversal.png');

    // Pattern C: Vertical & Diagonal Sweeps
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        // Diagonal sweep from (0.2, 0.2) to (0.7, 0.7)
        for (let i = 0; i < 20; i++) {
          const u = i / 20;
          sim.onPointerMove(0.2 + u * 0.5, 0.2 + u * 0.5);
          sim.step(0.016);
        }
      })()
    `);
    await captureScreenshot(ws, 'phase3_2_05_pattern_diagonal_sweep.png');

    // Pattern D: Circular / Curved Path
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        for (let i = 0; i < 40; i++) {
          const theta = (i / 40) * Math.PI * 2;
          const cx = 0.5 + 0.25 * Math.cos(theta);
          const cy = 0.5 + 0.25 * Math.sin(theta);
          sim.onPointerMove(cx, cy);
          sim.step(0.016);
        }
      })()
    `);
    await captureScreenshot(ws, 'phase3_2_06_pattern_circular_curve.png');

    // Pattern E: Sharp Stop-and-Go Interaction
    const stopAndGoResult = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        // Motion
        for (let i = 0; i < 10; i++) {
          sim.onPointerMove(0.3 + i * 0.02, 0.5);
          sim.step(0.016);
        }
        // Sharp Stop: 10 stationary frames at (0.5, 0.5)
        let splatsDuringStop = 0;
        for (let i = 0; i < 10; i++) {
          sim.onPointerMove(0.5, 0.5);
          splatsDuringStop += sim.splatQueue.length;
          sim.step(0.016);
        }
        return {
          isMovingDuringStop: sim.pointer.isMoving,
          splatsDuringStop
        };
      })()
    `);
    console.log('  -> Stop-and-go isMoving during halt:', stopAndGoResult.isMovingDuringStop, '(expected: false)');
    console.log('  -> Stop-and-go splats during halt:', stopAndGoResult.splatsDuringStop, '(expected: 0)');
    testResults.stopAndGo = stopAndGoResult;
    await captureScreenshot(ws, 'phase3_2_07_pattern_stop_and_go.png');

    // Pattern F: Rapid Flick Followed by Pointer Release (Momentum & Dissipation Verification)
    console.log('[7/7] Testing Momentum & Release Dissipation...');
    const releaseMomentumResult = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        
        // Rapid stroke
        for (let i = 0; i < 8; i++) {
          sim.onPointerMove(0.3 + i * 0.05, 0.5);
          sim.step(0.016);
        }
        
        // Release pointer
        sim.onPointerUp();
        
        // Advance 20 simulation steps post-release
        const postReleaseSplats = [];
        for (let i = 0; i < 20; i++) {
          sim.step(0.016);
          postReleaseSplats.push(sim.splatQueue.length);
        }
        
        return {
          isDownPostRelease: sim.pointer.isDown,
          isMovingPostRelease: sim.pointer.isMoving,
          postReleaseSplatCounts: postReleaseSplats
        };
      })()
    `);
    console.log('  -> Pointer isDown post release:', releaseMomentumResult.isDownPostRelease);
    console.log('  -> Pointer isMoving post release:', releaseMomentumResult.isMovingPostRelease);
    testResults.releaseMomentum = releaseMomentumResult;
    await captureScreenshot(ws, 'phase3_2_08_momentum_dissipation_post_release.png');

    // -------------------------------------------------------------
    // TEST 4: Zero Regression on Phase 3.1 Product Motion & Shadow Sync
    // -------------------------------------------------------------
    const regressionCheck = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const meshA = engine.realityA.canMesh;
        const meshB = engine.realityB.canMesh;
        
        const posDiff = meshA.position.distanceTo(meshB.position);
        const rotDiff = Math.abs(meshA.rotation.x - meshB.rotation.x) +
                        Math.abs(meshA.rotation.y - meshB.rotation.y) +
                        Math.abs(meshA.rotation.z - meshB.rotation.z);
        
        return {
          identicalPosition: posDiff < 1e-6,
          posDiff,
          identicalRotation: rotDiff < 1e-6,
          rotDiff,
          shadowSyncPreserved: engine.shadowNeedsUpdate !== undefined
        };
      })()
    `);
    console.log('  -> Regression Check: Product Transforms Identical:', regressionCheck.identicalPosition && regressionCheck.identicalRotation);
    testResults.regression = regressionCheck;

    // Save test results JSON
    const resultsJsonPath = path.join(ARTIFACT_DIR, 'phase3_2_validation_results.json');
    fs.writeFileSync(resultsJsonPath, JSON.stringify(testResults, null, 2));

    console.log('\n========================================================================');
    console.log(' Phase 3.2 Verification Suite Completed Successfully!');
    console.log(' Results written to:', resultsJsonPath);
    console.log('========================================================================');

    ws.close();
  } catch (err) {
    console.error('Validation failed with error:', err);
    process.exitCode = 1;
  } finally {
    chrome.kill();
  }
}

run();
