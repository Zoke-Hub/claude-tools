/* Spine: the measured checks (window.SpineMeasure).
   Pure text functions: no DOM, no fetch, no Claude. The page's measured checks and the engines' checks on what Claude writes
   both run through here, so a draft or a suggested fix is measured exactly as the checks panel will measure it.
   Contract: Tools and Setup/script-studio/PHASE3_ENGINE_CONTRACT_2026-12-04.md (SpineMeasure) */
(function(){
  'use strict';

  const PACE = 2.9;              // spoken words a second, when the caller gives none
  const RUN_LEN = 4;             // sentences in a row; three alike is how people talk (presenters do it all the time, and it costs no viewers)
  const RUN_BAND = 0.2;          // within a fifth of the longest (about 4 words at 20)
  const RUN_MIN = 5;             // shorter sentences break a run
  const LONG_WORDS = 25;         // over this a sentence is long: one on its own is fine, two in a row are not
  const MAX_WORDS = 40;          // over this, too long to say or follow, even alone
  const ADD_ROOM = 25;           // an "add" fix may add one short sentence at most

  /* ---------- sentences and words ---------- */
  const str = t => t == null ? '' : String(t);
  // a full stop inside a figure (2.9), an address (example.com) or initials (U.S.) doesn't end a sentence; any script's letters count as words
  const SENT = /(?:[^.!?…।]|\.(?=[\d\p{Ll}])|(?<=(?<!\p{L})\p{Lu})\.(?=\p{Lu})|(?<=\.\p{Lu})\.(?= \p{Ll}))+(?:[.!?…।]+["'”’)\]]*|$)/gu;
  const sentences = t => (str(t).replace(/\s+/g, ' ').match(SENT) || []).map(x => x.trim()).filter(x => /[\p{L}\p{N}]/u.test(x));
  const words = t => str(t).split(/\s+/).filter(Boolean).length;
  const head7 = t => { const w = str(t).split(/\s+/).slice(0, 7).join(' '); return words(t) > 7 ? w + '…' : w; };
  const lower = t => str(t).toLowerCase().replace(/[‘’]/g, '\'');

  // runs of RUN_LEN or more sentences in a row of about the same length; L is the sentences' word counts, the result lists indexes into it
  function runsOf(L){
    const out = []; let run = [];
    const flush = () => { if (run.length >= RUN_LEN) out.push(run); run = []; };
    L.forEach((n, i) => {
      if (n < RUN_MIN){ flush(); return; }
      if (run.length){ const all = run.map(j => L[j]).concat(n), hi = Math.max(...all); if ((hi - Math.min(...all)) / hi > RUN_BAND) flush(); }
      run.push(i);
    });
    flush();
    return out;
  }
  // the sentences too long to say: over MAX_WORDS, or the second of two long ones in a row; indexes into L
  const longOf = L => L.map((n, i) => i).filter(i => L[i] > MAX_WORDS || (L[i] > LONG_WORDS && L[i - 1] > LONG_WORDS && L[i - 1] <= MAX_WORDS));
  // the most figures within about 20 seconds of speech
  function figurePeak(text, pace){
    const w = str(text).split(/\s+/).filter(Boolean), N = Math.max(10, Math.round(20 * (pace || PACE))), pre = [0];
    w.forEach(x => pre.push(pre[pre.length - 1] + (/\d/.test(x) ? 1 : 0)));
    // a text shorter than the window is one window (else a short part or a Short could never be flagged)
    let best = w.length < N ? pre[w.length] : 0; for (let i = 0; i + N <= w.length; i++) best = Math.max(best, pre[i + N] - pre[i]);
    return best;
  }

  /* ---------- the page's measured checks: language-free only ---------- */
  // Wording that depends on words (stock phrases, filler, machine-made patterns, asks, break lines) is judged by Claude in the
  // script's own language (BY_CLAUDE below; Zoke's decision 58, 2026-12-05). No word list raises a check here.
  // The two English lists below are only a cheap extra guard on fixes, for English scripts (audit, checkFix); never a check.
  const STOCK = ['in today\'s world', 'at the end of the day', 'it\'s no secret', 'needless to say', 'in this day and age', 'when all is said and done', 'it goes without saying', 'without further ado', 'let\'s dive in', 'buckle up', 'in a nutshell', 'game changer', 'think outside the box'];
  const NOTX = /\b(?:it's|this is|that's|it is) not (?:just |only |about )?[^.,;!?]{1,40}[,;—-]\s*(?:it's|but|it is|that's)/g;
  const notX = t => (lower(t).match(NOTX) || []).length;

  // the rules whose old measure was an English word list: Claude judges them, in the script's language; each value says what to look for
  const BY_CLAUDE = {
    'H-WD-03': 'stock phrases and filler as a native editor of the script\'s language hears them: set phrases any video could use, throat-clearing, empty intensifiers, lines that say nothing. A small spoken word the presenter would really say ("actually", "you know") is voice, not filler, unless they pile up.',
    'H-WD-04': 'patterns that make writing sound machine-made, in the script\'s language: "it\'s not X, it\'s Y" turns and their equivalents, groups of three by reflex, a summary line closing every paragraph, the same sentence shape again and again. One that truly fits may stay.',
    'H-WR-10': 'a way into the sponsor that announces a break or a pause, in any wording, instead of carrying the open question into the read.',
    'H-SH-07': 'more than one ask at the end, or an ask block longer than about 3 seconds spoken, in any wording.',
    'AS-END-01': 'a last line that is an ask (follow, subscribe, share, comment, a link), in any wording, instead of the payoff.',
    'AS-END-02': 'more than one ask at the end, or an ask longer than about 3 seconds spoken, in any wording.',
    'AS-END-04': 'a close that asks for opinions ("what do you think", "let me know", "comment below", or the same in the script\'s language).',
    'AS-SCR-01': 'a figure given as a market or industry total (its size or worth) rather than tied to the one thing, person or company.',
    'AS-SCR-02': 'a question asking the viewer to decide ("would you", "should we", "do you think", or the same in the script\'s language) before the last line.',
    'AS-SCR-03': 'a line before the last that points elsewhere ("check out", "link in the description", "watch the full video", or the same in the script\'s language).',
    'AS-HOOK-08': 'a hook that opens on a miracle claim ("you can now…?") or a warning ("warning", "don\'t use … before"), in any wording.',
    'AS-HOOK-09': 'a hook that opens on a generic call-out ("if you\'re worried about…", "you need to hear this") or a bare topic label with no specific object, in any wording.',
  };
  const byClaude = r => Object.prototype.hasOwnProperty.call(BY_CLAUDE, ruleId(r));
  // the language a script is in, as a name for prompts ('' or English -> English; Other -> the script's own language)
  const langName = l => { const n = str(l).trim(); return !n || /^english$/i.test(n) ? 'English' : /^other$/i.test(n) ? '' : n; };
  // what every judge prompt says about the word-based rules it carries (ids), in the script's language
  function wording(ids, language){
    const L = (ids || []).filter(Boolean); if (!L.length) return '';
    const n = langName(language), the = n || 'the script\'s own language', ed = n ? `a native ${n} editor` : 'a native editor of that language';
    return [
      `Language: the script is in ${the}. Judge ${L.map(x => '[' + x + ']').join(', ')} in ${the}, as ${ed} would hear the script read aloud: by ear, not from a list, and never by translating English phrases.`,
      /^hinglish$/i.test(n) ? 'Hinglish mixes Hindi and English as people speak: an English word inside a Hindi sentence is not a fault in itself. Judge the filler, stock phrases and machine-made patterns of the mix itself.' : '',
      n && !/^english$/i.test(n) ? `Every replacement is in ${n} too, written as the script writes it${/^(hindi|hinglish)$/i.test(n) ? ' (Roman letters, not Devanagari)' : ''}.` : '',
      'Each of these problems names its rule by id, and its replacement follows the same rules as every other: no longer than the words it replaces, and it keeps the rhythm.',
    ].filter(Boolean).join('\n');
  }

  // every measure on one text: {ruleId: short detail}, only the ones that fire; eng: the long-sentence limits are set for English
  function measureText(text, o = {}){
    const eng = o.eng !== false, out = {}, sents = sentences(text);
    const best = figurePeak(text, o.pace);
    if (best > 2) out['H-WR-04'] = `${best} figures within about 20 seconds (${best * 3} a minute); more than 6 a minute tires the ear`;
    const L = sents.map(words), runs = runsOf(L);
    if (runs.length){ const r = runs[0].map(i => L[i]); out['H-WD-01'] = `${r.length} sentences in a row of ${Math.min(...r)} to ${Math.max(...r)} words`; }
    if (eng){
      const I = longOf(L), over = I.filter(i => L[i] > MAX_WORDS).sort((a, b) => L[b] - L[a]);
      if (over.length) out['H-WD-02'] = `${over.length === 1 ? 'One sentence is' : over.length + ' sentences are'} over ${MAX_WORDS} words; the longest is ${L[over[0]]} words ("${head7(sents[over[0]])}")`;
      else if (I.length) out['H-WD-02'] = `Two long sentences in a row, ${L[I[0] - 1]} and ${L[I[0]]} words (the second starts "${head7(sents[I[0]])}")`;
    }
    for (let i = 1; i < sents.length; i++) if (/\?["'”’)]*$/.test(sents[i]) && /\?["'”’)]*$/.test(sents[i - 1])){ out['AL-WR-04'] = `Two questions in a row: "${head7(sents[i - 1])}" "${head7(sents[i])}"`; break; }
    return out;
  }

  /* ---------- numbered sentences, paragraph by paragraph ---------- */
  const parasOf = t => str(t).replace(/\r/g, '').split(/\n[ \t]*\n/).map(p => p.replace(/\s+/g, ' ').trim());
  // [{n, p, s, w}]: number from 1, paragraph index, sentence, words
  function list(t){
    const out = [];
    parasOf(t).forEach((p, pi) => sentences(p).forEach(s => out.push({n: out.length + 1, p: pi, s, w: words(s)})));
    return out;
  }
  // "[1] (12 words) …", a blank line between paragraphs
  function numbered(t){
    let last = -1;
    return list(t).map(x => { const gap = last >= 0 && x.p !== last ? '\n' : ''; last = x.p; return `${gap}[${x.n}] (${x.w} words) ${x.s}`; }).join('\n');
  }
  const BLANK = /\[[^\]\d][^\]]{0,120}\]/;   // "[App name]", "[amount]": something left to fill in, which nobody can say aloud
  // the rhythm problems a repair pass can fix, and blanks left in the text: runs of similar length and sentences too long to say (longOf), as sentence numbers
  function rhythm(t, o = {}){
    const S = list(t), runs = runsOf(S.map(x => x.w)).map(r => r.map(i => S[i].n));
    const long = o.eng === false ? [] : longOf(S.map(x => x.w)).map(i => S[i].n), blank = S.filter(x => BLANK.test(x.s)).map(x => x.n);
    return {sents: S, runs, long, blank, count: runs.reduce((a, r) => a + r.length, 0) + long.length + 5 * blank.length};
  }
  // the sentences a measured check points at, as one span of the text to rewrite ('' when there is none)
  function flagged(t, rule){
    const id = ruleId(rule), R = rhythm(t);
    if (id === 'H-WD-02'){ const x = R.long.map(n => R.sents[n - 1]).sort((a, b) => b.w - a.w)[0]; return x ? x.s : ''; }
    if (id === 'H-WD-01' && R.runs.length){
      const by = new Map(); R.runs[0].forEach(n => { const x = R.sents[n - 1]; by.set(x.p, (by.get(x.p) || []).concat(x)); });
      const best = [...by.values()].sort((a, b) => b.length - a.length)[0];   // one paragraph only, so the fix can't merge paragraphs
      return best.map(x => x.s).join(' ');
    }
    if (id === 'H-WR-04'){   // the sentences of one paragraph that hold the most figures within about 20 seconds
      const N = Math.round(20 * PACE), figs = s => s.split(/\s+/).filter(x => /\d/.test(x)).length; let best = {n: 2, s: ''};
      R.sents.forEach((a, i) => { if (!figs(a.s)) return; let w = 0, n = 0; const run = [];
        for (const x of R.sents.slice(i)){ if (x.p !== a.p || (w += x.w) > N) break; run.push(x.s); n += figs(x.s); if (figs(x.s) && n > best.n) best = {n, s: run.join(' ')}; } });
      return best.s;
    }
    return '';
  }
  // the text with numbered sentences replaced (map: {n: text}; '' drops a sentence); only `allow(n)` numbers change
  function toMap(v){
    const m = new Map();
    if (v && typeof v === 'object' && !Array.isArray(v) && v.sentences) v = v.sentences;
    if (Array.isArray(v)) v.forEach(x => { if (x && typeof x === 'object'){ const n = parseInt(x.n ?? x.num ?? x.sentence ?? x.id, 10), s = x.text ?? x.now ?? x.s; if (n && typeof s === 'string') m.set(n, s); } });
    else if (v && typeof v === 'object') Object.keys(v).forEach(k => { const n = parseInt(String(k).replace(/\D/g, ''), 10); if (n && typeof v[k] === 'string') m.set(n, v[k]); });
    return m;
  }
  function rebuild(t, v, allow){
    const m = toMap(v), S = list(t), paras = parasOf(t);
    let changed = 0;
    for (const [n] of m) if (!S[n - 1] || (allow && !allow(n))) m.delete(n);
    if (!m.size) return {text: t, paras, changed: 0};
    const out = paras.map((p, pi) => {
      const mine = S.filter(x => x.p === pi);
      if (!mine.some(x => m.has(x.n))) return p;
      return mine.map(x => { if (!m.has(x.n)) return x.s; const s = m.get(x.n).replace(/\s+/g, ' ').trim(); if (s !== x.s) changed++; return s; }).filter(Boolean).join(' ');
    });
    return {text: out.filter(Boolean).join('\n\n'), paras: out, changed};
  }
  // the sentence before the quote, the sentence(s) holding it, and the sentence after
  function around(t, quote){
    const flat = str(t).replace(/\s+/g, ' ').trim(), q = str(quote).replace(/\s+/g, ' ').trim();
    let i = q ? flat.indexOf(q) : -1; if (i < 0 && q) i = flat.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return {before: '', within: '', after: ''};
    const S = []; let pos = 0;
    for (const s of sentences(flat)){ const j = flat.indexOf(s, pos); if (j < 0) continue; S.push({s, a: j, b: j + s.length}); pos = j + s.length; }
    const end = i + q.length, inside = S.filter(x => x.b > i && x.a < end);
    if (!inside.length) return {before: '', within: q, after: ''};
    const k0 = S.indexOf(inside[0]), k1 = S.indexOf(inside[inside.length - 1]);
    return {before: k0 > 0 ? S[k0 - 1].s : '', within: inside.map(x => x.s).join(' '), after: S[k1 + 1] ? S[k1 + 1].s : ''};
  }

  /* ---------- the same limits in words, for every prompt that writes or fixes ---------- */
  const RHYTHM = [
    'Mix short and long sentences: a short one (under 8 words) lands a point; a longer one builds to it.',
    'Let lengths vary the way speech does. Three sentences of about the same length are fine now and then; four in a row drone. Never pad, chop or bend a good line only to change its length.',
    `Most sentences run under 20 words. Now and then let one run long, up to ${MAX_WORDS} words, when a single thought carries it on simple links ("and", "so", "because") and it is easy to say aloud. Never two sentences over ${LONG_WORDS} words in a row.`,
    'No padding: every sentence carries a fact, a picture or a turn. No throat-clearing ("here\'s the thing", "it\'s worth noting", "let\'s take a look") and no restating what was just said.',
  ];

  // who the presenter is, in both engines' craft; the first line goes to every job, the rest to the ones that write.
  // What the blind judges missed in Spine's scripts beside the channel's own (2026-12-26)
  const PERSON = [
    'Never invent what the presenter did, saw or felt: no made-up visit, interview, test or memory, and no "I found a report" or "I looked into it". "I" is for what the presenter thinks, and for what the writer pasted.',
    'The presenter is a person, not a narrator: now and then they react to a fact in a few words of their own (surprise, doubt, a dry joke about the system) and move on. A reaction is what they think, never something they did.',
    'Say once whose claim it is and move on; never "the company says" line after line. A figure that needs a limit gets it in the same breath, never used first and taken back later.',
    'Nothing that only works on paper: no matched pair of lines ("The child inside is cooler. The man outside is hotter."), no mechanism nobody could picture by ear, no neat little moral shutting every paragraph, no staged surprise ("I assumed…", "I didn\'t expect…"), not one "So" after another.',
  ];

  // which checks are shown: story and structure first, then the first MAX_WORDING on wording. On 137 published videos the story checks
  // fell where more viewers left and the wording ones mostly didn't (Studies/Rule Tests/Real Scripts, 2026-12-26)
  const MAX_WORDING = 2;
  const FEW = `Story, structure and endings first: they decide whether people stay. At most ${MAX_WORDING} of the problems may be about wording, and only where the words really get in the way.`;
  const few = list => [...list.filter(x => x.kind !== 'wording'), ...list.filter(x => x.kind === 'wording').slice(0, MAX_WORDING)];

  // how every suggested fix is written; checkFix below holds Claude to the measurable parts
  const FIXING = [
    'Do exactly what the rule asks, and nothing else. If the problem is something extra (a second idea, a detour, a half-told aside), the fix cuts it. If the problem lies between lines (a question and the line that should answer it, a hand-off), the fix rewrites those lines together so they hold.',
    'Cutting is the default: the replacement is no longer than the words it replaces. Only a rule that asks for something missing (a person, a stake, a verdict, an explanation) may add, and then one short sentence at most.',
    'Read it in place: it follows the sentence before and leads into the sentence after, in the same voice.',
    `Keep the rhythm: with the sentences either side, no four in a row of about the same length; no sentence over ${MAX_WORDS} words and no two over ${LONG_WORDS} in a row; no new figures, names or dates.`,
    'how: one plain line on how the replacement answers the check (for example "drops the second example, so the part keeps one idea").',
  ];

  /* ---------- checking a suggested fix ---------- */
  const ruleId = r => { const m = str(r && typeof r === 'object' ? r.id : r).toUpperCase().match(/[A-Z]+(?:-[A-Z]+)*-\d+/); return m ? m[0] : ''; };
  // what a measured rule's fix must reduce
  const NEED = {'H-WD-01': 'runs', 'H-WD-02': 'long', 'H-WR-04': 'figs'};
  const needOf = r => NEED[ruleId(r)] || '';
  // rules whose fix is to add something (a person, a stake, a verdict, an explanation); every other fix cuts or replaces
  const ADD_IDS = new Set(['H-WR-03', 'H-WR-11', 'H-WR-12', 'H-OUT-02', 'H-OUT-03', 'H-OUT-04', 'H-BRIEF-02', 'H-SH-04', 'AL-WR-06', 'AL-WR-07', 'AL-WR-08', 'AL-WR-10', 'AL-BRIEF-02', 'AL-OUT-01', 'AL-OUT-03']);
  const ADD_TITLE = /^(add|name|put (?:a|the)|explain|set (?:every|each)|say why|correct|bring)\b/i;
  const ADD_NOTE = /\b(add|adds|adding|expand|longer|more detail|explain|elaborate|include|mention)\b/i;
  const addsSomething = (rule, note) => ADD_IDS.has(ruleId(rule)) || (rule && typeof rule === 'object' && ADD_TITLE.test(str(rule.title).trim())) || (!!note && ADD_NOTE.test(str(note)));

  const fold = s => str(s).toLowerCase().replace(/[‘’ʼ]/g, '\'').replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\p{L}\p{N}]+/gu, '');
  const same = (a, b) => fold(a) === fold(b);
  function applyAt(t, quote, now){
    const s = str(t);
    let i = s.indexOf(quote); if (i < 0) i = s.toLowerCase().indexOf(str(quote).toLowerCase());
    return i < 0 ? null : s.slice(0, i) + now + s.slice(i + quote.length);
  }
  function audit(t, o){
    const S = sentences(t), L = S.map(words), runs = runsOf(L);
    return {runs: runs.reduce((a, r) => a + r.length, 0), runLens: runs.map(r => r.map(i => L[i])), long: o.eng === false ? 0 : longOf(L).length,
      longest: Math.max(0, ...L), figs: figurePeak(t, o.pace), stock: o.eng === false ? 0 : STOCK.filter(x => lower(t).includes(x)).length, notX: o.eng === false ? 0 : notX(t)};
  }
  // a substance fix that only swaps one word for another (a linking word aside) hasn't answered its check
  const LINKS = new Set(['and', 'then', 'so', 'but', 'because', 'yet', 'which', 'while', 'though', 'although', 'actually', 'since', 'or', 'now', 'still']);
  const bag = t => str(t).toLowerCase().replace(/[‘’ʼ]/g, '\'').split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  function oneWordSwap(q, now){
    const a = bag(q), b = bag(now), left = b.slice(), gone = [];
    a.forEach(w => { const i = left.indexOf(w); if (i >= 0) left.splice(i, 1); else gone.push(w); });
    return gone.length <= 1 && left.length <= 1 && (gone.length + left.length) > 0 && !gone.concat(left).some(w => LINKS.has(w));
  }
  // {ok, reason, text}: the fix put in place of the quote, measured against the text as it was
  // add: the rule asks for something missing; need: what a measured rule's fix must reduce; substance: a story or structure check, so a one-word swap can't answer it
  // dated: the fix ties a claim to its date, so that one date isn't counted as another figure
  function checkFix(o = {}){
    const t = str(o.text), q = str(o.quote).replace(/\s+/g, ' ').trim(), now = str(o.now).replace(/\s+/g, ' ').trim(), opt = {eng: o.eng, pace: o.pace};
    if (!now) return {ok: false, reason: 'it gave no replacement', text: t};
    if (same(q, now)) return {ok: false, reason: 'the replacement is the same as the words it replaces', text: t};
    const qw = words(q), nw = words(now);
    if (!o.add && nw > qw + (qw >= 6 ? 2 : 0)) return {ok: false, reason: `it is longer than the words it replaces (${nw} words for ${qw}); this rule is fixed by cutting or rewording, never by adding`, text: t};
    if (o.add && nw > qw + ADD_ROOM) return {ok: false, reason: `it adds too much (${nw} words for ${qw}); add one short sentence at most`, text: t};
    if (o.substance && qw >= 6 && oneWordSwap(q, now)) return {ok: false, reason: 'it only swaps one word, which doesn\'t answer the check; change what the check is about (cut, reorder or rewrite the lines)', text: t};
    const after = applyAt(t, q, now);
    if (after == null) return {ok: false, reason: 'the quoted words are not in the text', text: t};
    const A = audit(t, opt), B = audit(after, opt), bad = [];
    if (B.runs > A.runs){ const had = new Set(A.runLens.map(r => r.join(','))), r = B.runLens.find(x => !had.has(x.join(','))) || B.runLens[0]; bad.push(`it makes ${r.length} sentences in a row of about the same length (${r.join(', ')} words); mix a short sentence with a longer one`); }
    if (B.long > A.long) bad.push(`it makes a sentence too long to say (over ${MAX_WORDS} words, or two over ${LONG_WORDS} in a row; the longest is ${B.longest}); split it`);
    if (B.figs > 2 && B.figs > A.figs + (o.dated ? 1 : 0)) bad.push(`it stacks ${B.figs} figures within about 20 seconds`);
    // English scripts only: the two English lists catch a fix that brings in a stock phrase or a not-X turn (audit gives 0 in other languages)
    if (B.stock > A.stock) bad.push('it adds a stock phrase');
    if (B.notX > A.notX) bad.push('it adds an "it\'s not X, it\'s Y" turn');
    if (o.need === 'runs' && !(B.runs < A.runs)) bad.push('it leaves the run of sentences of about the same length');
    if (o.need === 'long' && !(B.long < A.long)) bad.push(`it leaves a sentence over ${MAX_WORDS} words, or two over ${LONG_WORDS} in a row`);
    if (o.facts){ const gone = lostFacts(q, now); if (gone.length) bad.push(`it loses ${gone.join(', ')}; keep every figure and name`); }
    if (o.need === 'figs' && !(B.figs < A.figs)) bad.push('it leaves the figures stacked as tightly');
    return bad.length ? {ok: false, reason: bad.join('; '), text: after} : {ok: true, reason: '', text: after};
  }

  /* ---------- facts a rewrite must not lose ---------- */
  const SMALL = {one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10'};
  const figuresIn = t => (str(t).match(/\d[\d,.]*/g) || []).map(x => x.replace(/,/g, '').replace(/\.$/, ''));
  // the figures and names in `a` that are gone from `b`; a name is a capitalised word that doesn't open its sentence
  function lostFacts(a, b){
    const have = new Set(figuresIn(b).concat((lower(b).match(/[a-z]+/g) || []).map(w => SMALL[w]).filter(Boolean))), low = lower(b), gone = [];
    figuresIn(a).forEach(n => { if (!have.has(n)) gone.push(n); });
    sentences(a).forEach(s => (s.replace(/^[^\p{L}\p{N}]*\S+/u, '').match(/(?<![\p{L}\p{N}'’])\p{Lu}[\p{L}\p{N}-]+/gu) || []).forEach(w => { if (!low.includes(lower(w))) gone.push(w); }));
    return [...new Set(gone)];
  }

  /* ---------- how a channel talks: its speaking pattern ---------- */
  // Shares measured on its real transcripts, in stretches about as long as a part, so a draft of one part can be set beside them.
  // Only the ranges are kept, never the transcripts. The word counts (linking words, contractions, I/we) are for English.
  const CHUNK = 20, MIN_SENTS = 40;
  const LINK_START = new Set(['and', 'but', 'so', 'because', 'now', 'or', 'then']);
  const FIRST = new Set(['i', 'i\'m', 'i\'ve', 'i\'d', 'i\'ll', 'me', 'my', 'we', 'we\'re', 'we\'ve', 'we\'ll', 'us', 'our']);
  const CONTR = /^(?:\p{L}+(?:n't|'re|'ve|'ll|'d|'m)|(?:it|that|there|here|what|who|he|she|let|where|how)'s)$/u;
  const WORDY = ['link', 'contr', 'first', 'chat'];
  // the small words people say while talking; how often a channel's presenter really uses them is part of its voice
  const CHAT = /\b(?:actually|basically|honestly|literally|okay|ok|you know|i mean|kind of|sort of)\b/gi;
  function speechOf(S, eng){
    const L = S.map(words), n = L.length || 1, mean = L.reduce((a, x) => a + x, 0) / n, w = bag(S.join(' ')), N = w.length || 1;
    const out = {mean, spread: Math.sqrt(L.reduce((a, x) => a + (x - mean) ** 2, 0) / n), short: L.filter(x => x < 6).length / n, long: L.filter(x => x > LONG_WORDS).length / n};
    if (eng !== false){ out.link = S.filter(s => LINK_START.has(bag(s)[0])).length / n; out.contr = w.filter(x => CONTR.test(x)).length / N; out.first = w.filter(x => FIRST.has(x)).length / N; out.chat = (S.join(' ').match(CHAT) || []).length / N; }
    return out;
  }
  // texts: one transcript each. Returns {key: [low, middle, high]}, or null when there is too little, or no punctuation to measure by (raw captions)
  function patternOf(texts, o = {}){
    const parts = [], all = [];
    (Array.isArray(texts) ? texts : [texts]).forEach(t => { const S = sentences(t); if (!S.length || words(t) / S.length > 30) return; all.push(...S);
      const k = Math.max(1, Math.round(S.length / CHUNK)), step = S.length / k; for (let i = 0; i < k; i++) parts.push(S.slice(Math.round(i * step), Math.round((i + 1) * step))); });
    if (all.length < MIN_SENTS || parts.length < 3) return null;
    const M = parts.map(p => speechOf(p, o.eng)), whole = speechOf(all, o.eng), r = (k, x) => k === 'mean' || k === 'spread' ? Math.round(x * 2) / 2 : k === 'chat' ? Math.round(x * 1000) / 1000 : Math.round(x * 100) / 100, out = {};
    Object.keys(whole).forEach(k => { const v = M.map(m => m[k]).sort((a, b) => a - b), at = q => v[Math.round(q * (v.length - 1))]; out[k] = [r(k, at(0.15)), r(k, whole[k]), r(k, at(0.85))]; });
    return out;
  }
  // the ground pattern, for a script whose channel hasn't been measured: how spoken explainers run in general, on purpose wide, and
  // with nothing about "I" or "we" (that belongs to a channel's voice)
  const GROUND = {ground: true, mean: [10, 14, 17], spread: [5.5, 8, 10], short: [0.05, 0.15, 0.3], long: [0, 0.08, 0.2], link: [0.1, 0.25, 0.4], contr: [0.01, 0.02, 0.04]};
  const GROUND_SPEECH = {long: GROUND, short: GROUND};
  // a channel's patterns with the ground one where it has none; outside English the measures that count words are left out
  function speechOr(own, eng){
    const out = {...GROUND_SPEECH, ...(own || {})};
    return eng !== false ? out : Object.fromEntries(Object.entries(out).map(([f, p]) => [f, Object.fromEntries(Object.entries(p || {}).filter(([k]) => !WORDY.includes(k)))]));
  }
  const isPattern = p => !!p && typeof p === 'object' && Array.isArray(p.mean) && Array.isArray(p.spread);
  // how far a text is from the pattern: 0 inside every range at its middle; outside a range counts in full, off the middle only a little
  function away(text, p, o = {}){
    const S = sentences(text); if (!isPattern(p) || !S.length) return 0;
    const m = speechOf(S, o.eng), K = Object.keys(p).filter(k => m[k] != null && Array.isArray(p[k])), least = {mean: 3, spread: 2, short: 0.1, long: 0.08, link: 0.1, contr: 0.01, first: 0.02, chat: 0.006};
    return K.reduce((a, k) => { const [lo, mid, hi] = p[k], w = Math.max(hi - lo, least[k] || 0.05), x = m[k]; return a + Math.min(3, Math.max(0, lo - x, x - hi) / w) + 0.15 * Math.min(1, Math.abs(x - mid) / w); }, 0) / (K.length || 1);
  }
  // the pattern as lines for a prompt or the page
  const inN = x => { const n = Math.round(1 / x); return n <= 1 ? 'most sentences' : `about 1 sentence in ${n}`; };
  function describe(p){
    if (!isPattern(p)) return [];
    const L = [`Sentences average about ${Math.round(p.mean[1])} words and vary widely.`];
    if (p.short[1] >= 0.03) L.push(`${cap(inN(p.short[1]))} is under 6 words.`);
    if (p.long[1] >= 0.02) L.push(`${cap(inN(p.long[1]))} runs past ${LONG_WORDS} words, one thought carried on simple links.`);
    if (p.link && p.link[1] >= 0.05) L.push(`${cap(inN(p.link[1]))} opens on a linking word ("and", "but", "so", "because", "now").`);
    if (p.contr && p.contr[1] >= 0.01) L.push('Contractions wherever a person would use them ("it\'s", "don\'t", "they\'re").');
    if (p.first && p.first[1] >= 0.01) L.push(`The presenter is in it: "I" or "we" comes up about ${Math.max(1, Math.round(p.first[1] * 100))} time${Math.round(p.first[1] * 100) > 1 ? 's' : ''} in every 100 words, where they really did or thought something.`);
    if (p.chat && p.chat[1] >= 0.002) L.push(`Small spoken words ("actually", "okay", "you know", "basically", "honestly") come up about once in every ${Math.round(1 / p.chat[1] / 10) * 10} words, where the presenter would really say them. Never two together, never as an opener that delays the point.`);
    return L;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const speechBlock = p => { const L = describe(p); return L.length ? (p.ground ? 'How people talk (a ground rule' : 'How this channel really talks (measured on its own videos') + '; write in this pattern, but never add a word only to reach a count):\n' + L.map(x => '- ' + x).join('\n') : ''; };

  /* ---------- several takes of one draft, the closest to the channel's speech kept ---------- */
  const TAKES = [
    'This take: plain and direct. Say each thing once, blunt where it lands.',
    'This take: loose and spoken, the way the presenter would tell it to one person. Let a thought run on where speech would, then stop it short.',
    'This take: tell it as news you can\'t wait to pass on, about the subject, not about how you found it. Lead each point with the plain fact, then what it means for the viewer. Keep the points in their agreed order.',
  ];
  // the options of a fix: different in shape, not three wordings of one sentence
  const SHAPES = 'Make the options differ in shape: one short and blunt, one loose and spoken, one that puts the ideas in a different order.';
  // lower is better: far from the pattern, rhythm problems, stock wording, or a length off the target
  function takeScore(text, o = {}){
    const S = sentences(text), n = Math.max(1, S.length), A = audit(text, {eng: o.eng, pace: o.pace}), w = words(text);
    return away(text, o.pattern, o) + 2 * (str(text).match(new RegExp(BLANK, 'g')) || []).length / n + 2 * (A.runs + A.long) / n + 0.3 * (A.stock + A.notX) + (o.words ? 2 * Math.max(0, Math.abs(w - o.words) / o.words - 0.1) : 0);
  }
  // write(line, i) gives one take; without a pattern there is nothing to choose by, so one take is written. A failed take is left out.
  async function bestTake(o = {}){
    if (!isPattern(o.pattern)) return {take: await o.write('', 0), of: 1};
    const got = await Promise.all(TAKES.map((line, i) => Promise.resolve().then(() => o.write(line, i)).then(v => ({v}), e => ({e}))));
    const stop = got.find(x => x.e && x.e.code === 'aborted'); if (stop) throw stop.e;
    const good = got.filter(x => !x.e); if (!good.length) throw got[0].e;
    good.forEach(x => { x.s = takeScore(o.textOf(x.v), o); });
    return {take: good.reduce((a, x) => x.s < a.s ? x : a).v, of: good.length};
  }

  /* ---------- the loops the engines run (Claude comes in through the callbacks) ---------- */
  // keeps the options that pass checkFix; if fewer than `want` pass, asks once more with the reasons, then gives up
  // ask(tried:[{now, reason}], count, kept:[{now, how}]) returns [{now, how}]; `first` is an answer already in hand (judge's own `now`)
  async function vet(o = {}){
    const want = Math.max(1, o.want || 1), pass = [], tried = [];
    const take = list => {
      for (const x of Array.isArray(list) ? list : []){
        if (!x || pass.length >= want) continue;
        const now = str(x.now).replace(/\s+/g, ' ').trim(), how = str(x.how).replace(/\s+/g, ' ').trim();
        if (pass.some(p => same(p.now, now)) || tried.some(p => same(p.now, now))) continue;
        const r = checkFix({text: o.text, quote: o.quote, now, add: o.add, need: o.need, substance: o.substance, facts: o.facts, dated: o.dated, pace: o.pace, eng: o.eng});
        if (r.ok) pass.push({now, how}); else tried.push({now, reason: r.reason});
      }
    };
    take(o.first !== undefined ? o.first : await o.ask([], want, []));
    if (pass.length < want){
      try { take(await o.ask(tried.slice(-3), want - pass.length, pass.slice())); }
      catch (e){ if (e && e.code === 'aborted') throw e; }
    }
    return {options: pass, tried};
  }
  // one repair pass on a draft's rhythm: asks for new text for the flagged sentences only, keeps it only if it measures better at about the same length
  // ask({numbered, flags:[{n, why}], words}) returns {n: text}; `editable` limits the change to some paragraphs (indexes)
  async function repair(o = {}){
    const t = str(o.text), R = rhythm(t, o), may = n => !o.editable || o.editable.has(R.sents[n - 1].p);
    const flags = new Map(), add = (n, why) => { if (may(n)) flags.set(n, flags.has(n) ? flags.get(n) + '; ' + why : why); };
    R.runs.forEach(r => { const lens = r.map(n => R.sents[n - 1].w).join(', '); r.forEach(n => add(n, `one of ${r.length} sentences in a row of about the same length (${lens} words)`)); });
    R.long.forEach(n => add(n, R.sents[n - 1].w > MAX_WORDS ? `${R.sents[n - 1].w} words: over ${MAX_WORDS}, too long to say` : `${R.sents[n - 1].w} words, straight after another long sentence`));
    R.blank.forEach(n => add(n, 'it holds a [blank]: it can\'t be said aloud'));
    const none = {text: t, changed: 0, before: R.count, after: R.count, asked: false};
    if (!flags.size) return none;
    let v;
    try { v = await o.ask({numbered: numbered(t), flags: [...flags].map(([n, why]) => ({n, why})), words: words(t)}); }
    catch (e){ if (e && e.code === 'aborted') throw e; return {...none, asked: true}; }
    const r = rebuild(t, v, n => flags.has(n));
    if (!r.changed) return {...none, asked: true};
    const R2 = rhythm(r.text, o), w0 = words(t), w1 = words(r.text);
    if (!lostFacts(t, r.text).length && R2.count < R.count && Math.abs(w1 - w0) <= Math.max(3, Math.round(w0 * (o.keep || (R.blank.length ? 0.2 : 0.1))))) return {text: r.text, paras: r.paras, changed: r.changed, before: R.count, after: R2.count, asked: true};
    return {...none, asked: true};
  }

  window.SpineMeasure = {
    PACE, RUN_LEN, RUN_BAND, RUN_MIN, LONG_WORDS, MAX_WORDS, RHYTHM, FIXING, SHAPES, TAKES,
    sentences, words, head7, runsOf, figurePeak, measureText,
    BY_CLAUDE, byClaude, langName, wording,
    list, numbered, rhythm, flagged, rebuild, around,
    ruleId, needOf, addsSomething, same, audit, checkFix, vet, repair,
    PERSON, FEW, few, GROUND_SPEECH, speechOr, lostFacts, patternOf, isPattern, away, describe, speechBlock, takeScore, bestTake,
  };
})();
