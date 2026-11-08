import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const PORT = 9690;
const USER_DATA = '/tmp/chrome_phase3_3_validation';
const ARTIFACT_DIR = '/home/lumen/.gemini/antigravity/brain/062d7297-e0bf-49f6-9e3c-1d9d5d8eb77a';
const RENDER_DIR = '/home/lumen/Code/coca-cola-experience/dev_renders/phase3_3';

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

  // Copy to brain artifact directory
  const artifactPath = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(artifactPath, buf);
  return filepath;
}

async function run() {
  console.log('========================================================================');
  console.log(' Phase 3.3: Transition Choreography Comprehensive Validation Suite');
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
    console.log('[1/12] Connected to Chrome DevTools Protocol tab:', tab.webSocketDebuggerUrl);

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve) => (ws.onopen = resolve));

    await sendCDP(ws, 'Page.enable');
    await sendCDP(ws, 'Runtime.enable');

    console.log('[2/12] Awaiting Dual-Reality Engine readiness...');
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

    const testResults = {};

    // -------------------------------------------------------------
    // SCENARIO 1: Pristine State (Original Dominant)
    // -------------------------------------------------------------
    console.log('[3/12] Scenario 1: Original Dominant Initial State...');
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        engine.setConfig({ mode: 'fluid-composite', autoRotate: false });
        engine.resetCamera();
        engine.resetTransition();
      })()
    `);
    await sleep(500);

    const state1 = await evalInPage(ws, `window.__GET_TRANSITION_STATE__()`);
    console.log('  -> State 1:', state1);
    testResults.scenario1 = state1;
    await captureScreenshot(ws, 'phase3_3_01_original_dominant.png');

    // -------------------------------------------------------------
    // SCENARIO 2: Slowly Reveal Diet Coke
    // -------------------------------------------------------------
    console.log('[4/12] Scenario 2: Slowly Revealing Diet Coke...');
    const state2 = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        sim.onPointerEnter(0.2, 0.5);
        for (let i = 0; i < 35; i++) {
          const x = 0.2 + (i / 35) * 0.4;
          sim.onPointerMove(x, 0.5);
          sim.step(0.016);
          engine.transitionChoreographer.update(0.016);
        }
        return window.__GET_TRANSITION_STATE__();
      })()
    `);
    console.log('  -> State 2:', state2);
    testResults.scenario2 = state2;
    await captureScreenshot(ws, 'phase3_3_02_slow_reveal_diet.png');

    // -------------------------------------------------------------
    // SCENARIO 3: Rapidly Reveal to Diet Dominant
    // -------------------------------------------------------------
    console.log('[5/12] Scenario 3: Rapidly Revealing to Diet Dominant...');
    const state3 = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        // Paint across wide area covering majority of the viewport
        for (let stroke = 0; stroke < 6; stroke++) {
          const y = 0.15 + stroke * 0.14;
          for (let i = 0; i < 25; i++) {
            const x = 0.1 + (i / 25) * 0.8;
            sim.onPointerMove(x, y);
            sim.step(0.016);
            engine.transitionChoreographer.update(0.016);
          }
        }
        return window.__GET_TRANSITION_STATE__();
      })()
    `);
    console.log('  -> State 3:', state3);
    testResults.scenario3 = state3;
    await captureScreenshot(ws, 'phase3_3_03_diet_dominant.png');

    // -------------------------------------------------------------
    // SCENARIO 4: Stop Halfway Through Reveal (Stationary Invariance)
    // -------------------------------------------------------------
    console.log('[6/12] Scenario 4: Stop Midway (Stationary Pointer Invariance)...');
    const state4 = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        // Move pointer to (0.5, 0.5) and hold stationary for 30 frames
        sim.onPointerMove(0.5, 0.5);
        const coverageAtStop = engine.getTransitionState().coverage;
        let splatsDuringHold = 0;
        for (let i = 0; i < 30; i++) {
          sim.onPointerMove(0.5, 0.5);
          splatsDuringHold += sim.splatQueue.length;
          sim.step(0.016);
          engine.transitionChoreographer.update(0.016);
        }
        return {
          isMovingDuringHold: sim.pointer.isMoving,
          splatsDuringHold,
          state: window.__GET_TRANSITION_STATE__()
        };
      })()
    `);
    console.log('  -> State 4:', state4);
    testResults.scenario4 = state4;
    await captureScreenshot(ws, 'phase3_3_04_halfway_stop.png');

    // -------------------------------------------------------------
    // SCENARIO 5: Reverse Direction (Returning State)
    // -------------------------------------------------------------
    console.log('[7/12] Scenario 5: Reversing Direction & Natural Dissipation (Returning)...');
    const state5 = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        // Release pointer and step simulation to observe returning dissipation
        sim.onPointerUp();
        for (let i = 0; i < 40; i++) {
          sim.step(0.016);
          engine.transitionChoreographer.update(0.016);
        }
        return window.__GET_TRANSITION_STATE__();
      })()
    `);
    console.log('  -> State 5:', state5);
    testResults.scenario5 = state5;
    await captureScreenshot(ws, 'phase3_3_05_reversing_to_original.png');

    // -------------------------------------------------------------
    // SCENARIO 6: Move Between Dominant States Repeatedly (Hysteresis Test)
    // -------------------------------------------------------------
    console.log('[8/12] Scenario 6: Hysteresis & Rapid Direction Oscillation Test...');
    const hysteresisResult = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        const stateHistory = [];
        
        // Rapid forward-backward flicks
        for (let cycle = 0; cycle < 5; cycle++) {
          for (let i = 0; i < 8; i++) {
            sim.onPointerMove(0.4 + i * 0.04, 0.5);
            sim.step(0.016);
            engine.transitionChoreographer.update(0.016);
          }
          stateHistory.push(engine.getTransitionState().phase);
          for (let i = 0; i < 8; i++) {
            sim.onPointerMove(0.68 - i * 0.04, 0.5);
            sim.step(0.016);
            engine.transitionChoreographer.update(0.016);
          }
          stateHistory.push(engine.getTransitionState().phase);
        }
        return {
          stateHistory,
          finalState: engine.getTransitionState()
        };
      })()
    `);
    console.log('  -> Hysteresis History:', hysteresisResult.stateHistory);
    testResults.hysteresis = hysteresisResult;
    await captureScreenshot(ws, 'phase3_3_06_hysteresis_oscillation_test.png');

    // -------------------------------------------------------------
    // SCENARIO 7 & 8: Viewport Exit and Re-entry
    // -------------------------------------------------------------
    console.log('[9/12] Scenarios 7 & 8: Viewport Exit & Re-entry During Active Transition...');
    const exitReentryResult = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        
        // Active stroke
        sim.onPointerMove(0.5, 0.5);
        sim.onPointerMove(0.9, 0.5);
        
        // Exit
        sim.onPointerLeave();
        const stateOnLeave = engine.getTransitionState();
        
        // 5 steps outside
        for (let i = 0; i < 5; i++) {
          sim.step(0.016);
          engine.transitionChoreographer.update(0.016);
        }
        
        // Re-enter at far left
        sim.onPointerEnter(0.1, 0.5);
        const stateOnEnter = engine.getTransitionState();
        
        return {
          stateOnLeave,
          stateOnEnter,
          reEntryDeltaX: sim.pointer.deltaX
        };
      })()
    `);
    console.log('  -> Exit/Reentry Result:', exitReentryResult);
    testResults.exitReentry = exitReentryResult;
    await captureScreenshot(ws, 'phase3_3_07_viewport_exit_reentry.png');

    // -------------------------------------------------------------
    // SCENARIO 9, 10 & 11: Rotation, Pause, Resume & Camera Reset
    // -------------------------------------------------------------
    console.log('[10/12] Scenarios 9-11: Rotation, Pause, Resume, and Camera Reset Under Transition...');
    const motionSyncResult = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        
        // 1. Enable auto-rotation
        engine.setConfig({ autoRotate: true });
        for (let i = 0; i < 30; i++) {
          engine.motionController.update(0.016);
          engine.motionController.applyTransforms(engine.realityA.canMesh, engine.realityB.canMesh);
        }
        
        const posA = engine.realityA.canMesh.position;
        const posB = engine.realityB.canMesh.position;
        const rotA = engine.realityA.canMesh.rotation;
        const rotB = engine.realityB.canMesh.rotation;
        
        const posDiff = posA.distanceTo(posB);
        const rotDiff = Math.abs(rotA.x - rotB.x) + Math.abs(rotA.y - rotB.y) + Math.abs(rotA.z - rotB.z);
        
        // 2. Pause rotation
        engine.setConfig({ autoRotate: false });
        for (let i = 0; i < 20; i++) {
          engine.motionController.update(0.016);
          engine.motionController.applyTransforms(engine.realityA.canMesh, engine.realityB.canMesh);
        }
        
        // 3. Reset Camera
        engine.resetCamera();
        
        return {
          posDiff,
          rotDiff,
          identicalPosition: posDiff < 1e-6,
          identicalRotation: rotDiff < 1e-6,
          shadowSyncValid: engine.shadowNeedsUpdate !== undefined
        };
      })()
    `);
    console.log('  -> Motion Sync Under Transition:', motionSyncResult);
    testResults.motionSync = motionSyncResult;
    await captureScreenshot(ws, 'phase3_3_08_pause_resume_rotation_reveal.png');

    // -------------------------------------------------------------
    // SCENARIO 12: Transition While Product is Actively Rotating
    // -------------------------------------------------------------
    console.log('[11/12] Scenario 12: Continuous Product Rotation with Active Transition...');
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        engine.setConfig({ autoRotate: true });
        // Paint circle while rotating
        for (let i = 0; i < 40; i++) {
          const theta = (i / 40) * Math.PI * 2;
          const cx = 0.5 + 0.25 * Math.cos(theta);
          const cy = 0.5 + 0.25 * Math.sin(theta);
          sim.onPointerMove(cx, cy);
          sim.step(0.016);
          engine.transitionChoreographer.update(0.016);
          engine.motionController.update(0.016);
          engine.motionController.applyTransforms(engine.realityA.canMesh, engine.realityB.canMesh);
        }
      })()
    `);
    await captureScreenshot(ws, 'phase3_3_09_rotating_transition.png');

    // -------------------------------------------------------------
    // Performance Measurement
    // -------------------------------------------------------------
    console.log('[12/12] Measuring CPU & Rendering Overhead...');
    const perfData = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const start = performance.now();
        for (let i = 0; i < 1000; i++) {
          engine.transitionChoreographer.update(0.016);
        }
        const totalDuration = performance.now() - start;
        const perFrameCostMs = totalDuration / 1000.0;
        
        return {
          total1000UpdatesMs: totalDuration,
          perFrameCostMs,
          fps: engine.latestTelemetry?.fps,
          frameTimeMs: engine.latestTelemetry?.frameTimeMs,
          drawCallsTotal: engine.latestTelemetry?.drawCallsTotal
        };
      })()
    `);
    console.log('  -> Performance Overhead:', perfData);
    testResults.performance = perfData;

    // Save test results JSON
    const resultsJsonPath = path.join(ARTIFACT_DIR, 'phase3_3_validation_results.json');
    fs.writeFileSync(resultsJsonPath, JSON.stringify(testResults, null, 2));

    console.log('\n========================================================================');
    console.log(' Phase 3.3 Validation Suite Completed Successfully!');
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
