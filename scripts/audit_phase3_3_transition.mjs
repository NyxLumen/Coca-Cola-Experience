import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const PORT = 9680;
const USER_DATA = '/tmp/chrome_phase3_3_audit';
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
  console.log(' Phase 3.3: Transition Choreography Baseline Architecture Audit');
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
    console.log('[1/4] Connected to Chrome tab:', tab.webSocketDebuggerUrl);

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
        engine.setConfig({ mode: 'fluid-composite', autoRotate: false });
        engine.resetCamera();
      })()
    `);
    await sleep(500);

    console.log('[3/4] Measuring Baseline Pipeline Metrics...');
    const auditData = await evalInPage(ws, `
      (() => {
        const engine = window.__DUAL_REALITY_ENGINE__;
        const meshA = engine.realityA.canMesh;
        const meshB = engine.realityB.canMesh;
        
        const posDiff = meshA.position.distanceTo(meshB.position);
        const rotDiff = Math.abs(meshA.rotation.x - meshB.rotation.x) +
                        Math.abs(meshA.rotation.y - meshB.rotation.y) +
                        Math.abs(meshA.rotation.z - meshB.rotation.z);
                        
        const tele = engine.latestTelemetry;
        
        return {
          mode: engine.config.mode,
          posDiff,
          rotDiff,
          hasTransitionState: typeof engine.transitionState !== 'undefined',
          hasTransitionController: typeof engine.transitionController !== 'undefined',
          fps: tele?.fps,
          frameTimeMs: tele?.frameTimeMs,
          drawCallsTotal: tele?.drawCallsTotal,
          fluidTelemetry: tele?.fluid,
        };
      })()
    `);
    console.log('Baseline Audit Summary:', JSON.stringify(auditData, null, 2));

    const auditJsonPath = path.join(ARTIFACT_DIR, 'phase3_3_audit_measurements.json');
    fs.writeFileSync(auditJsonPath, JSON.stringify(auditData, null, 2));
    console.log('[4/4] Audit metrics saved to:', auditJsonPath);

    ws.close();
  } catch (err) {
    console.error('Audit failed:', err);
    process.exitCode = 1;
  } finally {
    chrome.kill();
  }
}

run();
