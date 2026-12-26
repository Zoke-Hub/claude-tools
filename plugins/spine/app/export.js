/* Spine export module: window.SpineExport. Pure functions, no DOM, no fetch.

Needs: nothing (loads anywhere). Gives: blocks/documents for Word, PDF, text and Markdown; fact numbers and [n] markers; pasted verdicts applied.
Used by screen-final.js (the Facts sheet, Final and the export menu; its makeDocx / makePdf take the blocks as they are, shape below).

INPUT SHAPE (plain data, from the app's state)
  script = {
    form: 'long' | 'shorts', title: 'Doc title',
    // long-form
    parts: [{id, name, sp:bool (sponsor read), cut:bool (hard-cut sponsor), mins:number (seconds, optional),
             text:'paragraphs split by blank lines', notes:['Claude note'], checks:[{id, t, why, quote, done:bool}]}],
    notes: ['Claude: base notes'],                       // optional, shorts too
    // shorts: yt has one hook, ig has several trial hooks
    yt: {hooks:[{hook, lock, text}], opening, body, turn, close, checks:[{t, why, done}]},
    ig: {hooks:[{hook, lock, text}], opening, body, turn, close, checks:[...]},   // text = the on-screen text hook for that hook
    facts: [{id, part, plat:'yt'|'ig'|undefined, quote, claim, need, status:'unchecked'|'true'|'false'|'partly'|'unsure'|'corrected' (false/partly, then fixed in the script; was = the first draft's wording, or fix.was)
             |'reworded' (true or unsure, then said more safely; fix.kind = 'safer'|'lasting'),
             note, source, checkedAt, ages:bool (can go out of date), asOf:'YYYY[-MM[-DD]]' (the source's date)}]                 // legacy st ('u','v','f','m') and src are also read
  }
  opts = {titles:1, times:0, sponsor:1, text:1, sources:1, notes:0, checks:0,
          combine:1 (one document when sameBody), prompter:null | {order:'body-first'|'as-script'}}
  doc = 'yt' | 'ig' | 'both' (shorts; default: first available) ; ignored for long-form.

BLOCK SHAPE (what Word and PDF consume): {k:'title'|'h'|'p'|'note'|'li', t:string, lvl?:1|2, screen?:true, check?:{t,why,quote,fix}}
  k as in index.html today. 'h' with lvl 2 is a sub-heading (Word Heading2 / smaller PDF bold); lvl 1 or absent = today's Heading1.
  A note with screen:true is an on-screen text hook. t may contain [n] source markers. Sources are 'li' blocks under an 'h' "Sources".
*/
(function (root) {
  'use strict';
  const STATUS = ['unchecked', 'true', 'false', 'partly', 'unsure', 'corrected', 'reworded'];
  const LEGACY = {u: 'unchecked', v: 'true', f: 'false', m: 'partly'};
  const WORD = {true: 'true', false: 'false', partly: 'partly true', corrected: 'corrected', reworded: 'reworded', unsure: 'unsure', unchecked: 'not checked yet'};
  const norm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const plain = s => String(s == null ? '' : s).replace(/<[^>]+>/g, '');
  const https = u => /^https:\/\/\S+$/.test(String(u || '').trim());
  const statusOf = f => f.status && STATUS.includes(f.status) ? f.status : 'unchecked';
  const srcOf = f => f.source || '';
  // scripts saved before b32 kept a fact's verdict in st (u/v/f/m) and its link in src: moved to status and source once, on load
  const migrateFacts = list => (list || []).map(f => { const {st, src, ...r} = f;
    return Object.assign(r, {status: r.status && STATUS.includes(r.status) ? r.status : LEGACY[st] || 'unchecked', source: r.source != null && r.source !== '' ? r.source : src || ''}); });
  const isChecked = f => statusOf(f) !== 'unchecked';

  /* ---------- shared body ---------- */
  const REST = ['opening', 'body', 'turn', 'close'];
  const restText = p => REST.map(k => norm(plain(p && p[k]))).join('\n');
  function sameBody(yt, ig) {
    if (!yt || !ig) return false;
    const a = restText(yt); return a.replace(/\n/g, '') !== '' && a === restText(ig);
  }

  /* ---------- fact numbering and markers ---------- */
  function partRank(f, script) {
    const parts = (script && script.parts) || [];
    const i = parts.findIndex(p => p.id === f.part); if (i >= 0) return i;
    if (f.part === 'text') return -1;   // YouTube's text hook: on screen from 0 s, so first
    const m = /^([thl])(\d+)$/.exec(f.part || '');   // a trial reel: its text hook, then its hook, then its lock-in
    if (m) return +m[2] * 3 + {t: 0, h: 1, l: 2}[m[1]];
    const k = REST.indexOf(f.part); return k >= 0 ? 1000 + k : 2000;
  }
  // THE single source of fact numbers: pass the script's whole fact list, never a per-document subset (Final, the script view and every export use it).
  // {id: n} in script order: yt before ig, then the part's place, then the list's own order. Every fact with a quote gets one.
  function numberFacts(facts, script) {
    const list = (facts || []).map((f, i) => ({f, i})).filter(x => norm(x.f.quote));
    list.sort((a, b) => ((a.f.plat === 'ig') - (b.f.plat === 'ig')) || (partRank(a.f, script) - partRank(b.f, script)) || (a.i - b.i));
    const out = {}; list.forEach((x, n) => { out[x.f.id] = n + 1; }); return out;
  }
  // text with [n] after the first occurrence of each checked fact's quote
  function markText(text, facts, nums) {
    let t = String(text == null ? '' : text); nums = nums || numberFacts(facts);
    (facts || []).filter(f => isChecked(f) && nums[f.id] && norm(f.quote)).forEach(f => {
      const q = f.quote.trim(), mk = '[' + nums[f.id] + ']', at = t.indexOf(q);
      if (at < 0 || t.startsWith(mk, at + q.length)) return;
      t = t.slice(0, at + q.length) + mk + t.slice(at + q.length);
    });
    return t;
  }
  const wasOf = f => norm(f.was != null ? f.was : f.fix && f.fix.was);
  function noteOf(f) {
    const s = statusOf(f), n = norm(f.note), w = wasOf(f);
    if (s === 'reworded') return ((f.fix || {}).kind === 'lasting' ? 'so it stays true' : 'because it couldn\'t be confirmed') + '; the first draft said ' + (w ? '"' + w + '"' : '…') + (n ? '. The check said: ' + n : '');
    if (s !== 'corrected') return f.note || '';
    if (/^corrected in the script/i.test(n)) return n;
    return 'corrected in the script; the first draft said ' + (w ? '"' + w + '"' : '…') + (n ? '. The check said: ' + n : '');
  }
  const sourceLine = (f, n) => `${n}. "${f.quote}": ${WORD[statusOf(f)]}${noteOf(f) ? ' (' + noteOf(f) + ')' : f.need && statusOf(f) === 'unchecked' ? '. To settle it: ' + f.need : ''}${https(srcOf(f)) ? ', ' + srcOf(f).trim() + (f.asOf ? ' (dated ' + f.asOf + ')' : '') : ''}`;

  /* ---------- verdicts ---------- */
  // reads the SPINE-FACTS v1 block (same format as index.html's parseFacts): [{id, v, note, src, asOf}] or null
  const AS_OF = /^(?:dated?:?\s*)?(\d{4}(?:-\d{2}(?:-\d{2})?)?)$/i;
  function parseFacts(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n').map(l => l.replace(/^[\s>*`-]+|[\s`]+$/g, ''));
    const a = lines.findIndex(l => /^SPINE-FACTS v1$/i.test(l)); if (a < 0) return null;
    const out = [];
    for (const l of lines.slice(a + 1)) {
      if (/^END$/i.test(l)) break;
      const c = l.split('|').map(x => x.trim()); if (c.length < 2) continue;
      const v = (c[1].toLowerCase().match(/^(true|false|partly|unsure|corrected)/) || [])[1]; if (!v) continue;
      const at = c.findIndex((x, i) => i >= 2 && /^https:\/\//.test(x)), src = at < 0 ? '' : c[at];
      const d = c.findIndex((x, i) => i >= 3 && AS_OF.test(x)), asOf = d < 0 ? '' : c[d].match(AS_OF)[1];   // the source's date, a column of its own
      out.push({id: c[0].toLowerCase(), v, note: c.slice(2).filter((_, i) => i + 2 !== at && i + 2 !== d).join(' | '), src, asOf});
    }
    return out;
  }
  // returns {facts, summary:{checked,true,false,partly,unsure,corrected,unknownIds}, rows} or null with no block. Nothing is ever removed.
  function applyVerdicts(facts, pasted, now) {
    const rows = parseFacts(pasted); if (!rows) return null;
    const when = now || new Date().toISOString(), summary = {checked: 0, true: 0, false: 0, partly: 0, unsure: 0, corrected: 0, unknownIds: []};
    const out = (facts || []).map(f => Object.assign({}, f, {status: statusOf(f), source: srcOf(f), note: f.note || '', checkedAt: f.checkedAt || ''}));
    rows.forEach(r => {
      const f = out.find(x => String(x.id).toLowerCase() === r.id);
      if (!f) { summary.unknownIds.push(r.id); return; }
      f.status = r.v; f.note = r.note.replace(/\bhttp:\/\/\S+/gi, '').replace(/[\s|]+$/, '').trim(); f.source = https(r.src) ? r.src : ''; f.asOf = r.asOf; f.checkedAt = when;
      summary.checked++; summary[r.v]++;
    });
    out.forEach(f => {
      f.done = f.status === 'true' || f.status === 'corrected';
      f.needsFix = f.status === 'false' || f.status === 'partly';
    });
    return {facts: out, summary, rows};
  }

  /* ---------- blocks ---------- */
  const mmss = s => { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  // an open check, kept on its note block so Word can write it as a real comment (text and Markdown keep the note line)
  const checkMeta = c => ({t: c.t, why: c.why, quote: c.quote || '', fix: typeof c.fix === 'string' ? c.fix : ''});
  function longBlocks(script, I, prompter, facts, nums) {
    const out = [], add = (k, t, x) => out.push(Object.assign({k, t}, x));
    (script.parts || []).forEach(p => {
      if (p.sp && !I.sponsor) return;
      if (!prompter && I.titles && !p.sp) add('h', p.name + (I.times && p.mins != null ? ` (${mmss(p.mins)})` : ''), {lvl: 1});
      if (p.sp && !prompter) add('note', p.cut ? 'Hard cut to the sponsor read' : 'Sponsor read');
      if (!p.cut) String(p.text || '').split('\n\n').filter(Boolean).forEach(x => add('p', prompter ? x : markText(x, facts.filter(f => f.part === p.id), nums)));
      if (prompter) return;
      if (I.notes) (p.notes || []).forEach(n => add('note', 'Claude: ' + n));
      if (I.checks) (p.checks || []).filter(c => !c.done).forEach(c => add('note', `Check: ${c.t}. ${c.why}${c.quote ? ` ("${c.quote}")` : ''}`, {check: checkMeta(c)}));
    });
    return out;
  }
  const hooksOf = P => (P && P.hooks && P.hooks.length ? P.hooks : null);
  // one platform's hooks and lock-ins, then its rest. mode 'hooks' | 'rest' | 'all'
  function platBlocks(script, plat, I, prompter, facts, nums, part, label, bare) {
    const P = script[plat] || {}, out = [], add = (k, t, x) => out.push(Object.assign({k, t}, x));
    const mk = (t, key) => { t = plain(t); return prompter ? t : markText(t, facts.filter(f => f.plat === plat && f.part === key), nums); };
    if (part !== 'rest') {
      const hs = hooksOf(P), many = plat === 'ig' && hs && hs.length > 1;
      if (hs) hs.forEach((h, i) => {
        if (!prompter && label && (many || bare)) add('h', many ? `${label}, hook ${i + 1}` : label, {lvl: 2});
        if (!prompter && I.text && h.text) add('note', 'On screen: ' + mk(h.text, plat === 'ig' ? 't' + i : 'text'), {screen: true});   // a fact in a text hook gets its number too
        if (norm(h.hook)) add('p', mk(h.hook, 'h' + i));
        if (norm(h.lock)) add('p', mk(h.lock, 'l' + i));
      });
    }
    if (part !== 'hooks') {
      const hs = hooksOf(P), keys = hs ? REST.slice(1) : REST;
      keys.forEach(k => { if (norm(plain(P[k]))) add('p', mk(P[k], k)); });
    }
    return out;
  }
  const PLABEL = {yt: 'YouTube Short', ig: 'Instagram'};

  function documentsList(script, opts) {
    if (script.form === 'long') return [{key: 'long', label: 'Script'}];
    const has = k => script[k] && (hooksOf(script[k]) || REST.some(r => norm(plain(script[k][r]))));
    const ks = ['yt', 'ig'].filter(has), docs = [];
    if (ks.length === 2 && opts.combine && sameBody(script.yt, script.ig)) docs.push({key: 'both', label: 'YouTube and Instagram'});
    else ks.forEach(k => docs.push({key: k, label: PLABEL[k]}));
    return docs;
  }

  function blocks(arg) {
    const script = arg.script || {}, o = arg.opts || {}, pr = o.prompter && typeof o.prompter === 'object' ? o.prompter : o.prompter ? {order: 'as-script'} : null;
    const I = Object.assign({titles: 1, times: 0, sponsor: 1, text: 1, sources: 1, notes: 0, checks: 0}, o);
    const docs = documentsList(script, o);
    const doc = arg.doc && docs.some(d => d.key === arg.doc) ? arg.doc : (docs[0] || {}).key;
    const plats = doc === 'both' ? ['yt', 'ig'] : doc === 'yt' || doc === 'ig' ? [doc] : [];
    const facts = (script.facts || []).filter(f => script.form === 'long' || plats.includes(f.plat));
    const nums = numberFacts(script.facts, script), out = [], add = (k, t, x) => out.push(Object.assign({k, t}, x));
    if (!pr && script.title) add('title', script.title);
    if (script.form === 'long') {
      longBlocks(script, I, !!pr, facts, nums).forEach(b => out.push(b));
    } else if (doc === 'both') {
      // YouTube hook + lock-in, Instagram hooks each with lock-in, then the shared rest (taken from YouTube; the bodies match)
      const body = () => platBlocks(script, 'yt', I, !!pr, facts, nums, 'rest', null);
      const hy = platBlocks(script, 'yt', I, !!pr, facts, nums, 'hooks', PLABEL.yt, true), hi = platBlocks(script, 'ig', I, !!pr, facts, nums, 'hooks', PLABEL.ig, true);
      if (pr && pr.order === 'body-first') { body().forEach(b => out.push(b)); hy.concat(hi).forEach(b => out.push(b)); }
      else { hy.concat(hi).forEach(b => out.push(b)); if (!pr) add('h', 'Script', {lvl: 2}); body().forEach(b => out.push(b)); }
    } else if (plats.length) {
      const p = plats[0];
      const hooks = platBlocks(script, p, I, !!pr, facts, nums, 'hooks', PLABEL[p], false);
      const rest = platBlocks(script, p, I, !!pr, facts, nums, 'rest', null);
      if (pr && pr.order === 'body-first') { rest.concat(hooks).forEach(b => out.push(b)); }
      else { hooks.concat(rest).forEach(b => out.push(b)); }
    }
    if (!pr) {
      if (I.notes) (script.notes || []).forEach(n => add('note', 'Claude: ' + n));
      if (I.checks && script.form !== 'long') plats.forEach(p => ((script[p] && script[p].checks) || []).filter(c => !c.done).forEach(c => add('note', `Check: ${c.t}. ${c.why}`, {check: checkMeta(c)})));
      if (I.sources && facts.length) {
        add('h', 'Sources', {lvl: 1});
        facts.slice().sort((a, b) => nums[a.id] - nums[b.id]).filter(f => nums[f.id]).forEach(f => add('li', sourceLine(f, nums[f.id])));
      }
    }
    return out;
  }

  // every file the options ask for: [{key, label, prompter:bool, blocks}]
  function documents(arg) {
    const o = arg.opts || {}, docs = documentsList(arg.script || {}, o), out = [];
    const base = Object.assign({}, o, {prompter: null});
    docs.forEach(d => out.push({key: d.key, label: d.label, prompter: false, blocks: blocks({script: arg.script, opts: base, doc: d.key})}));
    if (o.prompter) {
      const pr = typeof o.prompter === 'object' ? o.prompter : {order: 'as-script'};
      docs.forEach(d => out.push({key: d.key, label: d.label + ' (prompter)', prompter: true, blocks: blocks({script: arg.script, opts: Object.assign({}, o, {prompter: pr}), doc: d.key})}));
    }
    return out;
  }

  /* ---------- text and Markdown ---------- */
  const toText = bl => bl.map(b => b.k === 'title' ? b.t.toUpperCase() : b.k === 'note' ? '[' + b.t + ']' : b.t).join('\n\n') + '\n';
  const toMarkdown = bl => bl.map(b => b.k === 'title' ? '# ' + b.t : b.k === 'h' ? (b.lvl === 2 ? '### ' : '## ') + b.t : b.k === 'note' ? '> ' + b.t : b.k === 'li' ? '- ' + b.t : b.t).join('\n\n') + '\n';

  root.SpineExport = {blocks, documents, sameBody, numberFacts, markText, parseFacts, applyVerdicts, toText, toMarkdown, sourceLine, statusOf, migrateFacts};
})(typeof window !== 'undefined' ? window : this);
