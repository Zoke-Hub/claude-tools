/* Spine: what the long-form engine's jobs share (window.SpineLongBase): text helpers, reading Claude's answer, the channel, voice and rules, and the work so far as prompt lines.
   Needs: core.js and measure.js, read at call time. Gives: SpineLongBase, used only by engine-long.js, which loads after it. */
(function(){
  'use strict';
  const core = () => window.SpineCore;   // read at call time, so a test can swap ask()
  const fail = (msg, partial) => new (core().SpineError)('bad_json', msg || 'Claude\'s answer came back in the wrong shape. Try again.', partial || '');
  const CAP = {angles:3, titles:3, people:6, research:12, notes:5, pts:8, parts:12, checks:6, facts:40};
  const meas = () => window.SpineMeasure;   // measure.js, loaded before the engines: every draft and fix is measured with it
  const NOFIX = 'No fix found that passes; edit by hand.';

  /* ---------- text helpers ---------- */
  const ENT = {amp:'&', lt:'<', gt:'>', quot:'"', apos:'\'', nbsp:' '};
  const decode = s => s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#'){ const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n ? String.fromCodePoint(n) : m; }
    const v = ENT[e.toLowerCase()]; return v === undefined ? m : v;
  });
  const INLINE = /<\/?(?:span|b|i|em|strong|u|a|mark|small|code|s|q|abbr)\b[^>]*>/gi;
  const str = v => v == null ? '' : typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v)
    : (typeof v === 'object' && !Array.isArray(v)) ? str(v.text ?? v.t ?? v.title ?? v.name ?? v.note ?? v.point ?? v.item ?? v.question ?? v.claim ?? v.l ?? '') : '';
  // one line of plain text: tags out, entities read, spaces collapsed
  const plain = v => decode(str(v).replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, '').replace(INLINE, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  // plain text that keeps its paragraph breaks (chat replies)
  const plainLines = v => paras(str(v), true).join('\n\n');
  const words = s => plain(s).split(/\s+/).filter(Boolean).length;
  const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  // paragraphs of a part: <p>, <div>, <br> and blank lines all break; inline tags vanish; app marks (<sup>) and sponsor blocks go
  function paras(src, asText){
    let s = String(src || '').replace(/\r/g, '')
      .replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, '')
      .replace(/<div class="block"[^>]*>[\s\S]*?<\/div>/gi, '\n\n')
      .replace(INLINE, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?(?:p|div|h[1-6]|li|ul|ol|blockquote|section|article|header|footer|pre|table|tr|td)\b[^>]*>/gi, '\n\n')
      .replace(/<[^>]*>/g, ' ');
    let out = s.split(/\n[ \t]*\n/);
    if (out.length === 1 && out[0].includes('\n')) out = out[0].split('\n');
    out = out.map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return asText ? out.map(decode) : out;
  }
  const textOf = html => paras(html, true).join('\n\n');            // for prompts
  const flatOf = html => paras(html, true).join(' ');               // for finding quotes
  const htmlOf = v => {                                             // <p> paragraphs only
    const src = Array.isArray(v) ? v.map(str).join('\n\n') : str(v);
    return paras(src, false).map(p => '<p>' + p + '</p>').join('');
  };
  const tail = (text, n) => { const w = text.split(/\s+/).filter(Boolean); return (w.length > n ? '… ' : '') + w.slice(-n).join(' '); };
  const head = (text, n) => { const w = text.split(/\s+/).filter(Boolean); return w.slice(0, n).join(' ') + (w.length > n ? ' …' : ''); };
  const clip = (s, max) => s.length > max ? s.slice(0, max) + '\n[… cut for length]' : s;

  // finds a quote in the text, word for word (after tags and spacing), and returns the text's own words, or ''
  const fold = s => s.replace(/[‘’ʼ]/g, '\'').replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '.');
  function locate(flat, quote){
    const q0 = plain(quote); if (!q0) return '';
    const F = fold(flat), Fl = F.toLowerCase();
    const tries = [q0, q0.replace(/^(?:\.\.\.|…)\s*|\s*(?:\.\.\.|…)$/g, ''), q0.replace(/^["'“‘]|["'”’]$/g, '')];
    tries.push(tries[1].replace(/^["'“‘]|["'”’]$/g, '').replace(/^(?:\.\.\.|…)\s*|\s*(?:\.\.\.|…)$/g, ''));
    for (const t of tries){
      const q = t.trim(); if (q.length < 3) continue;
      const fq = fold(q);
      // "…" folds to ".", which changes length; only exact-length folds map back safely
      let i = F.indexOf(fq); if (i < 0) i = Fl.indexOf(fq.toLowerCase());
      if (i >= 0 && fq.length === q.length) return flat.slice(i, i + q.length);
      if (i >= 0) return flat.slice(i, i + fq.length);
    }
    return '';
  }

  /* ---------- reading Claude's answer ---------- */
  async function askJSON(prompt, tier, o){
    const C = core(), opts = {tier, json: true};
    if (o && o.signal) opts.signal = o.signal;
    if (o && o.onText) opts.onText = o.onText;
    let v = await C.ask(prompt, opts);
    if (typeof v === 'string'){ const p = C.parseJSON(v); if (p === undefined) throw fail(null, v); v = p; }
    if (v == null) throw fail();
    return v;
  }
  const raw = v => { try { return JSON.stringify(v).slice(0, 2000); } catch { return ''; } };
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  // the list inside a near-miss: [..], {angles:[..]}, {result:{parts:[..]}}, or one item on its own
  function listOf(v, keys, itemKey){
    if (typeof v === 'string'){ const p = core().parseJSON(v); if (p === undefined) return null; v = p; }
    if (Array.isArray(v)) return v;
    if (!isObj(v)) return null;
    for (const k of keys) if (Array.isArray(v[k])) return v[k];
    if (itemKey && itemKey in v) return [v];
    const arrs = Object.values(v).filter(Array.isArray); if (arrs.length === 1) return arrs[0];
    for (const x of Object.values(v)) if (isObj(x)){ const r = listOf(x, keys, itemKey); if (r) return r; }
    return null;
  }
  // the object inside a near-miss: {..}, [{..}], {result:{..}}
  function objOf(v, keys){
    if (typeof v === 'string'){ const p = core().parseJSON(v); if (p === undefined) return null; v = p; }
    if (Array.isArray(v) && v.length && isObj(v[0])) v = v[0];
    if (!isObj(v)) return null;
    if (keys.some(k => k in v)) return v;
    for (const x of Object.values(v)) if (isObj(x) && keys.some(k => k in x)) return x;
    return null;
  }
  const pick = (o, ...ks) => { for (const k of ks) if (o && o[k] != null && o[k] !== '') return o[k]; return ''; };
  function strList(v, max){
    if (v == null || v === '') return [];
    if (typeof v === 'string') v = v.includes('\n') ? v.split('\n') : [v];
    if (!Array.isArray(v)) v = isObj(v) ? (listOf(v, ['items', 'list']) || [v]) : [v];
    const seen = new Set(), out = [];
    for (const x of v){
      const desc = isObj(x) && (x.role || x.why || x.what || x.description);
      const s = (desc && (x.name || x.who) ? plain(x.name || x.who) + ': ' + plain(desc) : plain(x)).replace(/^(?:[-*•]|\d+[.)])\s+/, '');
      if (s && !seen.has(s.toLowerCase())){ seen.add(s.toLowerCase()); out.push(s); }
    }
    return out.slice(0, max);
  }
  function num(v){
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    const s = plain(v), mmss = s.match(/(\d+):(\d{1,2})/);
    if (mmss) return +mmss[1] + mmss[2] / 60;
    const m = s.match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : NaN;
  }
  const flag = v => (v === true || v === 1 || /^(1|true|yes)$/i.test(plain(v))) ? 1 : 0;

  /* ---------- channel, voice and rules ---------- */
  const houseOnly = ch => !!(ch && ch.houseOnly);
  const chName = ch => plain(ch && ch.name) || 'this channel';
  // a learned channel (Learn from a channel): its voice, as lines Claude proposed from its popular videos and the writer approved
  const voiceLines = ch => (Array.isArray(ch && ch.voice) ? ch.voice : ch && ch.voice ? String(ch.voice).split(/\n+/) : []).map(plain).filter(Boolean);
  function who(channel, form){
    const what = form === 'short' ? 'YouTube Shorts' : 'long-form YouTube explainers (usually about 20 to 25 minutes)';
    return houseOnly(channel)
      ? `You are the writing partner in Spine, a studio for scripts of ${what}. This script is standalone: it has no channel voice of its own, so use the house craft only.`
      : channel && channel.learned ? `You are the writing partner in Spine, a studio for scripts of ${what}, writing in the style of ${chName(channel)}.`
      : `You are the writing partner in Spine, a studio for scripts of ${what}, writing for ${chName(channel)}, an explainer channel.`;
  }
  function langLine(l){
    const n = plain(l).trim();
    if (!n || /^(english|other)$/i.test(n)) return '';
    if (/^hindi$/i.test(n)) return 'Write in Hindi, in Roman letters (not Devanagari), natural spoken Hindi.';
    if (/^hinglish$/i.test(n)) return 'Write in Hinglish: Hindi and English mixed as people speak, in Roman letters; keep English words in English.';
    return 'Write in ' + n + '.';
  }
  const withLang = (v, channel) => { const l = langLine(channel && channel.language); return l ? v + '\n' + l + ' Keep the JSON keys in English.' : v; };
  // the channel's speaking pattern for a form ({long, short} on the channel), when it has been measured
  const speech = (channel, form) => channel && isObj(channel.speech) ? channel.speech[form === 'short' ? 'short' : 'long'] : null;
  function voice(channel, form){
    const s = meas() ? meas().speechBlock(speech(channel, form)) : '';
    return withLang(voice0(channel), channel) + (s ? '\n' + s : '');
  }
  function voice0(channel){
    const vl = voiceLines(channel);
    if (!houseOnly(channel) && (vl.length || (channel && channel.learned)))
      return vl.length ? `Voice: ${chName(channel)}'s own, as learned from its popular videos:\n` + vl.map(x => '- ' + x).join('\n') : 'Voice: plain, spoken, specific, in one consistent voice; the channel\'s own voice isn\'t learned yet.';
    return houseOnly(channel)
      ? 'Voice: plain, spoken, specific English in one consistent voice; no channel persona.'
      : `Voice: ${chName(channel)}'s presenter speaks in the first person: "I" for what they think; "we" only when the team is meant. Plain, spoken English, specific, warm and direct, with the human stakes before the mechanism.`;
  }
  const CRAFT = [
    'Specific beats general: one place, one object, one person the viewer can follow. Anything that would fit any video on the topic is too vague.',
    'Human stakes before mechanisms: who it happens to comes before how it works.',
    'History, policy and procedure are told by what changed for people and why, never as a list of dates. Follow a real person when you are sure every event tied to them is true. Never invent a person or say you made one up: where no real one is known, say who it happens to ("families on the ground floor") or put the viewer there ("say you get home at eleven").',
    'Few numbers, each set against another (then and now, here and there). No market sizes or industry totals: a viewer can\'t feel them.',
    'Clear on one hearing: say the point outright, in words the presenter would use to a friend. No riddles, no line that has to be worked out, no prop or phrase carried through as a running device.',
    'Every chapter opens on a hook: a question, a stake, a scene or a surprising checked fact; never a recap, a date or "let\'s look at".',
  ];
  const craft = (writing = true) => 'The standard:\n' + [...(writing ? CRAFT : CRAFT.slice(0, 5)), ...(window.SpineMeasure ? window.SpineMeasure.PERSON.slice(0, writing ? undefined : 1) : [])].map(s => '- ' + s).join('\n');
  const FACTS = 'Nothing you write counts as checked fact. Don\'t state a figure, date, name or quote as settled unless you are sure of it; never put words in quotation marks that the person didn\'t say.';

  // learnings, not data: a rule's lesson keeps the lesson and drops the study it came from
  const META = /\b(stays? a lead|confirm(?:ed)?|beyond chance|borne out|too few cases|gaps were small)\b/i;
  const STUDYREF = /\b\d+[- ](?:\w+ )?videos?\b|\b(?:two|three)-video\b|back-?test|retention study|title tests|A\/B|\bstud(?:y|ies)\b/i;
  function lesson(s){
    let t = plain(s)
      .replace(/\s*\([^()]*\d[^()]*\)/g, '')                                            // dated or numbered asides
      .replace(/^craft only:\s*/i, '')
      .replace(/\b(?:across|in|on|from)\s+\d+\s+(?:\w+\s+)?(?:long\s+)?videos?,?\s*/gi, '')
      .replace(/\s*\b(?:in|from|across|on)\s+(?:the\s+|\w+'s\s+|a\s+)?(?:rough\s+)?(?:\d+|two|three)?-?(?:video\s+)?(?:retention study|back-?test|title tests|A\/B tests?)\b/gi, '');
    const keep = [];
    for (const sentence of t.split(/(?<=[.!?])\s+/)){
      const parts = sentence.split(/;\s*/).map(c => c.trim().replace(/^[,:\s]+/, '')).filter(c => c && !META.test(c) && !STUDYREF.test(c));
      if (parts.length) keep.push(cap1(parts.join('; ').replace(/[;,]\s*$/, '')).replace(/([^.!?…"”])$/, '$1.'));
    }
    const out = keep.join(' ').replace(/\s+([,.;])/g, '$1').trim();
    return out.split(/\s+/).length < 4 ? '' : out;               // a stub left after the study went says nothing
  }
  const NOT_WRITING = /^(rule for the studio|workflow|no flag|no note)|studio lists/i;
  const counted = r => plain(r.label) !== 'Not supported';
  // Claude judges a rule whose spot says so, and every rule whose old measure was an English word list (measure.js BY_CLAUDE)
  const wordRule = r => !!(meas() && meas().byClaude(r));
  const byClaude = r => /^claude\b/i.test(plain(r.spot)) || wordRule(r);
  function usable(rules, channel, form){
    return (Array.isArray(rules) ? rules : []).filter(r => isObj(r) && plain(r.title))
      .filter(r => !houseOnly(channel) || r.set === 'house' || r.layer === 'house' || r.layer === 'learned' || /^H-/.test(plain(r.id)))   // learned: the channel's own approved rules (the page passes only the current channel's)
      .filter(r => !form || !r.form || r.form === 'any' || (form === 'short' ? r.form === 'shorts' : r.form === 'longform'))
      .sort((a, b) => (b.weight === 'high') - (a.weight === 'high'));
  }
  function ruleLine(r, withSpot){
    let s = `- [${plain(r.id)}] ${plain(r.title).replace(/([^.!?])$/, '$1.')}`;
    const why = lesson(r.why), better = lesson(r.better), when = lesson(r.when_needed);
    if (why) s += ' ' + why;
    if (better) s += ' Better: ' + better;
    if (when) s += ' Exception: ' + when;
    if (withSpot){ const spot = wordRule(r) ? cap1(meas().BY_CLAUDE[meas().ruleId(r)]) : lesson(plain(r.spot).replace(/^claude\s*:\s*/i, '')); if (spot) s += ' Look for: ' + spot; }
    return s;
  }
  // rules for writing: counted rules as lessons, "Not supported" ones as craft notes only
  function rulesForWriting(rules, channel, form){
    const L = usable(rules, channel, form).filter(r => !NOT_WRITING.test(plain(r.spot)));
    const main = L.filter(counted), notes = L.filter(r => !counted(r));
    let s = '';
    if (main.length) s += 'Rules (lessons to follow; a rule about the opening, the close, the sponsor or a skit applies only there):\n' + main.map(r => ruleLine(r)).join('\n');
    if (notes.length) s += (s ? '\n' : '') + 'Craft notes (optional; never requirements):\n' + notes.map(r => ruleLine(r)).join('\n');
    return s;
  }
  // rules for judging: only Claude's own, never craft notes or measured ones
  // a whole-script pass can't be judged from one part
  const WHOLE = /a pass, not a flag|^claude\s*:\s*whole script/i;
  const rulesForJudging = (rules, channel) => usable(rules, channel).filter(r => counted(r) && byClaude(r) && !WHOLE.test(plain(r.spot)));

  /* ---------- describing the work so far ---------- */
  function briefText(b, angle){
    if (!b && !angle) return '';
    if (typeof b === 'string') return b.trim();
    b = b || {}; const a = angle || b.angle || {};
    const rows = [
      ['Title', pick(b, 'title')],
      ['The question the video answers', pick(b, 'question', 'qq') || pick(a, 'qq')],
      ['Angle', pick(a, 'q')],
      ['The one thing the viewer learns', pick(b, 'oneThing')],
      ['The viewer\'s stake', pick(b, 'stake') || pick(a, 'stake')],
      ['Why now', pick(b, 'now') || pick(a, 'now')],
      ['People to follow', strList(b.people, 8).join('; ')],
      ['Still to research (unknown until checked)', strList(b.toResearch, 15).join('; ')],
      ['Notes', strList(b.notes, 8).join('; ')],
    ];
    return rows.filter(r => plain(r[1])).map(r => `${r[0]}: ${plain(r[1])}`).join('\n');
  }
  // what the writer pasted on Start goes on to every job that writes from the brief: their facts and wording must not stop at the brief
  const PASTED = 'What the writer pasted on Start (their own notes or draft: use its facts and any wording worth keeping. A figure or name given here is the writer\'s, so write it plainly even if the brief lists it for research; every claim still goes to fact-checking)';
  const pastedText = b => isObj(b) && plain(b.pasted) ? block(PASTED, clip(textOf(str(b.pasted)) || plain(b.pasted), 30000)) : '';
  function angleText(a){
    if (!a) return '';
    if (typeof a === 'string') return a.trim();
    return [['Angle', a.q], ['Question', a.qq], ['Stake', a.stake], ['Why now', a.now], ['Title options', strList(a.t, 3).join(' | ')]]
      .filter(r => plain(r[1])).map(r => `${r[0]}: ${plain(r[1])}`).join('\n');
  }
  const role = (p, i, n) => p && p.sp ? 'sponsor' : (p && p.edge && i === 0) || i === 0 ? 'cold open' : (p && p.edge) || i === n - 1 ? 'close' : '';
  function partsText(parts, mark, withPts){
    const P = Array.isArray(parts) ? parts : [];
    return P.map((p, i) => {
      const r = role(p, i, P.length), est = num(p && (p.m ?? p.est));
      let s = `${i === mark ? '>> ' : '   '}${i + 1}. ${plain(p && p.name) || (r === 'sponsor' ? 'Sponsor' : 'Part')}`;
      const tags = [r, Number.isFinite(est) ? `about ${+est.toFixed(2)} min` : ''].filter(Boolean);
      if (tags.length) s += ` (${tags.join(', ')})`;
      const sum = plain(p && p.sum); if (sum) s += `: ${sum}`;
      if (withPts){ const pts = strList(p && p.pts, 8); if (pts.length) s += '\n      points: ' + pts.join(' / '); }
      return s;
    }).join('\n');
  }
  function outlineFor(outlines, parts, i){
    if (!outlines) return [];
    const p = (parts || [])[i] || {};
    let o = Array.isArray(outlines) ? outlines[i] : (outlines[p.id] ?? outlines[i]);
    if (Array.isArray(outlines) && p.id != null){ const byId = outlines.find(x => isObj(x) && x.id === p.id); if (byId) o = byId; }
    return strList(Array.isArray(o) ? o : o && o.pts, 8);
  }
  const block = (label, body) => plain(body) ? `${label}:\n"""\n${body}\n"""` : '';
  const join = (...xs) => xs.filter(x => x && String(x).trim()).join('\n\n');

  window.SpineLongBase = {fail, CAP, meas, NOFIX, str, plain, plainLines, words, textOf, flatOf, htmlOf, tail, head, clip, locate, askJSON, raw,
    isObj, listOf, objOf, pick, strList, num, flag, chName, who, withLang, speech, voice, craft, FACTS, lesson, wordRule, usable, ruleLine,
    rulesForWriting, rulesForJudging, briefText, pastedText, PASTED, angleText, role, partsText, outlineFor, block, join};
})();
