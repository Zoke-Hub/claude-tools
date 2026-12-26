/* RollCall · by Zoke. Where the phone is in the room, from its camera and motion sensors.
   Holds: asking for the camera and motion sensors, loading the tracking engine the first time it is needed, starting and stopping it.
   Needs: the XR Engine by Niantic Spatial, Inc. (https://github.com/8thwall/engine/blob/main/LICENSE; free to use, but not as the main thing in a product that is sold), from jsdelivr. On localhost ?faketrack gives a made-up walk instead.
   Gives: startTracking({ pose(position, quaternion, seconds, good), feel(acceleration, time), say(text), fail(text) }), which returns { stop }. */
import * as THREE from 'three';
const SRC = 'https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1.0.0/dist/xr.js';
const FAKE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /faketrack/.test(location.search);
let loading = null;
const engine = () => loading ||= new Promise((ok, no) => {
  if (window.XR8) return ok(window.XR8);
  const bad = m => { loading = null; no(new Error(m)); }, s = document.createElement('script');
  addEventListener('xrloaded', () => ok(window.XR8), { once: true }); s.src = SRC; s.crossOrigin = 'anonymous'; s.dataset.preloadChunks = 'slam'; s.onerror = () => bad('the tracking engine did not load. Check the connection.'); document.head.append(s);
  setTimeout(() => { if (!window.XR8) bad('the tracking engine took too long to start.'); }, 45000);
});
export async function startTracking({ pose, feel, say, fail }) {
  if (FAKE) return fake(pose, feel);
  // an iPhone only lets a page ask about motion during the tap itself, so this comes first
  if (window.DeviceMotionEvent?.requestPermission) { let m; try { m = await DeviceMotionEvent.requestPermission(); } catch (e) { m = e.message || 'blocked'; } if (m !== 'granted') throw new Error('motion'); }
  say('Asking for the camera…');
  const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); st.getTracks().forEach(t => t.stop());
  say('Loading the tracking engine…'); const X = await engine(); await X.loadChunk?.('slam'); say('Look around slowly…');
  const cv = document.createElement('canvas'); cv.width = innerWidth; cv.height = innerHeight; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;opacity:0;pointer-events:none;z-index:-1'; document.body.append(cv);
  let last = 0, over = false, got = false; const P = new THREE.Vector3(), Q = new THREE.Quaternion();
  X.XrController.configure({ scale: 'responsive' });    // "absolute" keeps correcting the size of the room while you move, which is one source of jumps
  X.addCameraPipelineModules([X.GlTextureRenderer.pipelineModule(), X.XrController.pipelineModule(), {
    name: 'rollcall', onStart: () => X.XrController.updateCameraProjectionMatrix({ origin: { x: 0, y: 1.5, z: 0 }, facing: { w: 1, x: 0, y: 0, z: 0 } }),
    onException: e => { if (!over) fail(e?.message || String(e)); },
    onUpdate: ({ processCpuResult: c }) => { const a = c?.reality; if (over || !a?.position) return; const now = performance.now(), ready = a.trackingStatus === 'NORMAL'; if (!got && !ready) return; got = true;
      const dt = last ? (now - last) / 1000 : 1 / 30; last = now; pose(P.set(a.position.x, a.position.y, a.position.z), Q.set(a.rotation.x, a.rotation.y, a.rotation.z, a.rotation.w), dt, ready); } }]);
  X.run({ canvas: cv });
  const sense = e => { const a = e.acceleration; if (a && a.x != null) feel([a.x, a.y, a.z], performance.now() / 1000); }; addEventListener('devicemotion', sense);
  let awake = null; try { awake = await navigator.wakeLock?.request('screen'); } catch {}
  return { stop() { over = true; removeEventListener('devicemotion', sense); try { X.stop(); X.clearCameraPipelineModules(); } catch {} cv.remove(); awake?.release?.().catch(() => {}); } };
}
function fake(pose, feel) {                              // test-only: a wave (one tracker unit is two metres), then a slow walk with two false jumps
  let t = 0, off = 0; const w = 2 * Math.PI * 1.1, id = setInterval(() => {
    for (let i = 1; i <= 2; i++) feel([t < 3.5 ? -0.24 * w * w * Math.sin(w * (t + i / 60)) : 0, 0, 0], performance.now() / 1000 - (2 - i) / 60);
    t += 1 / 30; if (Math.abs(t - 5) < 0.017 || Math.abs(t - 6.5) < 0.017) off += 0.3;
    pose(new THREE.Vector3((t < 3.5 ? 0.12 * Math.sin(w * t) : 0) + off, 1.5, t < 3.5 ? 0 : -0.15 * (t - 3.5)), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, Math.sin(t * 0.7) * 0.2, 0.02, 'YXZ')), 1 / 30, true); }, 1000 / 30);
  return { stop: () => clearInterval(id) };
}
