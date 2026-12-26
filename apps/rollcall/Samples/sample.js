/* RollCall's sample, kept outside the app: open_sample.py adds this file to a copy of the newest app. Never part of Trial/.
   Needs: importFile (projects.js), S (core.js). Gives: openSample(). ?nosample keeps it from opening by itself (the tests do that). */
async function openSample() {
  const r = await fetch('sample/cafe-ad_sample.json', { cache: 'no-store' });
  await importFile(new File([await r.blob()], 'cafe-ad_sample.json', { type: 'application/json' }));
}
if (!/[?&]nosample\b/.test(location.search)) window.addEventListener('load', () => setTimeout(() => { if (!S.shoots.some(p => p.name === 'Café ad (sample)')) openSample(); }, 1200));
