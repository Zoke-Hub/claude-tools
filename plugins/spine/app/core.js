/* Spine core: asks Claude, keeps scripts, hands over files.
   Loaded before the app's own script and the two writing engines (engine-long.js, engine-shorts.js).
   Any capability can be missing (signed out, a browser that can't run it): each call then says so, never fails silently. */
(function(){
  'use strict';
  const has = {sample:null, db:null, user:null, downloads:null};
  const ready = Promise.all(Object.keys(has).map(n =>
    (window.claude && typeof window.claude.use === 'function' ? window.claude.use(n) : Promise.resolve(null))
      .then(v => { has[n] = v || null; }, () => { has[n] = null; })));

  class SpineError extends Error { constructor(code, message, partial){ super(message); this.code = code; this.partial = partial || ''; } }
  const plainMsg = {
    unavailable: 'Claude isn\'t available on this page right now. Open Spine signed in to claude.ai.',
    not_granted: 'Spine wasn\'t given permission to ask Claude. Allow it when asked, then try again.',
    rate_limited: 'Claude is busy right now. Wait a minute, then try again.',
    aborted: 'Stopped.',
    failed: 'Claude didn\'t answer. Try again.',
    bad_json: 'Claude\'s answer came back in the wrong shape. Try again.',
  };

  /* ---------- asking Claude ---------- */
  // Jobs ask for a level; the level set in Settings is the most Spine may use (the selected model is the upper limit).
  const TIERS = ['quick', 'default', 'complex'];
  let maxTier = 'complex';
  const tierFor = t => TIERS[Math.min(Math.max(0, TIERS.indexOf(t)), TIERS.indexOf(maxTier))];
  let lastModel = '';
  let busy = 0;
  const listeners = new Set();
  const emit = () => listeners.forEach(f => { try { f({busy, lastModel}); } catch {} });

  // input: a string, or [{role:'user'|'assistant', content}] ending on 'user'.
  // opts: tier ('quick'|'default'|'complex'), json (true: returns a parsed value), onText({text, delta}) to stream, signal (AbortSignal).
  async function ask(input, opts = {}){
    await ready;
    if (!has.sample) throw new SpineError('unavailable', plainMsg.unavailable);
    const o = {modelTier: tierFor(opts.tier || 'default')};
    if (opts.signal) o.signal = opts.signal;
    if (opts.onText) o.onText = opts.onText;
    if (opts.cache === false) o.cache = false;
    busy++; emit();
    try {
      if (opts.json){
        try { return await has.sample.json(input, o); }
        catch (e){
          // one retry as plain text, parsed here, when the JSON call itself fails to parse
          if (e && e.code && e.code !== 'bad_json' && e.code !== 'parse_error') throw e;
          const r = await has.sample(input, o); lastModel = r.modelApplied || lastModel;
          const v = parseJSON(r.text); if (v === undefined) throw new SpineError('bad_json', plainMsg.bad_json, r.text); return v;
        }
      }
      const r = await has.sample(input, o);
      lastModel = r.modelApplied || lastModel;
      return r.text;
    } catch (e){
      if (e instanceof SpineError) throw e;
      if (e && e.name === 'AbortError') throw new SpineError('aborted', plainMsg.aborted);
      const code = (e && e.code) || 'failed';
      throw new SpineError(code, plainMsg[code] || (e && e.message) || plainMsg.failed, e && e.text);
    } finally { busy--; emit(); }
  }
  // pulls the first JSON value out of a text answer (inside ``` fences or not)
  function parseJSON(text){
    if (typeof text !== 'string') return undefined;
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    const body = fenced ? fenced[1] : text;
    const start = body.search(/[\[{]/); if (start < 0) return undefined;
    for (let end = body.length; end > start; end--){
      const ch = body[end - 1]; if (ch !== '}' && ch !== ']') continue;
      try { return JSON.parse(body.slice(start, end)); } catch {}
    }
    return undefined;
  }

  /* ---------- saving: each person's own private area ---------- */
  let uid = null;
  async function base(){
    await ready;
    if (!has.db || !has.user) return null;
    if (!uid){ try { uid = await has.user.id(); } catch { uid = null; } }
    return uid ? `data/users/${uid}` : null;
  }
  const asObj = d => !d ? null : typeof d.data === 'function' ? (d.exists === false ? null : {id: d.id, ...d.data()}) : d;
  const asList = r => (r && (r.docs || (Array.isArray(r) ? r : []))).map(asObj).filter(Boolean);
  // one write at a time per document, only the latest change waiting
  const queue = new Map();
  function write(path, id, value){
    const key = path + '/' + id, q = queue.get(key) || {running:false, next:null};
    q.next = value; queue.set(key, q);
    const run = async () => {
      if (q.running || q.next === null) return;
      q.running = true; const v = q.next; q.next = null;
      let ok = true;
      try { await has.db.collection(path).doc(id).set(v); } catch (e){ ok = false; emitSave('error', e); }
      q.running = false; if (q.next !== null) run(); else if (ok) emitSave('saved');
    };
    emitSave('saving'); return run();
  }
  const saveListeners = new Set();
  const emitSave = (state, err) => saveListeners.forEach(f => { try { f(state, err); } catch {} });

  const store = {
    async available(){ return !!(await base()); },
    // scripts: {id, channel, form, title, stage, updated, data:{...the script's whole state}}
    async listScripts(){ const b = await base(); if (!b) return null; return asList(await has.db.collection(b + '/scripts/items').get()); },
    async getScript(id){ const b = await base(); if (!b) return null; return asObj(await has.db.collection(b + '/scripts/items').doc(id).get()); },
    async putScript(script){ const b = await base(); if (!b) return false; script.updated = Date.now(); write(b + '/scripts/items', script.id, script); return true; },
    async deleteScript(id){ const b = await base(); if (!b) return false; await has.db.collection(b + '/scripts/items').doc(id).delete(); return true; },
    // versions: one document each, kept apart from the script so the script stays small
    async addVersion(scriptId, label, data){
      const b = await base(); if (!b) return null;
      const id = scriptId + '_' + Date.now();
      await has.db.collection(b + '/versions/items').doc(id).set({id, script: scriptId, label, at: Date.now(), data});
      return id;
    },
    async listVersions(scriptId){
      const b = await base(); if (!b) return null;
      const all = asList(await has.db.collection(b + '/versions/items').where('script', '==', scriptId).get());
      return all.sort((x, y) => y.at - x.at);
    },
    async getSettings(){ const b = await base(); if (!b) return null; return asObj(await has.db.collection(b).doc('settings').get()); },
    async putSettings(s){ const b = await base(); if (!b) return false; write(b, 'settings', s); return true; },
    onSave(f){ saveListeners.add(f); return () => saveListeners.delete(f); },
  };

  /* ---------- handing over files ---------- */
  async function saveFile(filename, data){
    await ready;
    if (!has.downloads) throw new SpineError('unavailable', 'Downloads aren\'t available on this page. Use Copy the text instead.');
    try { return await has.downloads.save({filename, data}); }
    catch (e){ throw new SpineError((e && e.code) || 'failed', (e && e.message) || 'The file wasn\'t saved.'); }
  }
  async function copyText(text){
    try { await navigator.clipboard.writeText(text); return true; }
    catch { throw new SpineError('failed', 'Copying was blocked. Select the text and copy it yourself.'); }
  }

  window.SpineCore = {
    ready, SpineError, ask, parseJSON, store, saveFile, copyText,
    onWindows: () => /Windows/.test(navigator.userAgent),   // commands and paths are written for the computer the page is open on
    status: async () => { await ready; return {claude: !!has.sample, saving: !!(has.db && has.user), downloads: !!has.downloads}; },
    setMaxTier(t){ if (TIERS.includes(t)) maxTier = t; },
    get maxTier(){ return maxTier; },
    get lastModel(){ return lastModel; },
    onBusy(f){ listeners.add(f); return () => listeners.delete(f); },
    TIERS,
  };
})();
