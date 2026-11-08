import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const PORT = 9660;
const USER_DATA = '/tmp/chrome_phase3_2_audit';
const ARTIFACT_DIR = '/home/lumen/.gemini/antigravity/brain/062d7297-e0bf-49f6-9e3c-1d9d5d8eb77a';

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

async function run() {
  console.log('========================================================================');
  console.log(' Phase 3.2: Fluid Interaction & Responsiveness Baseline Audit');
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
    console.log('[1/4] Connected to Chrome DevTools Protocol tab:', tab.webSocketDebuggerUrl);

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve) => (ws.onopen = resolve));

    await sendCDP(ws, 'Page.enable');
    await sendCDP(ws, 'Runtime.enable');

    console.log('[2/4] Awaiting Dual-Reality Engine readiness...');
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

    // Ensure fluid-composite mode is active
    await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        if (engine) engine.setConfig({ mode: 'fluid-composite', autoRotate: false });
      })()
    `);
    await sleep(400);

    console.log('[2/4] Testing Baseline Pointer Interaction Dynamics...\n');

    // 1. Audit: Pointer Exit and Re-entry Impulse Check
    console.log('--- AUDIT 1: Pointer Exit and Re-entry Impulse ---');
    const exitReentryAudit = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        if (!sim) return null;

        // Simulate pointer at right edge (x = 0.95, y = 0.5)
        sim.onPointerMove(0.95, 0.5);
        const stateBefore = { x: sim.pointer.x, y: sim.pointer.y, queueLen: sim.splatQueue.length };

        // Pointer leaves canvas and re-enters at left edge (x = 0.05, y = 0.5)
        sim.onPointerMove(0.05, 0.5);
        const latestSplat = sim.splatQueue[sim.splatQueue.length - 1];

        return {
          stateBefore,
          reentrySplat: latestSplat ? {
            x: latestSplat.x,
            y: latestSplat.y,
            dx: latestSplat.dx,
            dy: latestSplat.dy,
            radius: latestSplat.radius,
          } : null,
        };
      })()
    `);

    console.log(`Exit Coordinate:     x=${exitReentryAudit.stateBefore.x}, y=${exitReentryAudit.stateBefore.y}`);
    console.log(`Re-entry Coordinate: x=${exitReentryAudit.reentrySplat.x}, y=${exitReentryAudit.reentrySplat.y}`);
    console.log(`Injected Impulse DX: ${exitReentryAudit.reentrySplat.dx.toFixed(2)} units (Magnitude: ${Math.abs(exitReentryAudit.reentrySplat.dx).toFixed(1)})`);
    const isImpulseDefect = Math.abs(exitReentryAudit.reentrySplat.dx) > 1000.0;
    console.log(`Impulse Spike Defect Detected: ${isImpulseDefect ? 'YES (Defect: False cross-screen delta injected!)' : 'NO'}\n`);

    // 2. Audit: High-Polling Event Queue Accumulation
    console.log('--- AUDIT 2: Event Queue Accumulation Under High-Polling Pointer (120Hz/1000Hz) ---');
    const queueAudit = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        if (!sim) return null;

        // Clear queue
        sim.splatQueue.length = 0;

        // Simulate 12 pointer move events arriving within 1 frame (e.g. 1000Hz gaming mouse / 120Hz display)
        for (let i = 0; i < 12; i++) {
          const t = i / 12;
          sim.onPointerMove(0.3 + t * 0.4, 0.5);
        }

        const queueLengthBeforeStep = sim.splatQueue.length;
        return { queueLengthBeforeStep };
      })()
    `);
    console.log(`12 pointer events within 1 frame:`);
    console.log(`  splatQueue length: ${queueAudit.queueLengthBeforeStep}`);
    console.log(`  Required render passes per step: ${queueAudit.queueLengthBeforeStep * 2} (Each splat = 1 velocity pass + 1 dye pass)`);
    console.log(`  Issue: Queue serialization causes heavy render pass spikes under high event frequency.\n`);

    // 3. Audit: Direction Change Velocity Coherence
    console.log('--- AUDIT 3: Sudden Direction Reversal Coherence ---');
    const reversalAudit = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        if (!sim) return null;

        sim.splatQueue.length = 0;
        // Move rapidly right
        sim.onPointerMove(0.40, 0.50);
        sim.onPointerMove(0.48, 0.50);
        const rightSplat = sim.splatQueue[sim.splatQueue.length - 1];

        // Instantly reverse left
        sim.onPointerMove(0.42, 0.50);
        const leftSplat = sim.splatQueue[sim.splatQueue.length - 1];

        return {
          rightDX: rightSplat ? rightSplat.dx : 0,
          leftDX: leftSplat ? leftSplat.dx : 0,
          deltaRatio: leftSplat && rightSplat ? Math.abs(leftSplat.dx / rightSplat.dx) : 0,
        };
      })()
    `);
    console.log(`Rightward stroke DX: ${reversalAudit.rightDX.toFixed(2)}`);
    console.log(`Leftward reversal DX: ${reversalAudit.leftDX.toFixed(2)}`);
    console.log(`Reversal delta ratio: ${reversalAudit.deltaRatio.toFixed(2)}x\n`);

    // 4. Audit: Input-to-Simulation Latency & Timings
    console.log('--- AUDIT 4: Pipeline Latency Timing Profiling ---');
    const timingProfile = await evalInPage(ws, `
      new Promise((resolve) => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const sim = engine.fluidSimulation;
        const latencies = [];
        let count = 0;

        function profileStep() {
          const tEvent = performance.now();
          // Inject simulated move
          const x = 0.5 + Math.sin(count * 0.2) * 0.15;
          const y = 0.5 + Math.cos(count * 0.2) * 0.15;
          sim.onPointerMove(x, y);

          // Measure time until step processes it
          const tBeforeStep = performance.now();
          sim.step(0.016);
          const tAfterStep = performance.now();

          latencies.push({
            eventDispatchToStepMs: tBeforeStep - tEvent,
            stepDurationMs: tAfterStep - tBeforeStep,
          });

          count++;
          if (count < 20) {
            requestAnimationFrame(profileStep);
          } else {
            const avgEventToStep = latencies.reduce((a, b) => a + b.eventDispatchToStepMs, 0) / latencies.length;
            const avgStepDur = latencies.reduce((a, b) => a + b.stepDurationMs, 0) / latencies.length;
            resolve({ avgEventToStep, avgStepDur });
          }
        }
        requestAnimationFrame(profileStep);
      })
    `);

    console.log(`Average Event to Step consumption: ${timingProfile.avgEventToStep.toFixed(3)} ms`);
    console.log(`Average Simulation Step duration:   ${timingProfile.avgStepDur.toFixed(3)} ms\n`);

    const auditData = {
      exitReentryAudit,
      queueAudit,
      reversalAudit,
      timingProfile,
    };

    fs.writeFileSync(
      path.join(ARTIFACT_DIR, 'phase3_2_audit_measurements.json'),
      JSON.stringify(auditData, null, 2)
    );

    console.log('[3/4] Baseline audit measurements saved to artifact directory.');
    ws.close();
  } catch (err) {
    console.error('Audit failed:', err);
  } finally {
    chrome.kill('SIGTERM');
  }
}

run();
