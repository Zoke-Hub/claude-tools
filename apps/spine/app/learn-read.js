/* Spine: reading what is given to learn from (window.SpineLearnRead): transcripts, retention curves and Studio exports, and the small text helpers.
   Needs: the page's host, through init(host), for zips and channel names. Gives: SpineLearnRead, used only by learn.js, which loads after it. */
(function(){
  'use strict';
  let H = null;   // the page's host, handed over by learn.js when the page mounts it
  /* ---------- small helpers ---------- */
  const words = s => String(s || '').trim().split(/\s+/).filter(Boolean);
  const toks = s => (String(s || '').toLowerCase().normalize('NFC').match(/[\p{L}\p{M}][\p{L}\p{M}'’]*/gu) || []);
  const cap = (s, n) => { const w = words(s); return w.length > n ? w.slice(0, n).join(' ') + ' …' : w.join(' '); };
  const median = a => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const clock = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const secs = v => { v = String(v || '').trim(); if (!v) return NaN; if (/^\d+(\.\d+)?$/.test(v)) return +v; const p = v.split(':').map(Number); return p.some(isNaN) ? NaN : p.reduce((a, x) => a * 60 + x, 0); };
  const num = v => { const n = parseFloat(String(v).replace(/[%,\s]/g, '')); return isFinite(n) ? n : NaN; };
  const chanName = k => ((H.channel(k) || {}).name) || 'this channel';

  // a YouTube video id in a file name: 11 characters, with a digit, or a capital after the first letter (so "how-to-cook" isn't taken)
  function idIn(name){
    const m = String(name).match(/(?:^|[^A-Za-z0-9_-])([A-Za-z0-9_-]{11})(?=[^A-Za-z0-9_-]|$)/g) || [];
    for (const raw of m){ const id = raw.replace(/^[^A-Za-z0-9_-]/, ''); if (/\d/.test(id) ||/[A-Z]/.test(id.slice(1))) return id; }
    return '';
  }
  // a name for matching: no extension, no Studio prefix ("Audience_retention_<from>_<to>_"), no leading hash, underscores as spaces
  const baseName = n => String(n).split('/').pop().replace(/\.(srt|vtt|txt|csv|zip)$/i, '').replace(/^[0-9a-f]{8}-/i, '').replace(/^Audience_retention_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}_/i, '').replace(/[_]+/g, ' ').trim();
  const nameToks = n => new Set(toks(baseName(n)).filter(t => t.length > 1));
  const overlap = (a, b) => { if (!a.size || !b.size) return 0; let i = 0; a.forEach(x => { if (b.has(x)) i++; }); return i / Math.min(a.size, b.size); };

  /* ---------- reading transcripts ---------- */
  const TIME = /(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;
  const tsec = (h, m, s, ms) => (+h || 0) * 3600 + +m * 60 + +s + +(ms + '00').slice(0, 3) / 1000;
  const cleanLine = l => l.replace(/<[^>]+>/g, ' ').replace(/\{\\[^}]*\}/g, ' ').replace(/\s+/g, ' ').trim();
  function readTranscript(name, text){
    text = String(text).replace(/^﻿/, '');
    const lines = text.split(/\r?\n/), cues = [];
    if (/-->/.test(text)){
      let cur = null;
      for (const l of lines){
        const m = l.match(TIME);
        if (m){ cur = {s:tsec(m[1], m[2], m[3], m[4]), e:tsec(m[5], m[6], m[7], m[8]), text:''}; cues.push(cur); continue; }
        if (!l.trim()){ cur = null; continue; }
        if (cur && !/^(WEBVTT|NOTE|STYLE)\b/.test(l.trim())) cur.text = (cur.text + ' ' + cleanLine(l)).trim();
      }
    } else {
      // plain text: one cue per sentence, no timings
      const flat = lines.map(cleanLine).filter(Boolean).join(' ');
      (flat.match(/[^.!?।]+[.!?।]*/g) || []).map(s => s.trim()).filter(Boolean).forEach(s => cues.push({text:s}));
    }
    const kept = cues.filter(c => c.text);
    const timed = kept.length > 0 && kept.every(c => isFinite(c.s));
    return {name, cues:kept, timed, dur:timed ? Math.max(...kept.map(c => c.e)) : 0, id:idIn(name), nt:nameToks(name), lang:H.langOf ? H.langOf(text) : ''};
  }

  /* ---------- reading retention ---------- */
  // returns [{name, id, title, curve:[[x, r]], pos:'s'|'pct', avg, dur, drops}] (any field may be missing)
  function readRetentionText(name, text){
    text = String(text).replace(/^﻿/, '');
    if (/SPINE-CURVE-RESULT v1/.test(text)) return readPasted(text);
    const rows = H.parseCSV(text); if (rows.length < 2) return [];
    const h = rows[0].map(x => x.trim().toLowerCase()), col = re => h.findIndex(x => re.test(x));
    // the Studio Content export: one row per video, with its duration and how much of it was watched
    const iId = col(/^(content|video id|video)$/), iT = col(/^video title$/);
    if (iId >= 0 && iT >= 0){
      const iDur = col(/^duration$/), iAvd = col(/^average view duration$/), iPct = col(/^average percentage viewed/);
      return rows.slice(1).filter(r => (r[iId] || '').trim() && !/^total$/i.test(r[iId].trim())).map(r => {
        const dur = iDur >= 0 ? secs(r[iDur]) : NaN, avd = iAvd >= 0 ? secs(r[iAvd]) : NaN, pct = iPct >= 0 ? num(r[iPct]) : NaN;
        return {name:(r[iT] || '').trim(), id:(r[iId] || '').trim(), title:(r[iT] || '').trim(), dur:isFinite(dur) ? dur : 0, avg:isFinite(pct) ? pct : isFinite(avd) && dur ? avd / dur * 100 : NaN, src:'content'};
      });
    }
    // a table of many curves, one per row (an id column and the curve as numbers separated by spaces)
    const iC = col(/^curve$/), iK = col(/^(id|video id)$/);
    if (iC >= 0 && iK >= 0){
      const iEnd = col(/^(chart_end_s|duration|length_s)$/);
      return rows.slice(1).map(r => { const v = String(r[iC] || '').trim().split(/\s+/).map(Number).filter(isFinite), end = iEnd >= 0 ? num(r[iEnd]) : NaN;
        return v.length > 4 ? {name:(r[iK] || '').trim(), id:(r[iK] || '').trim(), curve:v.map((y, i) => [i / (v.length - 1) * 100, y]), pos:'pct', dur:isFinite(end) ? end : 0, src:'curve'} : null; }).filter(Boolean);
    }
    // one video's curve, as Studio exports it ("Video position (%)", "Absolute audience retention (%)"), or with a time column
    const iX = col(/video position|position|elapsed|^time|second/), iY = [col(/absolute audience retention/), col(/audience watch ratio/), col(/retention/)].find(i => i >= 0);
    if (iX < 0 || iY == null || iY < 0) return [];
    const seg = h.findIndex((x, i) => i !== iX && i !== iY && rows.slice(1, 6).some(r => r[i] && isNaN(num(r[i]))));
    const first = seg >= 0 ? (rows[1] || [])[seg] : null;
    let pts = rows.slice(1).filter(r => seg < 0 || r[seg] === first).map(r => [/:/.test(r[iX]) ? secs(r[iX]) : num(r[iX]), num(r[iY])]).filter(p => isFinite(p[0]) && isFinite(p[1]));
    if (pts.length < 5) return [];
    const isPct = /%|position|ratio/.test(h[iX]) && !/:/.test(rows[1][iX]);
    const mx = Math.max(...pts.map(p => p[0])), my = Math.max(...pts.map(p => p[1]));
    if (isPct && mx <= 1.0001) pts = pts.map(p => [p[0] * 100, p[1]]);
    if (my <= 2.5) pts = pts.map(p => [p[0], p[1] * 100]);   // a ratio (the API's audienceWatchRatio) as a percentage
    pts.sort((a, b) => a[0] - b[0]);
    return [{name:baseName(name), id:idIn(name), curve:pts, pos:isPct ? 'pct' : 's', src:'curve'}];
  }
  // the chat's curve answer (Settings, Data, "Paste Claude's answer"): its DROP lines are the drops already found
  function readPasted(text){
    const out = [];
    text.split(/SPINE-CURVE-RESULT v1/).slice(1).forEach(b => {
      const head = b.split('\n')[0].trim().split(/\s+/), id = head[0] || '', drops = [];
      let avg = NaN;
      b.split('\n').forEach(l => { const p = l.split('|').map(x => x.trim());
        if (p[0] === 'AVG') avg = num(p[1]);
        if (p[0] === 'DROP' && isFinite(secs(p[1]))) drops.push({t:secs(p[1]), w:6, steep:num(p[2]) || 1}); });
      if (id) out.push({name:id, id:idIn(id) || id, drops, avg, src:'pasted'});
    });
    return out;
  }
  async function readRetentionFile(f){
    if (/\.zip$/i.test(f.name)){
      if (!H.loadLib) throw new Error('Zips can\'t be opened here. Unzip it and add the CSV inside.');
      const Z = await H.loadLib('jszip'), zip = await Z.loadAsync(await f.arrayBuffer());
      const names = Object.keys(zip.files).filter(n => !zip.files[n].dir && /\.csv$/i.test(n) && !/(^|\/)__MACOSX\//.test(n));
      const rank = n => /(^|\/)all\.csv$/i.test(n) ? 0 : /table data/i.test(n) ? 0 : /organic\.csv$/i.test(n) ? 1 : 2;
      names.sort((a, b) => rank(a) - rank(b));
      for (const n of names){ const got = readRetentionText(f.name, await zip.files[n].async('string')); if (got.length) return got.map(v => v.src === 'curve' && !v.id ? {...v, name:baseName(f.name), id:idIn(f.name)} : v); }
      return [];
    }
    return readRetentionText(f.name, await f.text());
  }
  // one list of videos: a curve and a Content row for the same video become one entry (the row gives the duration and the average)
  function mergeVideos(list){
    const out = [];
    list.forEach(v => {
      const nt = nameToks(v.title || v.name);
      const same = out.find(o => (v.id && o.id && o.id === v.id) || (!(v.id && o.id) && overlap(nt, o.nt) >= 0.8 && nt.size >= 3));
      if (same){ ['curve', 'pos', 'drops'].forEach(x => { if (v[x] && !same[x]) same[x] = v[x]; }); if (v.dur && !same.dur) same.dur = v.dur; if (isFinite(v.avg) && !isFinite(same.avg)) same.avg = v.avg; if (v.title && !same.title) same.title = v.title; if (!same.id && v.id) same.id = v.id; return; }
      out.push({...v, nt, key:'v' + out.length});
    });
    return out;
  }
  // best match for each transcript: the same id, or a name sharing most words; each video used once
  function autoMatch(P){
    const auto = {}, used = new Set();
    const pairs = [];
    P.tr.forEach((t, i) => P.vids.forEach(v => { const s = t.id && v.id && t.id === v.id ? 2 : overlap(t.nt, v.nt); if (s >= 0.5) pairs.push([s, i, v.key]); }));
    pairs.sort((a, b) => b[0] - a[0]).forEach(([, i, key]) => { if (auto[i] == null && !used.has(key)){ auto[i] = key; used.add(key); } });
    P.auto = auto;
    // a match the person set stays; the others follow the best guess, without taking a video already chosen by hand
    const byHand = new Set(Object.keys(P.hand).map(i => P.match[i]).filter(Boolean));
    P.tr.forEach((_, i) => { if (!P.hand[i]) P.match[i] = auto[i] && !byHand.has(auto[i]) ? auto[i] : ''; });
  }

  window.SpineLearnRead = {init: h => { H = h; }, words, toks, cap, median, num, chanName, baseName, readTranscript, readRetentionText,
    readRetentionFile, mergeVideos, autoMatch};
})();
