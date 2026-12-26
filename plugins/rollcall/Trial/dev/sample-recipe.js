/* RollCall sample recipe (test-only, never shipped). Holds: an old red scooter written the way Claude answers a Make new request. Needs: the running app with ?mock. Gives: window.sampleRecipe. */
{ const W = z => [{ s: 'torus', d: [0.2, 0.05], p: [0, 0.25, z], r: [0, 90, 0], c: '#191A1C' }, { s: 'cyl', d: [0.14, 0.14, 0.07], p: [0, 0.25, z], r: [0, 0, 90], c: 'frame', m: 'metal' }];
window.sampleRecipe = { id: 'scoot1', kind: 'recipe', name: 'Old red scooter', cat: 'Vehicles', color: '#A8352B', frame: '#C9CCD0', v: [], parts: [...W(-0.6), ...W(0.62),
  { s: 'box', d: [0.32, 0.05, 0.6], p: [0, 0.27, 0.12], c: 'main', m: 'gloss', round: 0.02 },
  { s: 'extrude', d: [0.3], pts: [[-0.95, 0.4], [-0.88, 0.6], [-0.6, 0.72], [-0.2, 0.7], [-0.14, 0.5], [-0.1, 0.25], [-0.34, 0.27], [-0.4, 0.45], [-0.6, 0.53], [-0.8, 0.45]], r: [0, -90, 0], c: 'main', m: 'gloss', round: 0.03 },
  { s: 'box', d: [0.28, 0.1, 0.68], p: [0, 0.79, -0.48], c: '#3A2A22', round: 0.045 },
  { s: 'box', d: [0.44, 0.64, 0.035], p: [0, 0.58, 0.42], r: [-12, 0, 0], c: 'main', m: 'gloss', round: 0.017 },
  { s: 'tube', d: [0.028], pts: [[0, 0.25, 0.62], [0, 0.6, 0.47], [0, 1.0, 0.33]], c: 'main', m: 'gloss' },
  { s: 'extrude', d: [0.1], pts: [[0.34, 0.3], [0.42, 0.5], [0.62, 0.57], [0.84, 0.48], [0.9, 0.32], [0.82, 0.38], [0.62, 0.51], [0.45, 0.4]], r: [0, -90, 0], c: 'main', m: 'gloss', round: 0.02 },
  { s: 'tube', d: [0.013], pts: [[-0.34, 1.02, 0.2], [-0.18, 1.05, 0.3], [0, 1.02, 0.32], [0.18, 1.05, 0.3], [0.34, 1.02, 0.2]], c: 'frame', m: 'metal' },
  { s: 'cyl', d: [0.02, 0.02, 0.12], p: [0.31, 1.025, 0.22], r: [0, 28, 90], c: '#222222', mirror: 'x' },
  { s: 'sphere', d: [0.1], p: [0, 1.0, 0.36], k3: [1, 0.9, 0.9], c: 'main', m: 'gloss' },
  { s: 'cyl', d: [0.075, 0.075, 0.03], p: [0, 1.0, 0.445], r: [90, 0, 0], c: '#FFF1D0', m: 'glow', light: { c: '#FFE2B0', cd: 6 } },
  { s: 'tube', d: [0.006], pts: [[0.2, 1.04, 0.3], [0.26, 1.2, 0.3]], c: 'frame', m: 'metal', mirror: 'x' }, { s: 'sphere', d: [0.06], p: [0.27, 1.24, 0.3], k3: [1, 1, 0.3], c: 'frame', m: 'metal', mirror: 'x' },
  { s: 'box', d: [0.1, 0.05, 0.03], p: [0, 0.6, -0.96], c: '#8E1B16', m: 'gloss' }, { s: 'tube', d: [0.014], pts: [[0.1, 0.26, -0.1], [0.2, 0.02, -0.16]], c: 'frame', m: 'metal' }] }; }
