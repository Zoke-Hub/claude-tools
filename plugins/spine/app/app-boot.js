/* Spine page, start-up: settings kept between visits, then the start-up (the hosts handed to learn.js and screen-write.js, first draws, routing, saved settings and the script that was open). Loads last. */
/* ---------- settings kept between visits: in your private area when Spine can save, else in this browser ---------- */
let setT;
function saveSettings(){ clearTimeout(setT); setT = setTimeout(() => {
  const v = {maxTier:SET.maxTier, target:SET.target, sTarget:SET.sTarget, pace:SET.pace, studio:SET.studio, rv:SET.rv, apply:SET.apply, channels:NEWCH, ground:SET.ground, groundNo:SET.groundNo, groundCand:SET.groundCand, shared:SET.shared, train:SET.train, trainProps:SET.trainProps, trained:SET.trained, speech:SET.speech};
  store.set('ss-settings', JSON.stringify(v)); if (SAVING) CS.store.putSettings(v).catch(() => {}); }, 500); }
async function loadSettings(){
  let v = null; if (SAVING){ try { v = await CS.store.getSettings(); } catch {} }
  if (!v){ try { v = JSON.parse(store.get('ss-settings') || 'null'); } catch {} }
  if (!v) return;
  ['maxTier', 'target', 'sTarget', 'pace', 'studio', 'rv', 'apply', 'ground', 'groundNo', 'groundCand', 'shared', 'train', 'trainProps', 'trained', 'speech'].forEach(k => { if (v[k] != null && Array.isArray(v[k]) === Array.isArray(SET[k])) SET[k] = v[k]; });
  if (!CS || !CS.TIERS || !CS.TIERS.includes(SET.maxTier)) SET.maxTier = 'complex';
  S.pace = SET.pace;
  Object.entries(v.channels || {}).forEach(([k, c]) => { if (c && c.name){ NEWCH[k] = c; CHANNELS[k] = c.name; } });
}
const lastModelText = () => CS && CS.lastModel ? 'Last answer came from ' + CS.lastModel : 'No answers from Claude yet in this visit';
if (CS) CS.onBusy(() => { const el = $('#lastModel'); if (el) el.textContent = lastModelText(); });

/* ---------- start up ---------- */
SpineLearn.init({
  ui: UIKIT,                                   // chainRun, chainModel, progressCard, errBox: the page's own run, progress card and error box
  esc, ico, srow, notice, parseCSV,
  channels: () => Object.keys(NEWCH),
  channel: k => NEWCH[k] || null,              // learn keeps its state on the channel as .learn
  save: saveSettings,
  changed(){ drawAttention(); if (cur === 'prefs') drawSettings(); },
  loadLib: name => SpineFinal.loadLib(name),   // opens Studio's .zip exports and the fetcher's spine-learn zip (jszip)
  copy: t => CS ? CS.copyText(t) : Promise.reject(new Error('Copying isn\'t available on this page.')),   // Learn from a channel: the request for Claude Code
  langOf: detectLang,                          // names each transcript's language in the match list
  undo(label, go, back){ go(); addUndo({label, fn: back, at:Date.now()}); },
});
SpineWrite.mount({
  ui: UIKIT,   // the page's shared components (tabs, working states, progress card, Discuss, check card, disclosure, click-outside, Esc)
  esc, ico, xbtn, store, notice, here,
  S, BRIEF, PARTS, DRAFT, done, kept, CIDEAS, cdel, FACTS, SS, CHECKS, BASE, PLAT, JOBS, SM, FIXABLE, LTIP, SHORT_STAGES, platTag,
  get DOC(){ return DOC; }, get wSel(){ return wSel; }, set wSel(v){ wSel = v; }, nextK: () => String(nextK++),
  live, numOf, cutPart, hasText, oOf, briefFor, partsFor, partFor, chan, curLang, rulesFor, ruleById, ruleTip, wpm, mmss,
  flatOf, textOf, wordsOf, parseHTML, findRange, cleanHTML, safeHTML, replaceQuote, shortQ, peekText, tail, plainErr, refill,
  snapAll, pushUndo, acceptedVersion, drawStages, drawDocBar, drawStructure, renameAll, drawFacts:SpineFinal.drawFacts, drawFinal:SpineFinal.drawFinal,
  measureLong, measureShort, measuredCheck, syncFactMarks, isTextKey,
  factState:SpineFinal.factState, factBlock:SpineFinal.factBlock, mergeFacts:(old, fresh, o) => SpineFinal.mergeFacts(old, fresh, {nextId:() => 'f' + nextF++, ...o}),
  LONG, SHORT, plats, ptext, order, posKey, partName, plain, hasScript, drawShorts, draftShort,
});
panelDefaults();
applyState(blankState());
setSTarget();
drawAttention();
drawPlat();
drawChan(); drawHome(); drawStructure(); drawOutline(); drawWrite();
const bootHash = location.hash.slice(1) || 'home';
go('home');
window.addEventListener('hashchange', () => { if (SAVING !== null) go(location.hash.slice(1) || 'home'); });
// once the page's capabilities resolve: saving or not, the saved settings, then the script that was open
(async () => {
  let st = {claude:false, saving:false};
  try { if (CS) st = await CS.status(); } catch {}
  SAVING = !!st.saving;
  WHY_UNSAVED = !st.claude && !st.saving ? 'Spine is open signed out, or outside claude.ai.' : 'saving isn\'t available on this page.';
  await loadSettings();
  if (CS) CS.setMaxTier(SET.maxTier);
  drawChan();
  if (SAVING) await refreshList();
  const h = bootHash.split('--')[0];
  if (SAVING && !['home', 'prefs'].includes(h)){ const id = store.get('ss-open'); if (id && await openDoc(id, bootHash)) return; go('home'); return; }
  go(bootHash);
})();
