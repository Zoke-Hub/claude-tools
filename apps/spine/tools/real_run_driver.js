/* Runs one whole script through Spine's own page, the way a writer would click it: Start, angle, brief, (structure, outline,) script, checks, fixes, Final.
   Added to a copy of the page by real_run.mjs, or built into a private test copy. Never part of app/.
   realRun(job, note) returns {raw, after, log, state}: the script as first drafted, the script after the checks' fixes were accepted, and what happened. */
window.realRun = async (job, note = () => {}) => {
  const log = [], t0 = Date.now(), wait = ms => new Promise(r => setTimeout(r, ms));
  const say = x => { log.push([Math.round((Date.now() - t0) / 1000), x]); note(x); };
  const busy = () => Object.keys(JOBS).filter(k => JOBS[k] && JOBS[k].ctl).length + Object.keys(CHAINS).filter(k => CHAINS[k] && CHAINS[k].phases && CHAINS[k].phases.some(p => p.some(s => s.st === 'wait' || s.st === 'work'))).length + Object.keys(SpineWrite._ui.timers).length + (SpineWrite._ui.all ? 1 : 0);
  const errs = () => Object.entries(JOBS).filter(([, j]) => j && j.err).map(([k, j]) => k + ': ' + j.err);
  const quiet = async what => { let calm = 0; for (;;){ await wait(400); if (busy()) calm = 0; else if (++calm >= 6) break; }
    for (let n = 0; n < 2 && errs().length; n++){ say('failed, trying again: ' + errs().join(' | ')); Object.values(JOBS).filter(j => j && j.err && j.retry).forEach(j => j.retry()); await wait(500); while (busy()) await wait(400); }
    if (errs().length) say('still failed after ' + what + ': ' + errs().join(' | ')); };
  const L = job.form === 'long';
  S.form = job.form; newScript(); S.channel = OWNK || 'standalone';
  START.input = job.input; START.kind = guessKind(job.input); START.view = job.form; if (!L) START.job = BRIEF.job = job.job;
  if (L) S.target = job.min; else S.sTarget = job.sec;
  drawStart(); say('angles'); findAngles(false); await quiet('angles');
  if (!ANGLES.length) return {error: 'no angles', log};
  say('brief'); useAngle(0); await quiet('brief'); if (L) S.target = job.min; else S.sTarget = job.sec;
  const grab = () => L ? live().map(p => ({name: p.name, text: DRAFT[p.id] ? textOf(DRAFT[p.id].t) : ''}))
    : order(SS.yt).map(k => ({name: k, text: plain(ptext('yt', k))}));
  let raw;
  if (L){
    say('structure'); go('structure'); await quiet('structure'); say(live().length + ' parts');
    say('outline'); go('outline'); await quiet('outline');
    O.forEach(o => { if (o.st === 'open') o.st = 'agreed'; });
    say('write'); go('write'); await quiet('write');
  } else {
    say('script'); go('s-script'); await quiet('script');
    say('hooks'); suggestHooks('yt'); await quiet('hooks');
    const h = document.querySelector('[data-hpick="yt:0"]'); if (h) h.click(); await quiet('lock-in');
    say('text hooks'); textHooksCall('yt'); await quiet('text hooks');
    raw = grab(); say('check'); SpineWrite.checkShort('yt'); await quiet('check');
  }
  raw = raw || grab();
  // accept what the checks offer, one at a time, twice through; a check with no offer is asked for one
  const seen = [], list = () => L ? live().flatMap(p => (DRAFT[p.id] ? DRAFT[p.id].checks || [] : []).filter(c => !done[c.k]).map(c => ({c, id: p.id, key: 'L:' + c.k})))
    : activeChecks('yt').filter(c => !SS.yt.done[c.id]).map(c => ({c, key: 'yt:' + c.id}));
  const first = list().map(({c, id}) => ({where: id == null ? c.part : id, rule: c.rule, title: c.t, quote: c.quote || c.find || '', here: c.here, fact: c.fact, opts: (c.opts || []).map(o => o.now), measured: c.measured || 0}));
  const press = (act, x) => { if (L){ wSel = x.id; SpineWrite.draw(); } const b = document.querySelector(`[data-cact="${act}"][data-ck="${CSS.escape(x.key)}"]`); if (b) b.click(); return !!b; };
  const tried = new Set();
  for (let n = 0; n < (L ? 90 : 14); n++){
    const x = list().find(y => !y.c.fact && !tried.has(y.key)); if (!x) break; tried.add(x.key);
    if (!(x.c.opts || []).length){ if (!press('fix', x)) { seen.push({rule: x.c.rule, res: 'no fix button'}); continue; } while (busy()) await wait(300); }
    const y = list().find(z => z.key === x.key);
    if (y && (y.c.opts || []).length && press('acc', y)) seen.push({rule: y.c.rule, was: y.c.quote || y.c.find, now: y.c.opts[0].now, res: 'accepted', after: y.c.after || 0});
    else seen.push({rule: x.c.rule, res: 'no fix came', note: (y && y.c.note) || ''});
    await wait(300); while (busy()) await wait(300);
  }
  await quiet('fixes'); const after = grab(); say('final'); go('final'); await quiet('final');
  return {raw, after, checks: first, fixes: seen, left: list().map(({c}) => ({rule: c.rule, title: c.t, fact: c.fact, quote: c.quote || c.find || ''})), facts: FACTS.length, brief: JSON.parse(JSON.stringify(BRIEF)), log, errors: errs(), state: captureState()};
};
