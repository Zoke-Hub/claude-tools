/* Spine: the Shorts writing engine (window.SpineShorts).
   Writes and checks a Short's Script stage: the base script, hook suggestions, a lock-in per hook, on-screen text hooks,
   and the checks on one platform's copy. Talks to Claude only through SpineCore.ask; no DOM, no fetch.
   Every script, lock-in and suggested fix is measured with SpineMeasure (measure.js) before it is returned: a script or lock-in gets one
   rhythm repair pass; a fix that is longer than its words (without an "add" rule) or makes a new measured problem is asked for once more, then dropped.
   Contract: Tools and Setup/script-studio/PHASE3_ENGINE_CONTRACT_2026-12-04.md */
(function(){
  'use strict';

  const PACE = 2.9;                      // spoken words a second (contract)
  const MAX_CHECKS = 6;
  const meas = () => window.SpineMeasure;   // measure.js, loaded before the engines
  const NOFIX = 'No fix found that passes; edit by hand.';
  const core = () => window.SpineCore;   // read at call time, so a test (or a reload of core) can swap it
  const fail = (msg, partial) => { const C = core(); return new C.SpineError('bad_json', msg || 'Claude\'s answer came back in the wrong shape. Try again.', partial || ''); };

  /* ---------- small text helpers ---------- */
  const ENT = {amp:'&', lt:'<', gt:'>', quot:'"', apos:'\'', nbsp:' ', '#39':'\''};
  // tags and entities out, spacing kept (so a found phrase is the app's own text)
  function untag(v){
    if (v == null) return '';
    if (Array.isArray(v)) return v.map(untag).filter(Boolean).join(' ');
    if (typeof v === 'object') v = v.text != null ? v.text : v.t != null ? v.t : v.l != null ? v.l : '';
    return String(v).replace(/<br\s*\/?>/gi, ' ').replace(/<\/p>\s*<p[^>]*>/gi, ' ').replace(/<[^>]*>/g, '')
      .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, e) => ENT[e]).trim();
  }
  const plain = v => untag(v).replace(/\s+/g, ' ');
  // a one-line answer: tags gone, wrapping quotes gone, a stray "Hook:" label gone
  function line(v, max){
    let s = plain(v).replace(/^(hook|text hook|text|lock-?in|line)\s*\d*\s*(?::|[-–](?=\s))\s*/i, '');   // a label, not the start of "Text-heavy apps"
    const m = s.match(/^(["“'‘])([\s\S]*)(["”'’])$/); if (m && !/["“”]/.test(m[2])) s = m[2].trim();
    return max ? s.slice(0, max) : s;
  }
  const norm = s => plain(s).toLowerCase().replace(/[“”]/g, '"').replace(/[‘’]/g, '\'').replace(/[^\p{L}\p{N}₹$%' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const words = s => plain(s).split(/\s+/).filter(Boolean).length;
  const clampInt = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  // learnings, not data: rule text keeps its lesson, never a study statistic
  const scrub = s => plain(s).replace(/\s*\([^()]*(\d\s*%|p\s*[=<]|per 1,?000)[^()]*\)/gi, '')
    .replace(/\b\d+(\.\d+)?\s*%/g, '').replace(/\b\d+ of \d+\b/g, '').replace(/\s+([,.;])/g, '$1').replace(/\s+/g, ' ').trim();

  /* ---------- reading Claude's answer ---------- */
  // textOk: a plain-text answer is itself usable (a lock-in), so it isn't an error when it holds no JSON
  async function askJSON(prompt, tier, o, textOk){
    const C = core();
    const opts = {tier, json: true};
    if (o && o.signal) opts.signal = o.signal;
    if (o && o.onText) opts.onText = o.onText;
    let v = await C.ask(prompt, opts);
    if (typeof v === 'string'){ const p = C.parseJSON(v); if (p === undefined && !textOk) throw fail(null, v); if (p !== undefined) v = p; }
    if (v == null) throw fail();
    return v;
  }
  // the list inside a near-miss: [..], {hooks:[..]}, {result:{items:[..]}}, or one lone item
  function listOf(v, keys){
    if (Array.isArray(v)) return v;
    if (!v || typeof v !== 'object') return null;
    for (const k of keys) if (Array.isArray(v[k])) return v[k];
    const arrays = Object.values(v).filter(Array.isArray);
    if (arrays.length === 1) return arrays[0];
    for (const x of Object.values(v)) if (x && typeof x === 'object' && !Array.isArray(x)){ const r = listOf(x, keys); if (r) return r; }
    return null;
  }
  const pick = (o, names) => { if (!o || typeof o !== 'object') return undefined; for (const n of names) if (o[n] != null && o[n] !== '') return o[n]; return undefined; };

  /* ---------- context blocks ---------- */
  function chan(channel){
    const c = channel || {}, name = plain(c.name) || 'the channel';
    const houseOnly = c.houseOnly === undefined ? !c.name : !!c.houseOnly;
    const voice = (Array.isArray(c.voice) ? c.voice : c.voice ? String(c.voice).split(/\n+/) : []).map(plain).filter(Boolean), learned = !houseOnly && (!!c.learned || voice.length > 0);
    const own = !houseOnly && !learned && window.SpineOwn && window.SpineOwn.name === name ? window.SpineOwn : null;   // the built-in channel
    return {name, houseOnly, own, learned, voice, language: plain(c.language), speech: c.speech && c.speech.short || null};
  }
  function langLine(l){
    const n = plain(l).trim();
    if (!n || /^(english|other)$/i.test(n)) return '';
    if (/^hindi$/i.test(n)) return 'Write in Hindi, in Roman letters (not Devanagari), natural spoken Hindi.';
    if (/^hinglish$/i.test(n)) return 'Write in Hinglish: Hindi and English mixed as people speak, in Roman letters; keep English words in English.';
    return 'Write in ' + n + '.';
  }
  function jobLine(job){
    const j = plain(job).toLowerCase();
    if (/^growth/.test(j)) return 'This Short\'s job is growth: something useful the viewer keeps, judged by subscribers (followers on Instagram). Write it so it is worth saving and following for.';
    if (/^reach/.test(j)) return 'This Short\'s job is reach: a trick, a clash or a curiosity, judged by views. Write it to be watched to the end and shared.';
    return '';
  }
  function voiceBlock(ch){
    const l = langLine(ch.language), s = meas() ? meas().speechBlock(ch.speech) : '';
    return voiceBlock0(ch) + (s ? '\n' + s : '') + (l ? '\n' + l + ' Keep the JSON keys in English.' : '');
  }
  function voiceBlock0(ch){
    if (ch.houseOnly) return 'Channel: a standalone script (ground rules only). Voice: plain and specific, with no channel persona; use "I" only if the brief does.';
    if (ch.learned) return ch.voice.length ? `Channel: writing in the style of ${ch.name}. Voice, as learned from its popular videos:\n` + ch.voice.map(x => '- ' + x).join('\n') : `Channel: writing in the style of ${ch.name}; its voice isn't learned yet. Voice: plain and specific.`;
    if (ch.own) return `Channel: ${ch.name}, ${ch.own.shortsVoice}`;
    return `Channel: ${ch.name}. Voice: the channel's own, as the brief shows it; plain and specific.`;
  }
  function platformBlock(platform){
    if (platform === 'ig') return 'Platform: Instagram reels, judged by reach, follows, saves and shares. Reels are often watched muted at first, so the on-screen text and the first picture must carry the hook on their own. Each ticked hook goes out as its own trial reel, so every hook and its lock-in must stand alone. A rule marked "From Shorts" was learned on YouTube and is not tested here: where it pulls against another rule, the other rule wins.';
    return 'Platform: YouTube Shorts. The viewer decides in the first seconds whether to swipe; holding the middle decides how far the Short travels.';
  }
  const STRING_FIELDS = [['title', 'Title'], ['oneThing', 'The one thing the viewer learns'], ['stake', 'Stake'], ['job', 'Job of this Short'], ['topic', 'Topic'], ['q', 'Angle'], ['qq', 'Question it answers'], ['now', 'Why now']];
  // whole items up to a length: a list is never cut inside an item
  const whole = (L, max) => { let s = ''; for (const x of L){ if (s && s.length + x.length > max) break; s += (s ? '; ' : '') + x; } return s; };
  function briefBlock(brief){
    if (brief == null || brief === '') return 'Brief: (none given)';
    if (typeof brief === 'string') return 'Brief: ' + plain(brief).slice(0, 2400);
    const out = [], seen = new Set(['pasted']), own = plain(brief.pasted);
    const add = (label, v) => { const s = Array.isArray(v) ? whole(v.map(plain).filter(Boolean), 2400) : plain(v).slice(0, 1200); if (s) out.push(`- ${label}: ${s}`); };
    for (const [k, label] of STRING_FIELDS){ if (brief[k] != null){ add(label, brief[k]); seen.add(k); } }
    if (brief.angle && typeof brief.angle === 'object'){ seen.add('angle'); add('Angle', brief.angle.q); add('Question it answers', brief.angle.qq); add('Stake', brief.angle.stake); }
    for (const [k, label] of [['people', 'People in it'], ['facts', 'Checked facts'], ['toResearch', 'Still to research (don\'t state these as settled, except what the writer pasted)'], ['notes', 'Notes']]){ if (brief[k] != null){ add(label, brief[k]); seen.add(k); } }
    for (const [k, v] of Object.entries(brief)) if (!seen.has(k) && (typeof v === 'string' || (Array.isArray(v) && v.every(x => typeof x === 'string')))) add(k, v);
    return 'Brief:\n' + (out.join('\n') || '- (empty)') + (own ? `\n${window.SpineLongBase ? window.SpineLongBase.PASTED : 'What the writer pasted on Start'}:\n${Q3}\n${own.slice(0, 12000)}\n${Q3}` : '');
  }
  // a base script {opening, body, turn, close}, or a platform copy {text, hooks:[{key,l,lock}], body, turn, close}, or plain text
  function scriptBlock(script){
    if (!script) return 'Script: (none yet)';
    if (typeof script === 'string') return 'Script:\n' + plain(script);
    const rows = [];
    if (script.opening) rows.push('Opening: ' + plain(script.opening));
    if (Array.isArray(script.hooks) && script.hooks.length){ const h = script.hooks[0]; rows.push('Hook: ' + plain(h.l), 'Lock-in: ' + plain(h.lock)); }
    for (const k of ['body', 'turn', 'close']) if (script[k]) rows.push(k[0].toUpperCase() + k.slice(1) + ': ' + plain(script[k]));
    return 'Script:\n' + rows.join('\n');
  }
  const hookLine = h => line(typeof h === 'string' ? h : h && (h.l || h.line || h.text || h.hook));

  /* ---------- rules: lessons in, data out ---------- */
  const isNotSupported = r => /^not supported$/i.test(plain(r.label));
  const spotIs = (r, who) => new RegExp('^\\s*' + who, 'i').test(String(r.spot || ''));
  function usable(rules, ch){
    return (Array.isArray(rules) ? rules : []).filter(r => r && typeof r === 'object' && r.title
      && r.form !== 'longform' && (!ch.houseOnly || !r.set || r.set === 'house')
      && !/^\s*(rule for the studio|workflow)/i.test(String(r.spot || '')));   // how the studio works, not a writing lesson
  }
  const lesson = (r, withId) => {
    let s = `- ${withId && r.id ? r.id + ': ' : ''}${scrub(r.title)}.${r.label === 'From Shorts' ? ' (From Shorts.)' : ''}`;
    const why = scrub(r.why), better = scrub(r.better), when = scrub(r.when_needed);
    if (why) s += ` Why: ${why}`;
    if (better) s += ` Better: ${better}`;
    if (when) s += ` Unless: ${when}`;
    return s.replace(/\.\./g, '.');
  };
  function rulesBlock(rules, ch){
    const R = usable(rules, ch), counted = R.filter(r => !isNotSupported(r)), notes = R.filter(isNotSupported);
    let s = counted.length ? 'Rules that apply (lessons; follow them):\n' + counted.map(r => lesson(r)).join('\n') : '';
    if (notes.length) s += (s ? '\n' : '') + 'Craft notes (tested and not borne out; use only where they plainly fit, never as rules):\n' + notes.map(r => '- ' + scrub(r.title) + '.').join('\n');
    return s;
  }

  /* ---------- the shared craft, in the house's own words ---------- */
  const HOUSE_CRAFT = [
    'Shorts craft:',
    '- One promise, told in full, on one thread from the first line to the last. When the writer asks for a list (four websites, five signs), the list is the promise: keep every item, make each a different idea (not one idea four ways), count them aloud, and give each one thing worth remembering.',
    '- Clear on one hearing: within the first 10 seconds the viewer knows what this is about and why they should care, in plain words. No riddles, no line that has to be worked out, no prop or phrase carried through as a running device.',
    '- Never invent a person, and never say you made one up. Where no real one is known, say who it happens to, or put the viewer there ("say you get home at eleven").',
    '- The first line carries the specific thing: an object, a number, a place, a person, or two true facts that clash. Never a topic label, a greeting, a generic call-out ("if you\'re worried about…"), a "you can now [miracle]?" question, or a finding announced as news with nothing to resolve.',
    '- A surprising claim gets its doubt answered in the very next line.',
    '- The lines after the hook pick up its thread at once and pay its promise within seconds.',
    '- People before studies: at most one study or expert in a Short, in one short sentence. Every other example is someone or something the viewer already knows (a colleague, a relative, a public figure everybody follows, their own phone). Never open on a term the viewer hasn\'t heard.',
    '- One clear picture per beat: each beat is about one thing an editor can show (one object, one number, one person, one screen with the point marked). No app walkthroughs, no reading out documents.',
    '- A number is set against something (then and now, this and that) so it can be felt.',
    '- A question only where the next line answers it.',
    '- Link lines by cause or turn ("so", "but", "actually"), not "and then". Short spoken sentences of varied length. No filler, no stock phrases, no "it\'s not X, it\'s Y", no reflex groups of three.',
    '- End on the payoff: the last line is the answer, said plainly, or one real detail that makes it land. At most one ask, one line under about 3 seconds, and usually none.',
    '- Never pad to reach a length. Never put words in quotation marks that weren\'t said. Never state an unsure figure, date or name as settled; write what you\'re confident of plainly (the studio sends every claim to fact-checking).',
  ].join('\n');
  const craft = ch => HOUSE_CRAFT + (meas() ? '\n' + meas().PERSON.map(x => '- ' + x).join('\n') : '') + (ch.own ? '\n' + ch.own.shortsCraft : '');
  const JSON_ONLY = 'Return only the JSON below, no prose and no code fence. Plain text in every field (no HTML, no markdown).';

  /* ---------- script ---------- */
  function scriptPrompt({brief, targetSec, channel, rules, way, pace}){
    const ch = chan(channel), sec = clampInt(targetSec, 15, 180, 75), pc = paceOf({pace}), total = Math.round(sec * pc);
    const w = {opening: Math.min(Math.round(total * 0.18), Math.round(10 * pc)), turn: Math.round(total * 0.15), close: Math.round(total * 0.12)};
    w.body = total - w.opening - w.turn - w.close;
    return [
      `Job: write the base script for a vertical Short of about ${sec} seconds: about ${total} spoken words in all (at ${pc} words a second). The hooks are written later and drawn from this script, so put the most surprising true thing in it where a hook can find it.`,
      'Parts, in order:',
      `- opening (about ${w.opening} words, 0 to about 10 s): a first line with the specific thing, then the lines that lock the viewer in. The hook and its lock-in take its place later, so nothing after it may lean on it: the body says who or what it means the first time it needs them, in a few words, without retelling the opening.`,
      `- body (about ${w.body} words): the beats, one picture each, building one insight.`,
      `- turn (about ${w.turn} words): the "but" or "actually" moment, or the reveal the opening promised.`,
      `- close (about ${w.close} words): the payoff. End on it.`,
      '',
      `Length: ${total} words in all, no more than a tenth over or under. If the insight is told sooner, go deeper into it (its reason, one more picture of it, what the viewer can do with it); never add a second study, case or topic to fill the time.`,
      rhythmBlock(),
      way || '',
      '',
      voiceBlock(ch), briefBlock(brief), jobLine(brief && brief.job), '', craft(ch), '', rulesBlock(rules, ch), '',
      JSON_ONLY,
      '{"opening":"first line, then the lock-in lines","body":"the beats","turn":"the turn","close":"the payoff line(s)"}',
    ].join('\n');
  }
  function shapeScript(v){
    let s = Array.isArray(v) ? (v.length === 4 && v.every(x => typeof x === 'string') ? {opening:v[0], body:v[1], turn:v[2], close:v[3]} : v[0]) : v;
    const inner = pick(s, ['script', 'base', 'result']);
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) s = inner;      // {script:{...}}
    if (!s || typeof s !== 'object') throw fail();
    const out = {
      opening: plain(pick(s, ['opening', 'open', 'hook', 'intro', 'start'])),
      body: plain(pick(s, ['body', 'middle', 'main', 'beats'])),
      turn: plain(pick(s, ['turn', 'twist', 'reveal', 'but'])),
      close: plain(pick(s, ['close', 'ending', 'end', 'payoff', 'outro'])),
    };
    if (!out.body || (!out.opening && !out.close)) throw fail();
    for (const k of Object.keys(out)) out[k] = out[k].slice(0, 3000);
    return out;
  }
  async function script(o = {}){
    const M = meas(), write = async (way, i) => shapeScript(await askJSON(scriptPrompt({...o, way}), 'complex', i ? {...o, onText: undefined} : o));
    if (!M) return settleScript(await write('', 0), o);
    const b = await M.bestTake({pattern: chan(o.channel).speech, write, textOf: s => [s.opening, s.body, s.turn, s.close].join('\n\n'), words: Math.round(clampInt(o.targetSec, 15, 180, 75) * paceOf(o)), eng: engOf(o), pace: paceOf(o)});
    return settleScript(b.take, o);
  }

  /* ---------- hooks ---------- */
  const DEVICES = 'trick (a design or practice steering the viewer), people are doing (a strange real behaviour), question (a why or how that holds a contradiction), clash (two true facts that shouldn\'t both be true), hidden workings, insider, flip (a belief turned over by one checkable fact), price and object, guess, twist, journey, task (growth only), tool (growth only)';
  function hooksPrompt({brief, script: s, platform, count, avoid, channel, rules, pace}){
    const ch = chan(channel), n = clampInt(count, 1, 8, 3), pc = paceOf({pace});
    const av = (Array.isArray(avoid) ? avoid : []).map(hookLine).filter(Boolean);
    return [
      `Job: suggest ${n} spoken first lines (hooks) for this Short, each drawn from the script below. A hook is what is said first, in about 3 to 6 seconds: one sentence, or two short ones, about ${Math.round(3 * pc)} to ${Math.round(6 * pc)} words, with the specific thing in its first few words. Use a different device for each hook, and say in "why" what it does and what it needs from the lines after it (for example "needs a quick reveal").`,
      `Devices to choose from (put the one you used in "tag"): ${DEVICES}.`,
      'Every hook must be true to the script: it may only promise what the script pays. Where the brief gives the Short\'s job (reach or growth), choose devices that suit it.',
      av.length ? 'Already shown (write new ones that differ in device or angle, not rewordings):\n' + av.map(x => '- ' + x).join('\n') : '',
      '',
      platformBlock(platform), voiceBlock(ch), briefBlock(brief), jobLine(brief && brief.job), scriptBlock(s), '', craft(ch), '', rulesBlock(rules, ch), '',
      JSON_ONLY,
      '{"hooks":[{"l":"the spoken first line","why":"what it does and what it needs, under 15 words","tag":"clash"}]}',
    ].join('\n').replace(/\n{3,}/g, '\n\n');
  }
  function shapeHooks(v, count, avoid){
    const list = listOf(v, ['hooks', 'items', 'options', 'suggestions', 'results']) || (v && typeof v === 'object' && (v.l || v.line) ? [v] : null);
    if (!list) throw fail();
    const seen = new Set((Array.isArray(avoid) ? avoid : []).map(x => norm(hookLine(x))).filter(Boolean)), out = [];
    for (const x of list){
      const h = typeof x === 'string' ? {l: line(x)} : x && typeof x === 'object' ? {l: line(pick(x, ['l', 'line', 'hook', 'text', 'spoken']), 400), why: line(pick(x, ['why', 'reason', 'note']), 300), tag: plain(pick(x, ['tag', 'device', 'type', 'mechanism'])).toLowerCase().slice(0, 30)} : null;
      if (!h || !h.l) continue;
      const k = norm(h.l); if (seen.has(k)) continue; seen.add(k);
      out.push({l: h.l, why: h.why || '', tag: h.tag || ''});
      if (out.length >= count) break;
    }
    if (!out.length) throw fail();
    return out;
  }
  async function hooks(o = {}){ const n = clampInt(o.count, 1, 8, 3); return shapeHooks(await askJSON(hooksPrompt(o), 'default', o), n, o.avoid); }

  /* ---------- lock-in ---------- */
  function lockInPrompt({script: s, hook, platform, channel, rules, job, pace, brief}){
    const ch = chan(channel), h = hookLine(hook), pc = paceOf({pace}), lo = Math.round(4 * pc), hi = Math.round(10 * pc);
    return [
      'Job: write the lock-in for this hook: the lines said straight after it, from about 3 to 10 seconds. Rewrite only these lines; the body, turn and close stay exactly as they are.',
      `- About ${lo} to ${hi} words.`,
      '- Pick up the hook\'s thread in the first words and start paying its promise (a price gap: ask where the difference goes; a teaser: name the secret).',
      '- Don\'t repeat the hook\'s words. Don\'t say what the body says next; hand over so the body\'s first line follows naturally.',
      '- If the hook is a surprising claim, answer the doubt here. What only someone claims stays their claim ("they say"), as in the body.',
      '- The old opening goes when this hook is used. If the body leans on something only the opening said (who, where, what it is), say it here.',
      rhythmBlock('With the hook before it and the body after it:'),
      '',
      'Chosen hook: ' + (h || '(none)'),
      typeof hook === 'object' && hook && hook.tag ? 'Its device: ' + plain(hook.tag) : '',
      '',
      platformBlock(platform), voiceBlock(ch), brief ? briefBlock(brief) : '', jobLine(job), scriptBlock(s), '', craft(ch), '', rulesBlock(rules, ch), '',
      JSON_ONLY,
      '{"text":"the lock-in lines"}',
    ].join('\n').replace(/\n{3,}/g, '\n\n');
  }
  function shapeLockIn(v, hook){
    let t = typeof v === 'string' ? v : Array.isArray(v) ? (typeof v[0] === 'string' ? v.join(' ') : pick(v[0], ['text', 'lock', 'lockIn', 'lock_in', 'lockin'])) : pick(v, ['text', 'lock', 'lockIn', 'lock_in', 'lockin', 'lines']);
    if (t && typeof t === 'object') t = pick(t, ['text', 'lock']) || t;
    t = line(t, 1200);
    const h = hookLine(hook);
    if (h && t.startsWith(h)) t = t.slice(h.length).trim();          // the hook said again in front of its own lock-in
    if (!t) throw fail();
    return {text: t};
  }
  async function lockIn(o = {}){ return settleLockIn(shapeLockIn(await askJSON(lockInPrompt(o), 'default', o, true), o.hook), o); }

  /* ---------- measuring what Claude wrote ---------- */
  const engOf = o => /^(english)?$/i.test(plain((o && o.language) || (o && o.channel && o.channel.language)));   // "Other" isn't English, as on the page
  const paceOf = o => Number(o && o.pace) > 0 ? Number(o.pace) : PACE;
  function rhythmBlock(lead){
    const M = meas(); if (!M) return '';
    return 'Rhythm (the studio measures it' + (lead ? '; ' + lead[0].toLowerCase() + lead.slice(1, -1) : '') + '):\n' + M.RHYTHM.map(x => '- ' + x).join('\n');
  }
  function repairPrompt(info, o){
    const ch = chan(o.channel);
    return [
      'Job: fix the flagged sentences of a Short. Rewrite only the numbered sentences flagged below; every other sentence stays exactly as it is.',
      'How:', ...meas().RHYTHM.map(x => '- ' + x),
      '- Keep the meaning, the facts, the voice and the length: the new sentences together use about as many words as the flagged ones. Split, join or reshape; never add a point.',
      '- A sentence with a [blank] is rewritten so it can be said without what is missing: never guess it, never leave the bracket.',
      '- Read each new sentence with the sentence before and after it: no four in a row may run at about the same length.',
      '',
      voiceBlock(ch), '',
      'The Short, sentence by sentence (numbered, with word counts; a blank line between parts):', info.numbered, '',
      'Flagged sentences:', ...info.flags.map(f => `[${f.n}] ${f.why}`), '',
      JSON_ONLY,
      'The new text for each flagged sentence, by its number. One value may hold two sentences (a split); "" drops a sentence whose words went into its neighbour.',
      '{"4":"…","5":"…"}',
    ].join('\n');
  }
  const askRepair = (info, o) => askJSON(repairPrompt(info, o), 'default', {signal: o.signal});
  // the base script: one repair pass over all four parts, kept only if it measures better at the same length
  async function settleScript(s, o){
    const M = meas(), keys = ['opening', 'body', 'turn', 'close']; if (!M) return s;
    const r = await M.repair({text: keys.map(k => s[k]).join('\n\n'), eng: engOf(o), ask: info => askRepair(info, o)});
    if (!r.changed) return s;
    const out = {...s}; keys.forEach((k, i) => { if (r.paras[i]) out[k] = r.paras[i]; });
    return out;
  }
  // a lock-in is measured between its hook and the body; only the lock-in may change
  async function settleLockIn(li, o){
    const M = meas(); if (!M) return li;
    const body = M.sentences(o.script && o.script.body).slice(0, 2).join(' ');
    const r = await M.repair({text: [hookLine(o.hook), li.text, body].join('\n\n'), editable: new Set([1]), eng: engOf(o), ask: info => askRepair(info, o)});
    return r.changed && r.paras[1] ? {text: r.paras[1]} : li;
  }

  /* ---------- text hooks ---------- */
  function textHooksPrompt({script: s, hook, platform, count, rules, channel}){
    const n = clampInt(count, 1, 8, 3), h = hookLine(hook), ch = chan(channel);
    const rb = rules ? rulesBlock(rules, ch) : '';
    return [
      `Job: suggest ${n} on-screen text hooks: the words shown on screen at the start, beside the spoken hook. Each is read at a glance, in under a second: about 6 words at most.`,
      '- Add what the spoken line doesn\'t say: the number, the gap, or the question the Short answers. Don\'t say the spoken line again; the subject\'s own name may come back.',
      '- A number version only when the script has a number that surprises on its own; a question version only when the Short answers it. Each must make sense to someone who hasn\'t heard a word yet.',
      '- No hashtags, no emoji, no "watch till the end", no shouting in capitals.',
      platform === 'ig' ? '- Reels are often watched muted at first: the text must make sense without the voice.' : '',
      '',
      'Spoken hook: ' + (h || '(none)'),
      '',
      platformBlock(platform), scriptBlock(s), rb ? '\n' + rb : '', '',
      JSON_ONLY,
      '{"texts":[{"t":"the on-screen words","why":"what it adds to the spoken hook, under 12 words"}]}',
    ].join('\n').replace(/\n{3,}/g, '\n\n');
  }
  function shapeTexts(v, count, hook){
    const list = listOf(v, ['texts', 'textHooks', 'text_hooks', 'options', 'items', 'hooks']) || (v && typeof v === 'object' && (v.t || v.text) ? [v] : null);
    if (!list) throw fail();
    const spoken = norm(hookLine(hook)), seen = new Set(), out = [];
    for (const x of list){
      const t = line(typeof x === 'string' ? x : pick(x, ['t', 'text', 'line', 'hook']), 120);
      if (!t) continue;
      const k = norm(t); if (seen.has(k) || (spoken && k === spoken)) continue; seen.add(k);
      out.push({t, why: typeof x === 'object' && x ? line(pick(x, ['why', 'reason', 'note']), 200) : ''});
      if (out.length >= count) break;
    }
    if (!out.length) throw fail();
    return out;
  }
  async function textHooks(o = {}){ const n = clampInt(o.count, 1, 8, 3); return shapeTexts(await askJSON(textHooksPrompt(o), 'quick', o), n, o.hook); }

  /* ---------- judge ---------- */
  // the parts of one platform's copy, keyed as the app keys them
  function partsOf(s){
    const P = [];
    if (!s || typeof s !== 'object') return P;
    if (s.text != null) P.push({key: 'text', label: 'Text hook (on screen)', text: untag(s.text)});
    const H = Array.isArray(s.hooks) ? s.hooks : [], many = H.length > 1;
    H.forEach((h, i) => {
      const k = h && h.key != null ? String(h.key) : String(i), reel = many ? ` (trial reel ${i + 1})` : '';
      P.push({key: 'h' + k, label: `Hook${reel}, spoken, 0–3 s`, text: untag(h && h.l)});
      P.push({key: 'l' + k, label: `Lock-in${reel}, 3–10 s, written for that hook`, text: untag(h && h.lock)});
    });
    if (s.opening != null && !(Array.isArray(s.hooks) && s.hooks.length)) P.push({key: 'opening', label: 'Opening', text: untag(s.opening)});
    for (const [k, l] of [['body', 'Body'], ['turn', 'Turn'], ['close', 'Close (the end)']]) if (s[k] != null) P.push({key: k, label: l, text: untag(s[k])});
    return P.filter(p => p.text);
  }
  const many = s => !!(s && Array.isArray(s.hooks) && s.hooks.length > 1);
  // Claude judges a rule whose spot says so, and every rule whose old measure was an English word list (measure.js BY_CLAUDE)
  const wordRule = r => !!(meas() && meas().byClaude(r));
  const judgeable = (rules, ch) => usable(rules, ch).filter(r => !isNotSupported(r) && (spotIs(r, 'Claude') || wordRule(r)));
  const chanOf = o => chan(o.language ? {...(o.channel || {}), language: o.language} : o.channel);
  const ruleId = v => { const m = String(v || '').toUpperCase().match(/[A-Z]+(?:-[A-Z]+)*-\d+/); return m ? m[0] : ''; };
  function focusOf(o){
    const f = o.focus, M = meas(); if (!f || !M) return null;
    const p = partsOf(o.script).find(x => x.key === String(f.part)); if (!p) return null;
    const ar = M.around(p.text, locate(f.words, p.text) || plain(f.words)), area = [ar.before, ar.within, ar.after].filter(Boolean).join(' ');
    return area ? {part: p.key, area} : null;
  }
  function judgePrompt({platform, script: s, rules, channel, language, area}){
    const ch = chanOf({channel, language}), R = judgeable(rules, ch), parts = partsOf(s);
    const measured = usable(rules, ch).filter(r => !isNotSupported(r) && spotIs(r, 'Deterministic') && !wordRule(r)).map(r => scrub(r.title));
    return [
      area ? `Check only this passage of part [${area.part}], a change just made with the sentence either side; the rest of the Short is context. Raise nothing outside it:\n${Q3}\n${area.area}\n${Q3}` : '',
      `Job: check this Short against the rules below and raise only what clearly breaks one of them, at most ${MAX_CHECKS}, most important first. Fewer is better than forced: if nothing breaks a rule, return an empty list.`,
      meas() ? meas().FEW : '',
      'For each check:',
      '- "rule": the id of the rule it breaks. Only the rules listed here.',
      '- "part": the key of the part it is in, exactly as given in [brackets].',
      '- "find": the exact words, copied character for character from that part, short (a phrase or one sentence; the whole part only for a hook or text hook that fails as a whole). Never paraphrase: a find that isn\'t in the part is thrown away.',
      '- "find" may run to three sentences in a row when the problem lies between them (a question and the line after it, a second idea). Copy the words, never the sentence numbers.',
      '- "t": a short title, under 8 words. "why": one plain sentence on why it matters to the viewer, from the rule\'s lesson.',
      // only once a hook is chosen: the draft opening goes when a hook replaces it, so the body has to keep what it says
      parts.some(p => /^h/.test(p.key)) ? '- The same fact told twice (in the hook, then again in the body) is a second telling to cut: raise it on the later one, under the rule about telling one insight in full.' : parts.some(p => p.key === 'opening') ? '- The opening is a draft that the hook will replace: never cut a line of the body because the opening says it too.' : '',
      '- Leave sources alone: the studio lists every figure, name, quote and claim for fact-checking itself, so never raise one here as unsourced or unchecked, under any rule.',
      '- "kind": "wording" for line polish; otherwise "substance".',
      '- "now": the replacement for "find", ready to drop in its place, judged in place between the sentence before and the sentence after.',
      '- "how": one plain line on how "now" answers the check.',
      meas() ? 'Rules for every replacement (the studio measures each one in place and turns down any that breaks them):\n' + meas().FIXING.map(x => '- ' + x).join('\n') : '',
      measured.length ? 'The studio measures these itself, so don\'t raise them under any rule (but every replacement must still keep them): ' + measured.join('; ') + '.' : '',
      '',
      platformBlock(platform), voiceBlock(ch), '',
      many(s) ? 'The Short, part by part, sentence by sentence (numbered, with word counts). Each hook goes out as its own trial reel with its own lock-in, then the shared body, turn and close:' : 'The Short, part by part, sentence by sentence (numbered, with word counts):',
      numberedParts(parts) || '(empty)',
      '',
      'Rules to judge (lessons):', R.map(r => lesson(r, true) + (wordRule(r) ? ' Look for: ' + meas().BY_CLAUDE[ruleId(r.id)] : '')).join('\n'),
      meas() ? meas().wording(R.filter(wordRule).map(r => ruleId(r.id)), ch.language) : '', '',
      JSON_ONLY,
      '{"checks":[{"rule":"H-SH-03","part":"h0","find":"exact words from that part","t":"short title","why":"why it matters","kind":"substance","now":"the replacement words","how":"how it answers the check"}]}',
    ].join('\n').replace(/\n{3,}/g, '\n\n');
  }
  // each part under its [key], its sentences numbered on from the part before
  function numberedParts(parts){
    const M = meas(); let k = 0;
    return parts.map(p => `[${p.key}] ${p.label}:\n` + (M ? M.list(p.text).map(x => `  ${++k}) (${x.w} words) ${x.s}`).join('\n') : '  ' + plain(p.text))).join('\n');
  }
  // find the quoted words in the part's real text and return them as written there;
  // spacing (collapsed), quote marks and dashes may differ, the words may not
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function locate(find, text){
    const f = plain(find); if (!f || !text) return '';
    if (text.includes(f)) return f;
    const src = f.split(/\s+/).map(w => esc(w).replace(/["“”]/g, '["“”]').replace(/['‘’]/g, '[\'‘’]').replace(/[-–—]/g, '[-–—]')).join('\\s+');
    const m = text.match(new RegExp(src));
    return m ? m[0] : '';
  }
  function shapeChecks(v, s, rules, ch){
    const list = listOf(v, ['checks', 'items', 'flags', 'issues', 'results']) || (v && typeof v === 'object' && (v.find || v.part) ? [v] : null);
    if (!list) throw fail();
    const parts = partsOf(s), byKey = new Map(parts.map(p => [p.key, p]));
    const allowed = new Set(judgeable(rules, ch).map(r => ruleId(r.id)).filter(Boolean));
    const out = [], seen = new Set();
    for (const x of list){
      if (!x || typeof x !== 'object') continue;
      const id = ruleId(pick(x, ['rule', 'id', 'ruleId', 'rule_id']));
      if (allowed.size && !allowed.has(id)) continue;            // only Claude-judged, counted rules
      let key = plain(pick(x, ['part', 'key', 'where'])).toLowerCase().replace(/\s+/g, '').replace(/^hook/, 'h').replace(/^lock-?in/, 'l');
      let p = byKey.get(key), find = pick(x, ['find', 'quote', 'text', 'words']);
      let hit = p ? locate(find, p.text) : '';
      if (!hit && p && !plain(find) && (key === 'text' || /^[hl]/.test(key))) hit = p.text;   // a whole hook or text hook
      if (!hit) for (const q of parts){ const h = locate(find, q.text); if (h){ p = q; key = q.key; hit = h; break; } }   // right words, wrong part named
      if (!hit) continue;
      const said = plain(pick(x, ['kind', 'type'])).toLowerCase(); if (said === 'fact') continue;   // sources are the Facts list's
      const dk = key + '|' + hit; if (seen.has(dk)) continue; seen.add(dk);
      const kind = said === 'wording' ? said : 'substance';
      out.push({part: key, find: hit, t: line(pick(x, ['t', 'title', 'name']), 80) || 'Check this line', why: line(pick(x, ['why', 'reason']), 300), now: line(pick(x, ['now', 'fix', 'replacement', 'better', 'suggestion']), 600), how: line(pick(x, ['how']), 300), kind, rule: id, note: ''});
      if (out.length >= MAX_CHECKS) break;
    }
    return out;
  }
  const Q3 = '"'.repeat(3);
  async function judge(o = {}){
    const ch = chanOf(o);
    if (!judgeable(o.rules, ch).length || !partsOf(o.script).length) return [];
    // focus {part, words}: only the changed words in that part and the sentence either side are judged
    const F = focusOf(o);
    if (o.focus && !F) return [];
    let out = shapeChecks(await askJSON(judgePrompt({...o, area: F}), 'default', o), o.script, o.rules, ch);
    if (F) out = out.filter(x => x.part === F.part && locate(x.find, F.area));
    // every fix measured in place, in the copy the viewer hears: a failing one is asked for once more, alone, with the reason; then dropped (the check stays)
    const M = meas(); if (!M) return out;
    const byId = new Map(usable(o.rules, ch).map(r => [ruleId(r.id), r]));
    out.forEach(x => { if ((byId.get(x.rule) || {}).kind === 'wording') x.kind = 'wording'; });
    out = M.few(out);
    await Promise.all(out.map(async x => {
      const rule = byId.get(x.rule), text = heard(o.script, x.part);
      const v = await M.vet({text, quote: x.find, add: M.addsSomething(rule), need: M.needOf(rule), substance: x.kind === 'substance' && (!rule || rule.kind !== 'wording'), pace: paceOf(o), eng: engOf(o), want: 1, first: [{now: x.now, how: x.how}],
        ask: (tried, count, kept) => askFix({text, quote: x.find, rule, why: x.why, tried, count, kept, platform: o.platform, channel: o.language ? {...(o.channel || {}), language: o.language} : o.channel, signal: o.signal})});
      if (v.options.length){ x.now = v.options[0].now; x.how = v.options[0].how; }
      else { x.now = ''; x.how = ''; x.note = NOFIX; }
    }));
    return out;
  }
  // the copy a viewer hears with this part in it: that reel's hook and lock-in (or the opening), then body, turn and close; the text hook alone
  function heard(s, key){
    const P = partsOf(s), get = k => plain((P.find(p => p.key === k) || {}).text);   // single spaces, as the fixes are measured
    if (key === 'text') return get('text');
    const hk = /^[hl]/.test(key) ? key.slice(1) : (P.find(p => /^h/.test(p.key)) || {key: ''}).key.slice(1);
    const lead = P.some(p => p.key === 'h' + hk) ? [get('h' + hk), get('l' + hk)] : [get('opening')];
    return lead.concat(['body', 'turn', 'close'].map(get)).filter(Boolean).join('\n\n');
  }

  /* ---------- a fix for one check, or a rewrite with a note ---------- */
  function fixPrompt(a){
    const M = meas(), ch = chan(a.channel), n = a.count || 1, R = a.rule, need = R && M ? M.needOf(R) : '';
    const ar = M ? M.around(a.text, a.quote) : {before: '', after: ''};
    const take = a.note && /^another take\.?$/i.test(a.note);
    return [
      `Job: ${n === 1 ? 'write one replacement' : `write ${n} different replacements`} for the quoted words below, each ready to drop in their place${R ? ' and each answering the check' : ''}.`,
      R ? 'The check:\n' + lesson(R, true) + (plain(a.why) ? '\nWhat the editor saw here: ' + plain(a.why) : '') : '',
      need === 'runs' ? 'This check is measured: the quoted sentences run at about the same length. Reshape them so that, with the sentence before and after, no four in a row sit within about 4 words of each other: make one short (under 8 words), or join two.' : '',
      need === 'long' ? `This check is measured: the quoted sentence is ${words(a.quote)} words. Split or shorten it so no sentence is over ${M.MAX_WORDS} words and no two over ${M.LONG_WORDS} run in a row, in about the same words.` : '',
      need === 'figs' ? 'This check is measured: too many figures sit close together. Drop the figures the point doesn\'t need, or set one against another in words.' : '',
      take ? 'The writer asks for another take: a different way to say the same thing, no longer than the words it replaces.' : a.note ? 'The writer\'s note (follow it): ' + plain(a.note) : '',
      'Rules for every replacement:', ...(M ? M.FIXING : []).map(x => '- ' + x),
      '',
      n > 1 && M ? M.SHAPES : '',
      platformBlock(a.platform), voiceBlock(ch),
      a.ctx && typeof a.ctx === 'object' && a.ctx.brief ? briefBlock(a.ctx.brief) : typeof a.ctx === 'string' ? 'Context: ' + plain(a.ctx) : '',
      '',
      'The Short as the viewer hears it, sentence by sentence (numbered, with word counts):', M ? M.numbered(a.text) : plain(a.text), '',
      `The words to replace (${words(a.quote)} words): ${a.quote}`,
      ar.before || ar.after ? 'Read it in place. ' + (ar.before ? 'Sentence before: ' + ar.before : 'It opens the Short.') + ' ' + (ar.after ? 'Sentence after: ' + ar.after : 'It ends the Short.') : '',
      a.tried && a.tried.length ? 'Tried already and turned down by the studio\'s measure (don\'t repeat these mistakes):\n' + a.tried.map(t => `- "${t.now}": ${t.reason}.`).join('\n') : '',
      a.kept && a.kept.length ? 'Already kept (write a different one):\n' + a.kept.map(k => '- ' + k.now).join('\n') : '',
      '',
      JSON_ONLY,
      `${n} option${n === 1 ? '' : 's'}, in this shape:`,
      '{"options":[{"now":"the replacement words","how":"one line on how it answers the check"}]}',
    ].filter(x => x !== null).join('\n').replace(/\n{3,}/g, '\n\n');
  }
  async function askFix(a){
    const v = await askJSON(fixPrompt(a), 'default', a);
    const list = listOf(v, ['options', 'fixes', 'items', 'results']) || (v && typeof v === 'object' && v.now ? [v] : null);
    if (!list) throw fail();
    return list.filter(x => x && typeof x === 'object').map(x => ({now: line(pick(x, ['now', 'fix', 'text', 'replacement']), 600), how: line(pick(x, ['how', 'why']), 300)})).filter(x => x.now);
  }
  // up to three options for one check (a measured one passes the flagged sentences as quote), or for Rewrite with a note.
  // text is the copy the viewer hears (parts joined by blank lines) or one part; quote defaults to all of it
  async function fix(o = {}){
    const M = meas(), text = untag(o.text).replace(/\r/g, '');
    if (!plain(text)) return {options: [], note: NOFIX};
    const quote = plain(o.quote) ? locate(o.quote, plain(text)) : plain(text);
    if (!quote) return {options: [], note: 'Those words are no longer in the text.'};
    const ch0 = o.language ? {...(o.channel || {}), language: o.language} : o.channel;
    const L = Array.isArray(o.rules) ? o.rules : [], id = ruleId(o.rule && typeof o.rule === 'object' ? o.rule.id : o.rule);
    const rule = (id && L.find(r => r && ruleId(r.id) === id)) || (o.rule && typeof o.rule === 'object' && o.rule.title ? o.rule : null);
    const note0 = plain(o.note), note = note0 || (rule ? '' : 'another take');
    const a = {text, quote, rule, why: o.why, note, ctx: o.context, platform: o.platform, channel: ch0, signal: o.signal, onText: o.onText};
    const ask = (tried, count, kept) => askFix({...a, tried, count, kept});
    if (!M) return {options: (await ask([], 3, [])).slice(0, 3), note: ''};
    const v = await M.vet({text: plain(text), quote, dated: !!o.dated, add: !!o.add || M.addsSomething(rule, note0), need: M.needOf(rule), substance: !!rule && rule.kind === 'substance', pace: paceOf(o), eng: engOf(o), facts: ['runs', 'long'].includes(M.needOf(rule)) || (!rule && /^another take\.?$/i.test(note)), want: 3, ask});
    return {options: v.options, note: v.options.length ? '' : NOFIX};
  }

  window.SpineShorts = {
    script, hooks, lockIn, textHooks, judge, fix,
    // for tests and the prompt review; the app doesn't need these
    _prompts: {script: scriptPrompt, hooks: hooksPrompt, lockIn: lockInPrompt, textHooks: textHooksPrompt, judge: judgePrompt, fix: fixPrompt, repair: repairPrompt},
    _shape: {script: shapeScript, hooks: shapeHooks, lockIn: shapeLockIn, textHooks: shapeTexts, checks: shapeChecks, locate},
    PACE,
  };
})();
