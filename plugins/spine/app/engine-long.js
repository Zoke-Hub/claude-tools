/* Spine: the long-form writing engine (window.SpineLong).
   Start and Brief for both forms; Structure, Outline and Write for long-form; the judgement checks and the facts list.
   Talks to Claude only through SpineCore.ask and returns plain objects; no DOM, no fetch.
   Every draft and every suggested fix is measured with SpineMeasure (measure.js) before it is returned: a draft gets one rhythm repair pass,
   a fix that is longer than its quote (without an "add" rule) or makes a new measured problem is asked for once more, then dropped.
   Contract: Tools and Setup/script-studio/PHASE3_ENGINE_CONTRACT_2026-12-04.md */
(function(){
  'use strict';

  const {fail, CAP, meas, NOFIX, str, plain, plainLines, words, textOf, flatOf, htmlOf, tail, head, clip, locate, askJSON, raw, isObj, listOf, objOf,
    pick, strList, num, flag, chName, who, withLang, speech, voice, craft, FACTS, lesson, wordRule, usable, ruleLine, rulesForWriting,
    rulesForJudging, briefText, pastedText, angleText, role, partsText, outlineFor, block, join} = window.SpineLongBase;

  /* ---------- Start: angles ---------- */
  const KIND = {
    topic: 'a topic. Find three different ways into it.',
    brief: 'a brief. Keep the writer\'s intent; the three angles sharpen it in different directions, and anything the brief is missing (a question, a stake, a person) shows up in them.',
    draft: 'a full draft. Name the angles the draft already argues, the strongest first; don\'t invent a different story.',
    title: 'a title. The title is fixed: find three angles that deliver exactly what it promises. Each angle\'s first title option is the writer\'s title, unchanged.',
  };
  function normAngle(a){
    if (!isObj(a)) return null;
    let t = a.t ?? a.titles ?? a.title_options ?? a.titleOptions ?? a.title;
    t = strList(Array.isArray(t) ? t : t ? [t] : [], CAP.titles);
    const out = {q: plain(pick(a, 'q', 'angle', 'name')), qq: plain(pick(a, 'qq', 'question')), stake: plain(pick(a, 'stake')), now: plain(pick(a, 'now', 'whyNow', 'why_now')), t};
    return out.q || out.qq ? out : null;
  }
  async function angles(o = {}){
    const {input, kind = 'topic', form = 'long', channel, rules, avoid} = o;
    const k = KIND[kind] ? kind : 'topic';
    const seen = (Array.isArray(avoid) ? avoid : []).map(a => isObj(a) ? [plain(a.q), plain(a.qq)].filter(Boolean).join(': ') : plain(a)).filter(Boolean);
    const prompt = join(
      who(channel, form),
      `Job: find three angles for a ${form === 'short' ? 'Short' : 'long-form video'} from what the writer pasted below. It is ${KIND[k]}`,
      'An angle is a question someone wants answered, a stake (why the viewer cares: what happens to them, or to a person they can picture) and a reason it matters now. The three angles differ in the question they answer, not only in wording. Each is specific enough to fit only this video.',
      'If the writer asks for a list ("four websites", "signs that…", "behaviours"), the first angle keeps it as a list, with what ties the items together; the others may narrow it to one item.',
      'Why now: a season, a change people are living through, a decision coming up. Don\'t invent news: if it rests on a recent event you can\'t be sure of, write it with "if" or name what to check.',
      'Titles: three options per angle, under about 70 characters, each plain and definite about the subject, never promising more than the angle delivers.',
      craft(false), voice(channel, form),
      rulesForWriting(rules, channel, form),
      seen.length ? 'Already shown (don\'t repeat these or close variants):\n' + seen.map(s => '- ' + s).join('\n') : '',
      block(`The writer's ${k}`, clip(textOf(str(input)) || plain(input), 40000)),
      'Return only JSON: an array of exactly three objects, in this shape:\n[{"q":"the angle in 3 to 6 words","qq":"the one question the video answers","stake":"why the viewer cares, one sentence","now":"why now, one sentence","t":["title option","title option","title option"]}]'
    );
    const v = await askJSON(prompt, 'complex', o);
    const list = listOf(v, ['angles', 'items', 'results'], 'q');
    if (!list) throw fail(null, raw(v));
    const out = list.map(normAngle).filter(Boolean).slice(0, CAP.angles);
    if (!out.length) throw fail(null, raw(v));
    if (k === 'title'){ const fixed = plain(input); if (fixed) out.forEach(a => { a.t = [fixed, ...a.t.filter(x => x.toLowerCase() !== fixed.toLowerCase())].slice(0, CAP.titles); }); }
    return out;
  }

  /* ---------- Start: discuss an angle ---------- */
  async function discussAngle(o = {}){
    const {angle, thread, message, form = 'long', channel} = o;
    const talk = (Array.isArray(thread) ? thread : []).map(m => `${m && m.who === 'claude' ? 'You' : 'Writer'}: ${plainLines(m && (m.text ?? m.t))}`).filter(s => !/:\s*$/.test(s));
    const prompt = join(
      who(channel, form),
      'Job: talk one angle through with the writer and answer their newest message, like a sharp colleague: plain words, two to five sentences, one concrete suggestion where it helps (a real person, place or case the angle could follow). Ask at most one question. No flattery.',
      'Change the angle only when the writer asks for a change or agrees to one you suggested; then give the whole updated angle and say in the reply, in one line, what changed. Otherwise "angle" is null.',
      craft(false), voice(channel, form), FACTS,
      block('The angle now', angleText(angle)),
      talk.length ? block('The conversation so far', talk.join('\n')) : '',
      block('The writer\'s new message', plainLines(message)),
      'Return only JSON, in this shape:\n{"reply":"your answer to the writer","angle":null}\nor, when the angle changes:\n{"reply":"…","angle":{"q":"…","qq":"…","stake":"…","now":"…","t":["…","…","…"]}}'
    );
    const v = await askJSON(prompt, 'default', o);
    const r = typeof v === 'string' ? {reply: v} : objOf(v, ['reply', 'angle', 'answer', 'message']);
    if (!r) throw fail(null, raw(v));
    const reply = plainLines(pick(r, 'reply', 'answer', 'message', 'text'));
    let upd = r.angle != null && isObj(r.angle) ? normAngle({...(isObj(angle) ? angle : {}), ...r.angle}) : null;
    if (upd && isObj(angle)){
      if (!upd.t.length) upd.t = strList(angle.t, CAP.titles);
      const same = ['q', 'qq', 'stake', 'now'].every(k => upd[k] === plain(angle[k])) && upd.t.join('|') === strList(angle.t, CAP.titles).join('|');
      if (same) upd = null;
    }
    if (!reply && !upd) throw fail(null, raw(v));
    return {reply, angle: upd};
  }

  /* ---------- Brief ---------- */
  async function brief(o = {}){
    const {angle, title, input, form = 'long', channel, rules, job} = o;
    const L = form !== 'short';
    const prompt = join(
      who(channel, form),
      `Job: write the brief for this ${L ? 'long-form video' : 'Short'} from the chosen angle. Every later step writes from it.${!L && /^(growth|reach)$/.test(str(job)) ? ` The writer has chosen this Short's job: ${job}. Fit everything to it.` : ''}`,
      'Fill:\n' + [
        'title: the chosen title, unchanged. If it promises more than the angle can deliver, keep it and say so in notes.',
        `oneThing: the one thing the viewer learns${L ? ', the answer to the video\'s question,' : ''} in one plain sentence. If the answer depends on research, say what it turns on.`,
        'stake: the viewer\'s stake in one sentence: what happens to them, or to a person, never to a system.',
        `people: up to ${L ? 4 : 2} people the story can follow, one line each: who they are and what they carry in the story. Name a real person only when you are sure they exist and of their role; otherwise say who it happens to ("second-year arts students"), never a made-up character.`,
        `toResearch: what the script needs that nobody knows yet, at most ${CAP.research} items, the ones it leans on most first: a figure, a date, a person, a quote, a place. Each item checkable and specific ("How many lakes the city had in 1970", not "research lakes"). Anything you would otherwise have to guess goes here.`,
        'notes: up to 4 short notes for the writer: what the brief still lacks, or what to decide.',
        ...(L ? [] : [`job: "growth" or "reach", ${/^(growth|reach)$/.test(str(job)) ? 'as the writer chose' : 'chosen from the topic'}. Growth: something useful the viewer keeps (a method, a how-to, a lesson), judged by subscribers (followers on Instagram). Reach: a trick, a clash or a curiosity, judged by views.`]),
      ].map(s => '- ' + s).join('\n'),
      craft(false), voice(channel, form), FACTS,
      rulesForWriting(rules, channel, form),
      block('The chosen angle', angleText(angle)),
      block('The chosen title', plain(title)),
      block('What the writer first pasted', clip(textOf(str(input)) || plain(input), 30000)),
      'Return only JSON, in this shape:\n' + (L ? '{"title":"…","oneThing":"…","stake":"…","people":["…"],"toResearch":["…"],"notes":["…"]}' : '{"title":"…","oneThing":"…","stake":"…","people":["…"],"toResearch":["…"],"notes":["…"],"job":"growth or reach"}')
    );
    const v = await askJSON(prompt, 'default', o);
    const b = objOf(v, ['oneThing', 'stake', 'toResearch', 'title', 'people']);
    if (!b) throw fail(null, raw(v));
    const out = {
      title: plain(pick(b, 'title')) || plain(title),
      oneThing: plain(pick(b, 'oneThing', 'one_thing', 'answer')),
      stake: plain(pick(b, 'stake')),
      people: strList(b.people, CAP.people),
      toResearch: strList(b.toResearch ?? b.to_research ?? b.research, CAP.research),
      notes: strList(b.notes, CAP.notes),
    };
    if (!L){ const j = plain(pick(b, 'job')).toLowerCase(); out.job = /growth/.test(j) ? 'growth' : /reach/.test(j) ? 'reach' : ''; }
    if (!out.oneThing && !out.stake) throw fail(null, raw(v));
    return out;
  }

  /* ---------- Structure ---------- */
  const q4 = m => Math.max(0.25, Math.round(m * 4) / 4);
  async function structure(o = {}){
    const {brief: b, targetMin, sponsor, channel, rules} = o;
    const target = Number.isFinite(num(targetMin)) && num(targetMin) > 0 ? num(targetMin) : 22;
    const sp = !!(sponsor && sponsor.on), mode = sponsor && sponsor.mode === 'cut' ? 'cut' : 'segue';
    const prompt = join(
      who(channel, 'long'),
      `Job: lay out the parts of this long-form video, in order, adding up to about ${target} minutes of finished script.`,
      'Shape:\n' + [
        'The first part is the cold open (edge 1), named "Cold open": it drops the viewer into a situation, an image or a checked claim and sets the video\'s question.',
        'The last part is the close (edge 1): it answers the question.',
        'Between them, the parts the story needs, usually three to seven. Each has one job and opens its own smaller question; the main argument runs longest and the lengths vary.',
        'If the brief names a real person, they come in by the second part, their story is left open, and it closes near the end; never kept for one late part. No two parts in a row only explain how something works: join them, or put what happened to someone between them.',
        sp ? `One sponsor part: name "Sponsor", sp 1, edge 0, about 1 to 1.5 minutes unless the brief says otherwise, placed where the story can pause; never first and never after the close. ${mode === 'cut' ? 'It is a hard cut to the read, so its sum is "".' : 'Its sum is one line on the thread the segue carries into the read.'}` : 'No sponsor part.',
        'name: a chapter title someone would want to watch: specific, two to six words, wordplay welcome; never a label like "Background" or "History".',
        'sum: one plain line on what the part covers: its smaller question or claim, the human stake first.',
        'est: minutes, in quarters (1.25, 4, 3.75).',
      ].map(s => '- ' + s).join('\n'),
      craft(),
      rulesForWriting(rules, channel, 'long'),
      block('The brief', briefText(b)), pastedText(b),
      'Return only JSON: the parts in order, in this shape:\n[{"name":"Cold open","sum":"…","est":1.25,"sp":0,"edge":1},{"name":"…","sum":"…","est":4,"sp":0,"edge":0},{"name":"…","sum":"…","est":1.5,"sp":0,"edge":1}]'
    );
    const v = await askJSON(prompt, 'complex', o);
    const list = listOf(v, ['parts', 'structure', 'items', 'sections'], 'name');
    if (!list) throw fail(null, raw(v));
    let parts = list.filter(isObj).map(p => {
      const isSp = flag(p.sp ?? p.sponsor) || /^sponsor\b/i.test(plain(p.name));
      return {name: plain(pick(p, 'name', 'title')), sum: plain(pick(p, 'sum', 'summary')), est: num(p.est ?? p.min ?? p.minutes), sp: isSp ? 1 : 0, edge: 0};
    }).filter(p => p.name || p.sum || p.sp);
    let spPart = parts.find(p => p.sp);
    parts = parts.filter(p => !p.sp).slice(0, CAP.parts);
    if (parts.length < 3) throw fail(null, raw(v));
    parts.forEach(p => { if (!Number.isFinite(p.est) || p.est <= 0) p.est = 0; });
    if (sp){
      spPart = {name: 'Sponsor', sum: mode === 'cut' ? '' : (spPart ? spPart.sum : ''), est: spPart && spPart.est > 0 ? spPart.est : 1.5, sp: 1, edge: 0};
      const at = list.filter(isObj).findIndex(p => flag(p.sp ?? p.sponsor) || /^sponsor\b/i.test(plain(p.name)));
      const nonSpBefore = at < 0 ? -1 : list.filter(isObj).slice(0, at).filter(p => !(flag(p.sp ?? p.sponsor) || /^sponsor\b/i.test(plain(p.name)))).length;
      const i = nonSpBefore >= 1 && nonSpBefore <= parts.length - 1 ? nonSpBefore : Math.ceil(parts.length / 2);
      parts.splice(i, 0, spPart);
    }
    // lengths: missing ones share what's left; far off the target, the story parts scale to it
    const story = parts.filter(p => !p.sp), fixed = parts.filter(p => p.sp).reduce((a, p) => a + p.est, 0);
    const missing = story.filter(p => !p.est);
    if (missing.length){ const have = story.reduce((a, p) => a + p.est, 0); const each = Math.max(0.25, (target - fixed - have) / missing.length) || 1; missing.forEach(p => { p.est = each; }); }
    const sum = story.reduce((a, p) => a + p.est, 0);
    if (sum > 0 && Math.abs(sum + fixed - target) / target > 0.2){ const k = Math.max(0.1, target - fixed) / sum; story.forEach(p => { p.est *= k; }); }
    parts.forEach(p => { p.est = q4(p.est); });
    parts[0].edge = 1; parts[parts.length - 1].edge = 1;
    if (!parts[0].name) parts[0].name = 'Cold open';
    if (!parts[parts.length - 1].name) parts[parts.length - 1].name = 'Close';
    parts.forEach((p, i) => { if (!p.name) p.name = 'Part ' + i; });
    return parts;
  }

  /* ---------- Outline ---------- */
  function partNote(parts, i){
    const P = Array.isArray(parts) ? parts : [], p = P[i] || {}, r = role(p, i, P.length);
    if (r === 'sponsor') return 'This is the sponsor slot. Give 1 to 3 points on how the story leads into the read and picks up after it; the read itself comes from the sponsor\'s brief.';
    if (r === 'cold open') return 'This is the cold open: it places the viewer in a situation, an image or a checked claim, and ends on the video\'s question.';
    if (r === 'close') return 'This is the close: it answers the video\'s question.';
    return '';
  }
  function normOutline(v){
    const r = Array.isArray(v) ? {pts: v} : objOf(v, ['pts', 'points', 'notes']);
    if (!r) return null;
    const all = strList(r.pts ?? r.points, 40), pts = all.length > CAP.pts ? [...all.slice(0, CAP.pts - 1), all[all.length - 1]] : all, notes = strList(r.notes, CAP.notes);
    return pts.length ? {pts, notes} : null;
  }
  const OUT_RULES = 'Points: 3 to 6 (up to 8 for a part over about 4 minutes, 1 to 3 for a sponsor slot), each one short line under about 20 words saying one thing the viewer learns or sees, in the order told. The first point is how the part opens (its hook); the last hands on to the next part. Name the person or stake that carries the part. A figure, date or name you aren\'t sure of goes in as what to find ("the year the first lake was drained"), never as a guess.\nnotes: 1 to 3 short notes on the choices you made (why this person, what you left out and why).';
  async function outline(o = {}){
    const {brief: b, parts, partIndex = 0, channel, rules} = o;
    const p = (parts || [])[partIndex] || {};
    const prompt = join(
      who(channel, 'long'),
      `Job: suggest the outline points for part ${partIndex + 1}, "${plain(p.name)}": what this part will tell, in plain words, not script lines.`,
      partNote(parts, partIndex), OUT_RULES,
      craft(), voice(channel),
      rulesForWriting(rules, channel, 'long'),
      block('The brief', briefText(b)), pastedText(b),
      block('The structure (>> marks this part)', partsText(parts, partIndex, true)),
      'Return only JSON, in this shape:\n{"pts":["…","…","…"],"notes":["…"]}'
    );
    const v = await askJSON(prompt, 'default', o);
    const r = normOutline(v); if (!r) throw fail(null, raw(v));
    return r;
  }
  async function rewriteOutline(o = {}){
    const {brief: b, parts, partIndex = 0, pts, note, channel, rules} = o;
    const p = (parts || [])[partIndex] || {}, cur = strList(pts, 10), n = plainLines(note);
    const prompt = join(
      who(channel, 'long'),
      `Job: rewrite the outline points for part ${partIndex + 1}, "${plain(p.name)}". ${n ? 'Follow the writer\'s note; keep the points it doesn\'t touch unless they break a rule.' : 'There is no note: make the points stronger against the rules, keeping what already works.'}`,
      partNote(parts, partIndex), OUT_RULES,
      craft(), voice(channel),
      rulesForWriting(rules, channel, 'long'),
      block('The brief', briefText(b)), pastedText(b),
      block('The structure (>> marks this part)', partsText(parts, partIndex, false)),
      block('The points now', cur.map(s => '- ' + s).join('\n')),
      n ? block('The writer\'s note', n) : '',
      'Return only JSON, in this shape:\n{"pts":["…","…","…"],"notes":["…"]}'
    );
    const v = await askJSON(prompt, 'default', o);
    const r = normOutline(v); if (!r) throw fail(null, raw(v));
    return r;
  }

  /* ---------- Write: draft a part, another take ---------- */
  function draftContext(o){
    const {brief: b, parts, outlines, partIndex = 0, prevText} = o;
    const P = Array.isArray(parts) ? parts : [], next = P[partIndex + 1];
    const nextPts = next ? outlineFor(outlines, P, partIndex + 1) : [], prevPts = partIndex > 0 ? outlineFor(outlines, P, partIndex - 1) : [];
    return join(
      block('The brief', briefText(b)), pastedText(b),
      block('The structure (>> marks this part)', partsText(P, partIndex, false)),
      block('This part\'s agreed outline points', outlineFor(outlines, P, partIndex).map(s => '- ' + s).join('\n') || 'none agreed: write from the part\'s line in the structure'),
      prevText ? block('The previous part ends', tail(textOf(prevText), 220)) : prevPts.length ? block('The previous part (still being written) ends on this point', prevPts[prevPts.length - 1]) : '',
      next ? block('The next part', `${plain(next.name)}${plain(next.sum) ? ': ' + plain(next.sum) : ''}${nextPts.length ? '\nIt opens on: ' + nextPts[0] : ''}`) : ''
    );
  }
  function writeRules(o){
    const P = Array.isArray(o.parts) ? o.parts : [], i = o.partIndex || 0, p = P[i] || {}, r = role(p, i, P.length);
    const lines = [
      'Write the words the presenter will say: spoken English for the ear, one idea a sentence.',
      ...(meas() ? meas().RHYTHM : []).map(x => 'Rhythm (measured on every draft): ' + x[0].toLowerCase() + x.slice(1)),
      'A rewrite keeps the length it is given: new detail replaces something, it never adds.',
      'Follow the outline points in order, told through the person or stake they name. End where the next part can pick up: on the fact, the image or the open question that makes it needed. Don\'t announce it, and don\'t end the way the previous part does.',
      'The script must be ready to say as it stands: no [brackets], blanks or "X" for something still to find. Write the line so it holds without the missing figure or name, and put what would make it stronger in notes.',
      r === 'sponsor' ? 'This is the sponsor slot: write only the way into the read (one or two lines that carry the video\'s open question into it, or a read built from the video\'s own argument if the outline says it is woven in). Don\'t write the read itself.' : '',
      r === 'cold open' ? 'This is the cold open: start in a situation or an image, then set the question.' : '',
      'Format: paragraphs only, each wrapped in <p>…</p>. No headings, lists, stage directions or other tags.',
      FACTS,
    ].filter(Boolean);
    return lines.map(s => '- ' + s).join('\n');
  }
  function normDraft(v){
    if (typeof v === 'string') v = {html: v};
    const r = objOf(v, ['html', 'text', 'paragraphs', 'script']);
    if (!r) return null;
    const html = htmlOf(r.html ?? r.text ?? r.paragraphs ?? r.script);
    return html ? {html, notes: strList(r.notes, CAP.notes)} : null;
  }
  const DRAFT_JSON = 'Return only JSON, in this shape:\n{"html":"<p>…</p><p>…</p>","notes":["…"]}\nnotes: 1 to 4 short notes for the writer: the choices you made, anything in the outline you couldn\'t do, and each figure, date or quote that needs checking.';
  async function draftPart(o = {}){
    const {parts, partIndex = 0, targetWords, channel, rules} = o;
    const p = (parts || [])[partIndex] || {}, tw = Math.round(num(targetWords)) || 0, n = outlineFor(o.outlines, parts || [], partIndex).length;
    const prompt = way => join(
      who(channel, 'long'),
      `Job: write part ${partIndex + 1} of the script, "${plain(p.name)}", from its agreed outline.${tw ? ` Length: about ${tw} words (within 10%)${n > 1 ? `, so about ${Math.round(tw / n / 10) * 10} for each of its ${n} points: give a point its cause, its picture and what it means for the viewer before moving on, and never add a new point to fill up` : ''}.` : ''}`,
      writeRules(o), way,
      craft(), voice(channel),
      rulesForWriting(rules, channel, 'long'),
      draftContext(o),
      DRAFT_JSON
    );
    const write = async (way, i) => { const v = await askJSON(prompt(way), 'complex', i ? {...o, onText: undefined} : o), r = normDraft(v); if (!r) throw fail(null, raw(v)); return r; };
    const M = meas(); if (!M) return settleDraft(await write('', 0), o);
    const b = await M.bestTake({pattern: speech(channel, 'long'), write, textOf: r => textOf(r.html), words: tw, eng: engOf(o), pace: paceOf(o)});
    if (b.of > 1) b.take.notes = [...b.take.notes.slice(0, CAP.notes), `Picked from ${b.of} takes as the closest to how ${speech(channel, 'long').ground ? 'people talk' : chName(channel) + ' talks'}.`];
    return settleDraft(b.take, o);
  }
  // note defaults to "another take": a different way in, the same points
  async function anotherTake(o = {}){
    const {parts, partIndex = 0, targetWords, text, note, channel, rules} = o;
    const p = (parts || [])[partIndex] || {}, cur = textOf(text), n0 = plainLines(note), n = /^another take\.?$/i.test(n0) ? '' : n0;
    const len = words(cur) || Math.round(num(targetWords)) || 0;
    const prompt = join(
      who(channel, 'long'),
      `Job: write another take of part ${partIndex + 1}, "${plain(p.name)}". ${n ? 'Follow the writer\'s note.' : 'Find a different way in or a stronger example, covering the same points.'}${len ? ` Keep the part's length: about ${len} words (within 10%); new detail replaces something, it doesn't add.` : ''}`,
      writeRules(o),
      craft(), voice(channel),
      rulesForWriting(rules, channel, 'long'),
      draftContext(o),
      block('The current text', cur),
      n ? block('The writer\'s note', n) : '',
      DRAFT_JSON
    );
    const v = await askJSON(prompt, 'complex', o);
    const r = normDraft(v); if (!r) throw fail(null, raw(v));
    const out = await settleDraft(r, o), gone = meas() ? meas().lostFacts(cur, textOf(out.html)).slice(0, 6) : [];
    return gone.length ? {...out, notes: ['Not in this take: ' + gone.join(', ') + '.', ...out.notes]} : out;
  }

  /* ---------- measuring what Claude wrote ---------- */
  const engOf = o => /^(english)?$/i.test(plain((o && o.language) || (o && o.channel && o.channel.language)));   // "Other" isn't English, as on the page
  const paceOf = o => num(o && o.pace) > 0 ? num(o.pace) : meas() ? meas().PACE : 2.9;
  const withLanguage = (ch, l) => plain(l) ? {...(isObj(ch) ? ch : {}), language: plain(l)} : ch;
  // one rhythm repair pass: only the sentences the measure flags are rewritten, and the result is kept only if it measures better at the same length
  async function settleDraft(r, o){
    const M = meas(); if (!M) return r;
    const fixed = await M.repair({text: textOf(r.html), eng: engOf(o), ask: info => askJSON(repairPrompt(info, o, 'long'), 'default', {signal: o.signal})});
    return fixed.changed ? {html: htmlOf(fixed.text), notes: r.notes} : r;
  }
  function repairPrompt(info, o, form){
    return join(
      who(o.channel, form),
      'Job: fix the flagged sentences of a drafted passage. Rewrite only the numbered sentences flagged below; every other sentence stays exactly as it is.',
      'How:\n' + [...meas().RHYTHM,
        'Keep the meaning, the facts, the voice and the length: the new sentences together use about as many words as the flagged ones. Split, join or reshape; never add a point.',
        'A sentence with a [blank] is rewritten so it can be said without what is missing: never guess it, never leave the bracket.',
        'Read each new sentence with the sentence before and after it: no four in a row may run at about the same length.'].map(x => '- ' + x).join('\n'),
      voice(o.channel, form),
      block('The passage, sentence by sentence (numbered, with word counts)', info.numbered),
      block('Flagged sentences', info.flags.map(f => `[${f.n}] ${f.why}`).join('\n')),
      'Return only JSON: the new text for each flagged sentence, by its number. One value may hold two sentences (a split); "" drops a sentence whose words went into its neighbour.\n{"4":"…","5":"…"}'
    );
  }

  /* ---------- Write: a fix for one check, or a rewrite with a note ---------- */
  function findRule(r, rules){
    const M = meas(), L = Array.isArray(rules) ? rules.filter(isObj) : [], id = M ? M.ruleId(r) : plain(isObj(r) ? r.id : r).toUpperCase();
    return (id && L.find(x => plain(x.id).toUpperCase() === id)) || (isObj(r) && plain(r.title) ? r : null);
  }
  function fixPrompt(a){
    const M = meas(), n = a.count || 1, R = a.rule, ctx = a.ctx, need = R && M ? M.needOf(R) : '';
    const ar = M ? M.around(a.flat, a.quote) : {before: '', after: ''};
    const take = a.note && /^another take\.?$/i.test(a.note);
    return join(
      who(a.channel, a.form),
      `Job: ${n === 1 ? 'write one replacement' : `write ${n} different replacements`} for the quoted words below, each ready to drop in their place${R ? ' and each answering the check' : ''}.`,
      R ? 'The check:\n' + ruleLine(R) + (plain(a.why) ? '\nWhat the editor saw here: ' + plain(a.why) : '') : '',
      need === 'runs' ? 'This check is measured: the quoted sentences run at about the same length. Reshape them so that, with the sentence before and after, no four in a row sit within about 4 words of each other: make one short (under 8 words), or join two.' : '',
      need === 'long' ? `This check is measured: the quoted sentence is ${words(a.quote)} words. Split or shorten it so no sentence is over ${M.MAX_WORDS} words and no two over ${M.LONG_WORDS} run in a row, in about the same words.` : '',
      need === 'figs' ? 'This check is measured: too many figures sit close together. Drop the figures the point doesn\'t need, or set one against another in words.' : '',
      take ? 'The writer asks for another take: a different way to say the same thing, no longer than the words it replaces.' : a.note ? block('The writer\'s note (follow it)', a.note) : '',
      'Rules for every replacement:\n' + (M ? M.FIXING : []).map(x => '- ' + x).join('\n'),
      n > 1 && M ? M.SHAPES : '',
      voice(a.channel, a.form),
      isObj(ctx) && ctx.brief ? block('The brief', briefText(ctx.brief)) : '',
      isObj(ctx) && ctx.part && plain(ctx.part.name) ? `The part: "${plain(ctx.part.name)}"${plain(ctx.part.sum) ? ' (' + plain(ctx.part.sum) + ')' : ''}.` : '',
      typeof ctx === 'string' ? block('Context', ctx) : '',
      block('The text, sentence by sentence (numbered, with word counts)', M ? M.numbered(textOf(a.text)) : textOf(a.text)),
      block('The words to replace', `${a.quote}\n(${words(a.quote)} words)`),
      ar.before || ar.after ? block('Read it in place', [ar.before ? 'Sentence before: ' + ar.before : 'It opens the text.', ar.after ? 'Sentence after: ' + ar.after : 'It ends the text.'].join('\n')) : '',
      a.tried && a.tried.length ? block('Tried already and turned down by the studio\'s measure (don\'t repeat these mistakes)', a.tried.map(t => `- "${t.now}": ${t.reason}.`).join('\n')) : '',
      a.kept && a.kept.length ? block('Already kept (write a different one)', a.kept.map(k => '- ' + k.now).join('\n')) : '',
      `Return only JSON, in this shape (${n} option${n === 1 ? '' : 's'}):\n{"options":[{"now":"the replacement words","how":"one line on how it answers the check"}]}`
    );
  }
  async function askFix(a){
    const v = await askJSON(fixPrompt(a), 'default', a);
    const list = listOf(v, ['options', 'fixes', 'items', 'results'], 'now');
    if (!list) throw fail(null, raw(v));
    return list.filter(isObj).map(x => ({now: plain(pick(x, 'now', 'fix', 'text', 'replacement')), how: plain(pick(x, 'how', 'why'))})).filter(x => x.now);
  }
  // up to three options for one check (a measured one passes the flagged sentences as quote), or for Rewrite with a note
  async function fix(o = {}){
    const M = meas(), flat = flatOf(o.text);
    if (!flat) return {options: [], note: NOFIX};
    const quote = plain(o.quote) ? locate(flat, o.quote) : flat;
    if (!quote) return {options: [], note: 'Those words are no longer in the text.'};
    const rule = findRule(o.rule, o.rules), note0 = plainLines(o.note), note = note0 || (rule ? '' : 'another take');
    const a = {text: o.text, flat, quote, rule, why: o.why, note, ctx: o.context, channel: withLanguage(o.channel, o.language), form: o.form === 'short' ? 'short' : 'long', signal: o.signal, onText: o.onText};
    const ask = (tried, count, kept) => askFix({...a, tried, count, kept});
    if (!M) return {options: (await ask([], 3, [])).slice(0, 3), note: ''};
    const v = await M.vet({text: flat, quote, dated: !!o.dated, add: !!o.add || M.addsSomething(rule, note0), need: M.needOf(rule), substance: !!rule && rule.kind === 'substance', pace: paceOf(o), eng: engOf(o), facts: ['runs', 'long'].includes(M.needOf(rule)) || (!rule && /^another take\.?$/i.test(note)), want: 3, ask});
    return {options: v.options, note: v.options.length ? '' : NOFIX};
  }

  /* ---------- Write: chapter titles ---------- */
  async function titleIdeas(o = {}){
    const {brief: b, part, text} = o;
    const cur = plain(part && part.name);
    const prompt = join(
      'You suggest chapter titles for a long-form YouTube explainer. A chapter title sits on a card at the start of its part.',
      'Job: three chapter titles for the part below. Each is two to six words, specific to this part, and makes the viewer want what comes next; wordplay welcome. No shouting in capitals, no "!", no clickbait, no colon subtitles. Three different directions' + (cur ? `, none the same as the current name "${cur}".` : '.'),
      withLang('', o.channel).trim(),
      block('The video', briefText(b)),
      block('The part', [cur, plain(part && part.sum)].filter(Boolean).join(': ')),
      block('The part\'s text (opening)', head(textOf(text), 400)),
      'Return only JSON, in this shape:\n["…","…","…"]'
    );
    const v = await askJSON(prompt, 'quick', o);
    const list = listOf(v, ['titles', 'ideas', 'chapterTitles', 'options'], 'title');
    if (!list) throw fail(null, raw(v));
    const out = strList(list, 10).map(s => s.replace(/^["“'‘]|["”'’]$/g, '').trim()).filter(s => s && s.toLowerCase() !== cur.toLowerCase()).slice(0, CAP.titles);
    if (!out.length) throw fail(null, raw(v));
    return out;
  }

  /* ---------- Write: judgement checks ---------- */
  const Q3 = '"'.repeat(3);
  async function judge(o = {}){
    const {brief: b, part, text, rules} = o, channel = withLanguage(o.channel, o.language);
    const R = rulesForJudging(rules, channel);
    const flat = flatOf(text);
    if (!R.length || !flat) return [];
    // focus: the words just changed; only they and the sentence either side are judged, the rest of the part is context
    const fa = o.focus && meas() ? meas().around(flat, locate(flat, o.focus) || plain(o.focus)) : null;
    const area = fa ? [fa.before, fa.within, fa.after].filter(Boolean).join(' ') : '';
    if (o.focus && !area) return [];
    const p = part || {}, pi = Number.isInteger(o.partIndex) ? o.partIndex : -1, n = Array.isArray(o.parts) ? o.parts.length : 0;
    const r = p.sp ? 'sponsor' : p.edge ? (pi === 0 || /cold|open/i.test(plain(p.name)) ? 'cold open' : (pi > 0 && pi === n - 1) || /close|end/i.test(plain(p.name)) ? 'close' : '') : '';
    const where = r === 'cold open' ? 'This part is the cold open: the video\'s first minute.' : r === 'close' ? 'This part is the close: the video\'s last part.' : r === 'sponsor' ? 'This part is the way into the sponsor read.' : 'This part is a chapter in the middle of the video; its first line comes straight after a chapter card.';
    const prompt = join(
      who(channel, 'long'),
      'Job: check one part of the script against the rules below, as a sharp editor would, and report the few problems that matter most.',
      area ? 'Check only this passage, a change just made with the sentence either side; the rest of the part is there for context. Raise nothing outside it:\n' + Q3 + '\n' + area + '\n' + Q3 : '',
      `${where}${plain(p.name) ? ` Part: "${plain(p.name)}"${plain(p.sum) ? ' (' + plain(p.sum) + ')' : ''}.` : ''}`,
      voice(channel),
      'Rules to check (only these; each problem names one rule by its id; a rule about the opening, the close, the sponsor or a skit applies only to that kind of part):\n' + R.map(x => ruleLine(x, true)).join('\n'),
      meas() ? meas().wording(R.filter(wordRule).map(x => plain(x.id)), channel && channel.language) : '',
      'How to report:\n' + [
        `At most ${CAP.checks} problems, most important first. Raise only real problems: where the part already does what a rule asks, say nothing. An empty list is a fine answer.`,
        meas() ? meas().FEW : 'Story and structure first, then wording.',
        'quote: words copied exactly from the part\'s text (the words, never the sentence numbers), character for character: the span that holds the problem and its fix. A phrase or one sentence; up to three sentences in a row when the problem lies between them (a question and the line after it, a second idea). Don\'t fix, trim with "…" or paraphrase it: a quote not found word for word in the text is thrown away.',
        'why: one plain sentence on what this costs the viewer, about this text.',
        'Leave sources alone: the studio lists every figure, name, quote and claim for fact-checking itself, so never raise one here as unsourced or unchecked, under any rule.',
        'kind: "substance" for story, structure and people; "wording" for line polish.',
        'now: the replacement for exactly the quoted words, judged in place between the sentence before and the sentence after.',
        'how: one plain line on how now answers the check.',
      ].map(s => '- ' + s).join('\n'),
      meas() ? 'Rules for every replacement (the studio measures each one in place and turns down any that breaks them):\n' + meas().FIXING.map(s => '- ' + s).join('\n') : '',
      block('The brief', briefText(b)),
      block('The part\'s text, sentence by sentence (numbered, with word counts)', meas() ? meas().numbered(textOf(text)) : textOf(text)),
      `Return only JSON: an array (or []) in this shape:\n[{"rule":"${plain(R[0].id)}","quote":"exact words from the text","why":"…","kind":"substance","now":"…","how":"…"}]`
    );
    const v = await askJSON(prompt, 'default', o);
    const list = listOf(v, ['checks', 'problems', 'flags', 'items', 'issues', 'results'], 'quote');
    if (!list) throw fail(null, raw(v));
    const byId = new Map(R.map(x => [plain(x.id).toUpperCase(), x])), byTitle = new Map(R.map(x => [plain(x.title).toLowerCase(), x]));
    const seen = new Set(), out = [];
    for (const it of list){
      if (!isObj(it)) continue;
      const id = plain(pick(it, 'rule', 'id', 'ruleId', 'rule_id')).replace(/^\[|\]$/g, '');
      const rule = byId.get(id.toUpperCase()) || byTitle.get(id.toLowerCase()) || byId.get((id.match(/[A-Z]+(?:-[A-Z]+)*-\d+/i) || [''])[0].toUpperCase());
      if (!rule) continue;
      const quote = locate(flat, pick(it, 'quote', 'find', 'was', 'text'));
      if (!quote || (area && !locate(area, quote))) continue;
      const said = plain(it.kind).toLowerCase(); if (said === 'fact') continue;   // sources are the Facts list's
      const key = plain(rule.id) + '|' + quote; if (seen.has(key)) continue; seen.add(key);
      const kind = rule.kind === 'wording' || said === 'wording' ? 'wording' : 'substance';
      out.push({rule: plain(rule.id), quote, why: plain(pick(it, 'why', 'reason')), now: plain(pick(it, 'now', 'fix', 'suggestion', 'replacement')), how: plain(pick(it, 'how')), kind, note: ''});
    }
    const top = (meas() ? meas().few(out) : out).slice(0, CAP.checks);
    // every fix measured in place: a failing one is asked for once more, alone, with the reason; then dropped (the check stays)
    const M = meas(), pace = paceOf(o), eng = engOf(o);
    await Promise.all(top.map(async x => {
      if (!M) return;
      const rule = byId.get(x.rule.toUpperCase());
      const v = await M.vet({text: flat, quote: x.quote, add: M.addsSomething(rule), need: M.needOf(rule), substance: x.kind === 'substance', pace, eng, want: 1, first: [{now: x.now, how: x.how}],
        ask: (tried, count, kept) => askFix({text, flat, quote: x.quote, rule, why: x.why, tried, count, kept, ctx: {brief: b, part: p}, channel, form: 'long', signal: o.signal})});
      if (v.options.length){ x.now = v.options[0].now; x.how = v.options[0].how; }
      else { x.now = ''; x.how = ''; x.note = NOFIX; }
    }));
    return top;
  }

  /* ---------- Facts ---------- */
  async function facts(o = {}){
    const flat = flatOf(o.text);
    if (!flat) return [];
    const prompt = join(
      'You list the checkable claims in a video script, so each can be verified with a source before it goes on screen.',
      'Job: list every checkable claim in the text below. Checkable: figures, dates, names with their roles, quotes and who said them, places, firsts and records, causes stated as fact ("X happened because Y"), comparisons. Not opinions, verdicts or questions.',
      '- quote: the words copied exactly from the text, character for character: the shortest span that holds the claim. A quote not found word for word in the text is thrown away.\n- claim: the claim in plain words, standing on its own (who, what, when).\n- need: what would settle it, for example "the city\'s lake survey for 1970" or "a recording or transcript of the speech".\n- ages: true when the claim can be right today and wrong in a year: a value or price, a ranking or record ("the biggest", "the only"), a post someone holds, a law or rule in force, a running total, anything said as "now" or "today". False for finished events, past dates, quotes, and anything already tied to a date ("passed two million in 2025"). In the quote of a claim that ages, include its verb ("is worth two billion").',
      block('The text', clip(textOf(o.text), 60000)),
      'Return only JSON: an array (or []) in this shape:\n[{"quote":"exact words from the text","claim":"…","need":"…","ages":false}]'
    );
    const v = await askJSON(prompt, 'quick', o);
    const list = listOf(v, ['facts', 'claims', 'items', 'results'], 'quote');
    if (!list) throw fail(null, raw(v));
    const seen = new Set(), out = [];
    for (const it of list){
      if (!isObj(it)) continue;
      const quote = locate(flat, pick(it, 'quote', 'find', 'text'));
      if (!quote || seen.has(quote)) continue; seen.add(quote);
      out.push({quote, claim: plain(pick(it, 'claim')) || quote, need: plain(pick(it, 'need', 'source', 'check')), ages: /^(true|yes)$/i.test(String(it.ages))});
      if (out.length >= CAP.facts) break;
    }
    return out;
  }

  /* ---------- for the screen rounds: job, research, discuss, outline checks, a new point ---------- */
  const talkOf = thread => (Array.isArray(thread) ? thread : []).map(m => `${m && m.who === 'claude' ? 'You' : 'Writer'}: ${plainLines(m && (m.text ?? m.t))}`).filter(s => !/:\s*$/.test(s));
  const JOBS_TXT = 'growth: something useful the viewer keeps (a method, a how-to, a lesson), judged by subscribers (followers on Instagram). reach: a trick, a clash or a curiosity, judged by views.';

  // a Short's job, recommended from its topic (the writer still chooses)
  async function recommendJob(o = {}){
    const {input, channel, rules} = o;
    const R = usable(rules, channel, 'short').filter(r => /job|growth|reach/i.test(plain(r.title) + ' ' + plain(r.why)));
    const prompt = join(
      who(channel, 'short'),
      'Job: say which job this Short\'s topic suits best, growth or reach, and why in one plain sentence about this topic. The writer makes the choice; you recommend.',
      'The two jobs: ' + JOBS_TXT,
      R.length ? 'Rules:\n' + R.map(r => ruleLine(r)).join('\n') : '',
      block('The topic', clip(textOf(str(input)) || plain(input), 8000)),
      'Return only JSON, in this shape:\n{"job":"growth or reach","why":"one sentence"}'
    );
    const v = await askJSON(prompt, 'quick', o);
    const r = typeof v === 'string' ? {job: v} : objOf(v, ['job', 'why', 'recommendation']);
    const j = plain(r && pick(r, 'job', 'recommendation')).toLowerCase(), job = /growth/.test(j) ? 'growth' : /reach/.test(j) ? 'reach' : '';
    if (!job) throw fail(null, raw(v));
    return {job, why: plain(pick(r, 'why', 'reason'))};
  }

  // first answers to the brief's research list, from Claude's own knowledge (no search, no links); never settled: real sourcing goes through Facts
  const CONF = ['high', 'medium', 'low'];
  async function research(o = {}){
    const {brief: b, toResearch, channel, language} = o;
    const items = strList(toResearch ?? (isObj(b) ? b.toResearch : []), CAP.research);
    if (!items.length) return {items: []};
    const ch = withLanguage(channel, language);
    const prompt = join(
      who(ch, 'long'),
      'Job: give a first answer to each research item below from what you know, so the writer can plan. Nothing here counts as checked: every answer is sourced later, through Facts, before it goes on screen.',
      'You have no way to look anything up here. Give no links at all: a link written from memory may not exist.',
      'For each item:\n' + [
        'answer: what you know, in one to three plain sentences. If you are not sure, say "Not sure" and what the answer turns on. Never invent a figure, date, name or quote to fill the gap.',
        'A figure or date is given as roughly what you recall ("about", "around", "in the 1970s"), never as settled.',
        'confidence: "high" only for well-known, stable facts; "medium" for what you recall but would want checked; "low" for a guess or "Not sure".',
        'checkHow: where a checker would settle it (a named kind of record, report or archive), one line.',
      ].map(s => '- ' + s).join('\n'),
      withLang('', ch).trim(),
      block('The brief', briefText(b)),
      block('Research items (numbered)', items.map((x, i) => `${i + 1}. ${x}`).join('\n')),
      'Return only JSON: one object per item, in the same order, in this shape:\n{"items":[{"n":1,"answer":"…","confidence":"medium","checkHow":"…"}]}'
    );
    const v = await askJSON(prompt, 'default', o);
    const list = listOf(v, ['items', 'answers', 'results', 'research'], 'answer');
    if (!list) throw fail(null, raw(v));
    const got = list.filter(isObj);
    if (!got.length) throw fail(null, raw(v));
    return {items: items.map((item, i) => {
      // by place only when the answer carries no number: a skipped item never takes its neighbour's answer
      const x = got.find(g => num(g.n) === i + 1) || got.find(g => plain(g.item).toLowerCase() === item.toLowerCase()) || (got[i] && !Number.isFinite(num(got[i].n)) ? got[i] : {});
      const answer = plain(pick(x, 'answer', 'text')).replace(/\s*\(?https?:\/\/\S+\)?/gi, '').trim() || 'Not sure.';   // no links, even if one slips in
      let confidence = plain(x.confidence).toLowerCase(); if (!CONF.includes(confidence)) confidence = 'low';
      if (/^not sure/i.test(answer)) confidence = 'low';
      else if (confidence === 'high' && /\d/.test(answer)) confidence = 'medium';   // a figure is never settled until it's checked
      return {item, answer, confidence, checkHow: plain(pick(x, 'checkHow', 'check', 'need')).replace(/\s*\(?https?:\/\/\S+\)?/gi, '').trim(), verified: false};
    })};
  }

  // talk the structure through; a change comes back as the whole part list, applied by the app with one Revert
  function normParts(list, old, sponsorOn){
    const O = Array.isArray(old) ? old : [], used = new Set();
    let P = list.filter(isObj).map(p => {
      const isSp = flag(p.sp ?? p.sponsor) || /^sponsor\b/i.test(plain(p.name));
      // an id given to two parts (one part split in two) stays with the first; the second is a new part
      const was = (p.id != null && O.find(q => String(q.id) === String(p.id) && !used.has(q.id))) || null, id = was ? was.id : null; if (was) used.add(id);
      const est = num(p.est ?? p.min ?? p.minutes);
      return {id, name: plain(pick(p, 'name', 'title')) || (was ? plain(was.name) : ''), sum: plain(pick(p, 'sum', 'summary')) || (was && p.sum === undefined ? plain(was.sum) : ''),
        est: q4(Number.isFinite(est) && est > 0 ? est : was ? num(was.est ?? was.m) || 1 : 1), sp: isSp ? 1 : 0, edge: 0};
    }).filter(p => p.name || p.sp);
    if (!sponsorOn && !O.some(q => q.sp)) P = P.filter(p => !p.sp);
    if (P.length < 2) return null;
    const max = Math.max(CAP.parts, O.length) + 1; if (P.length > max) P.splice(max - 1, P.length - max);   // over the limit, the close still stays
    P[0].edge = 1; P[P.length - 1].edge = 1;
    return P;
  }
  function partChanges(old, now){
    const O = Array.isArray(old) ? old : [], out = [], nm = p => plain(p && p.name);
    O.forEach(q => { if (!now.some(p => p.id === q.id)) out.push(`Removed "${nm(q)}"`); });
    now.forEach((p, i) => {
      const q = p.id != null ? O.find(x => x.id === p.id) : null;
      if (!q){ out.push(`Added "${nm(p)}" as part ${i + 1}`); return; }
      if (nm(q) !== p.name) out.push(`Renamed "${nm(q)}" to "${p.name}"`);
      if (plain(q.sum) !== p.sum) out.push(`"${p.name}": new summary`);
      const e = num(q.est ?? q.m); if (Number.isFinite(e) && q4(e) !== p.est) out.push(`"${p.name}": ${q4(e)} → ${p.est} min`);
    });
    const order = now.filter(p => p.id != null).map(p => p.id), was = O.map(q => q.id).filter(id => order.includes(id));
    if (order.join('|') !== was.join('|')) out.push('Changed the order');
    return out;
  }
  async function discussStructure(o = {}){
    const {brief: b, parts, message, focus, thread, channel, rules} = o;
    const P = Array.isArray(parts) ? parts : [];
    const F = (Array.isArray(focus) ? focus : focus != null ? [focus] : []).map(String);
    const scoped = P.filter(p => F.includes(String(p.id)));
    const talk = talkOf(thread);
    const prompt = join(
      who(channel, 'long'),
      'Job: talk the video\'s structure through with the writer and answer their newest message, like a sharp colleague: plain words, two to five sentences, no flattery, at most one question.',
      scoped.length ? `"This section", "this part" and "here" mean: ${scoped.map(p => `part ${P.indexOf(p) + 1}, "${plain(p.name)}" (id ${p.id})`).join('; ')}.` : 'The writer is talking about the whole structure.',
      'Change the structure only when the writer asks for a change or agrees to one you suggested. Then return the whole part list after the change: keep each existing part\'s id (a new part has id null), keep the cold open first and the close last, keep the sponsor part as it is unless asked, and keep the total length about the same unless asked. Say in the reply, in one line, what changed. Otherwise "parts" is null.',
      craft(false), voice(channel), FACTS,
      rulesForWriting((Array.isArray(rules) ? rules : []).filter(r => !r.stage || r.stage === 'structure'), channel, 'long'),
      block('The brief', briefText(b)), pastedText(b),
      block('The structure now', P.map((p, i) => `${i + 1}. [id ${p.id}] ${plain(p.name)}${p.sp ? ' (sponsor)' : ''} (${num(p.est ?? p.m) || '?'} min): ${plain(p.sum)}`).join('\n')),
      talk.length ? block('The conversation so far', talk.join('\n')) : '',
      block('The writer\'s new message', plainLines(message)),
      'Return only JSON, in this shape:\n{"reply":"your answer","parts":null}\nor, when the structure changes:\n{"reply":"…","parts":[{"id":3,"name":"…","sum":"…","est":4,"sp":0}]}'
    );
    const v = await askJSON(prompt, 'default', o);
    const r = typeof v === 'string' ? {reply: v} : objOf(v, ['reply', 'parts', 'answer']);
    if (!r) throw fail(null, raw(v));
    const reply = plainLines(pick(r, 'reply', 'answer', 'message'));
    const list = Array.isArray(r.parts) ? r.parts : null;
    let next = list ? normParts(list, P, P.some(p => p.sp)) : null, changes = next ? partChanges(P, next) : [];
    if (next && !changes.length) next = null;
    if (!reply && !next) throw fail(null, raw(v));
    return {reply, parts: next, changes: next ? changes : []};
  }

  // the whole script talked through, whole: [{name, text}]; the answer never rewrites (the page changes one part at a time)
  async function discussWhole(o){
    const ch = withLanguage(o.channel, o.language), talk = talkOf(o.thread), M = meas();
    const v = await askJSON(join(
      who(ch, 'long'),
      'Job: talk the whole script through with the writer and answer their newest message, like a sharp editor: plain words, two to five sentences, at most one question. The text is changed one part at a time: if they ask for a change, say what you would change and in which part, by its name, so they can pick that part.',
      craft(), voice(ch),
      rulesForWriting(o.rules, ch, 'long'),
      block('The brief', briefText(o.brief)),
      block('The structure', partsText(o.parts, -1, false)),
      ...o.whole.map(w => block(`"${plain(w.name)}", sentence by sentence (numbered, with word counts)`, M ? M.numbered(textOf(w.text)) : textOf(w.text))),
      talk.length ? block('The conversation so far', talk.join('\n')) : '',
      block('The writer\'s new message', plainLines(o.message)),
      'Return only JSON, in this shape:\n{"reply":"your answer"}'
    ), 'default', o);
    const r = typeof v === 'string' ? {reply: v} : objOf(v, ['reply', 'answer', 'message']), reply = plainLines(r && pick(r, 'reply', 'answer', 'message'));
    if (!reply) throw fail(null, raw(v));
    return {reply, html: null};
  }
  // talk one part through in Write; a rewrite keeps the part's length (unless asked otherwise) and gets the rhythm repair pass
  const WANTS_LONGER = /\b(longer|expand|add(?:s|ing)?\b|more detail|elaborat|explain more|flesh)/i, WANTS_SHORTER = /\b(shorter|cut(?:s|ting)?\b|trim|tighten|condense|halve)/i;
  async function discussPart(o = {}){
    if (Array.isArray(o.whole)) return discussWhole(o);
    const {parts, partIndex = 0, text, message, thread, channel, rules, language} = o;
    const P = Array.isArray(parts) ? parts : [], p = P[partIndex] || {}, cur = textOf(text), n = words(cur), msg = plainLines(message);
    const ch = withLanguage(channel, language), talk = talkOf(thread);
    const longer = WANTS_LONGER.test(msg), shorter = WANTS_SHORTER.test(msg);
    const lenLine = !n ? '' : longer ? `The writer asks for more: at most ${Math.round(n * 1.3)} words.` : shorter ? `The writer asks for less: under ${n} words.` : `Keep the part's length: ${Math.round(n * 0.9)} to ${Math.round(n * 1.1)} words; new detail replaces something, it never adds.`;
    const build = why => join(
      who(ch, 'long'),
      `Job: talk part ${partIndex + 1}, "${plain(p.name)}", through with the writer and answer their newest message, like a sharp editor: plain words, two to five sentences, at most one question. If they ask for a change to the text (or agree to one you suggested), rewrite the part and say in the reply, in one line, what changed; otherwise "html" is null.`,
      'A rewrite:\n' + writeRules(o) + (lenLine ? '\n- ' + lenLine : ''),
      craft(), voice(ch),
      rulesForWriting(rules, ch, 'long'),
      draftContext(o),
      block('The part\'s text now, sentence by sentence (numbered, with word counts)', meas() ? meas().numbered(cur) : cur),
      talk.length ? block('The conversation so far', talk.join('\n')) : '',
      block('The writer\'s new message', msg),
      why ? block('Your last rewrite was turned down by the studio\'s measure', why) : '',
      'Return only JSON, in this shape:\n{"reply":"your answer","html":null}\nor, with a rewrite:\n{"reply":"…","html":"<p>…</p><p>…</p>"}'
    );
    const read = v => { const r = typeof v === 'string' ? {reply: v} : objOf(v, ['reply', 'html', 'answer']); if (!r) throw fail(null, raw(v));
      return {reply: plainLines(pick(r, 'reply', 'answer', 'message')), html: htmlOf(r.html) || null}; };   // text, or a list of paragraphs
    const bad = h => { if (!h || !n) return ''; const w = words(textOf(h));
      if (!longer && !shorter && (w > n * 1.1 || w < n * 0.9)) return `It came to ${w} words; the part is ${n}. Keep within ${Math.round(n * 0.9)} to ${Math.round(n * 1.1)}.`;
      if (longer && w > n * 1.3) return `It came to ${w} words; at most ${Math.round(n * 1.3)}.`;
      if (shorter && w >= n) return `It came to ${w} words; the writer asked for fewer than ${n}.`;
      return ''; };
    let r = read(await askJSON(build(''), 'default', o));
    if (!r.reply && !r.html) throw fail();
    const why = bad(r.html);
    if (why){
      try { const r2 = read(await askJSON(build(why), 'default', {signal: o.signal})); r = bad(r2.html) || !r2.html ? {reply: r.reply + ' (The rewrite didn\'t keep the part\'s length, so it wasn\'t applied.)', html: null} : {reply: r2.reply || r.reply, html: r2.html}; }
      catch (e){ if (e && e.code === 'aborted') throw e; r = {reply: r.reply + ' (The rewrite didn\'t keep the part\'s length, so it wasn\'t applied.)', html: null}; }
    }
    if (r.html){ const d = await settleDraft({html: r.html, notes: []}, {...o, channel: ch}); r.html = d.html; }
    return r;
  }

  // the outline points checked against the outline rules Claude judges; each fix replaces one point
  const ptOK = s => words(s) <= 24;
  async function judgeOutline(o = {}){
    const {brief: b, parts, partIndex = 0, pts, rules, channel} = o;
    const R = rulesForJudging(rules, channel).filter(r => !r.stage || r.stage === 'outline');
    const P = strList(pts, 12);
    if (!R.length || !P.length) return [];
    const prompt = join(
      who(channel, 'long'),
      `Job: check the outline points of part ${partIndex + 1} against the rules below and report only real problems, at most 4, most important first. An empty list is a fine answer.`,
      partNote(parts, partIndex), voice(channel),
      'Rules to check (only these):\n' + R.map(x => ruleLine(x, true)).join('\n'),
      'For each problem:\n' + [
        'rule: the rule\'s id. pt: the number of the point it is about.',
        'why: one plain sentence on what it costs the viewer.',
        'now: the point rewritten so it answers the rule: one line under 20 words, no longer than needed. A figure, date or name you aren\'t sure of goes in as what to find, never as a guess.',
        'how: one plain line on how the new point answers the rule.',
      ].map(s => '- ' + s).join('\n'),
      block('The brief', briefText(b)),
      block('The structure (>> marks this part)', partsText(parts, partIndex, false)),
      block('The points (numbered)', P.map((x, i) => `${i + 1}. ${x}`).join('\n')),
      'Return only JSON: an array (or []) in this shape:\n[{"rule":"' + plain(R[0].id) + '","pt":2,"why":"…","now":"…","how":"…"}]'
    );
    const v = await askJSON(prompt, 'quick', o);
    const list = listOf(v, ['checks', 'problems', 'items'], 'pt');
    if (!list) throw fail(null, raw(v));
    const byId = new Map(R.map(x => [plain(x.id).toUpperCase(), x])), seen = new Set(), out = [];
    for (const it of list.filter(isObj)){
      const id = plain(pick(it, 'rule', 'id')).toUpperCase().replace(/^\[|\]$/g, ''), rule = byId.get(id); if (!rule) continue;
      let i = Math.round(num(it.pt ?? it.point)) - 1;
      if (!(i >= 0 && i < P.length)){ const t = plain(it.point ?? it.pt).toLowerCase(); i = P.findIndex(x => x.toLowerCase() === t); }
      if (i < 0 || i >= P.length || seen.has(id + '|' + i)) continue; seen.add(id + '|' + i);
      let now = plain(pick(it, 'now', 'fix')), how = plain(pick(it, 'how'));
      if (!now || !ptOK(now) || (meas() && meas().same(now, P[i]))){ now = ''; how = ''; }
      out.push({rule: plain(rule.id), pt: i, point: P[i], why: plain(pick(it, 'why', 'reason')), now, how});
      if (out.length >= 4) break;
    }
    return out;
  }

  // two new points for one place in a part's outline (after point `at`, or at the end)
  async function suggestPoint(o = {}){
    const {brief: b, parts, partIndex = 0, pts, channel} = o;
    const P = strList(pts, 12), at = Number.isInteger(o.at) ? Math.max(-1, Math.min(o.at, P.length - 1)) : P.length - 1;
    const ask = (have, k) => askJSON(join(
      who(channel, 'long'),
      `Job: write ${k === 1 ? 'one new outline point' : `${k} different new outline points`} for part ${partIndex + 1}, to go ${at < 0 ? 'first' : `after point ${at + 1}`}. Each says one thing the viewer learns or sees next, one line under 20 words, and doesn't repeat a point already there.`,
      partNote(parts, partIndex), voice(channel), FACTS,
      block('The brief', briefText(b)),
      block('The structure (>> marks this part)', partsText(parts, partIndex, false)),
      block('The points now (numbered)', P.map((x, i) => `${i + 1}. ${x}`).join('\n') || '(none yet)'),
      have.length ? block('Already offered (write different ones)', have.map(x => '- ' + x).join('\n')) : '',
      'Return only JSON, in this shape:\n{"options":["…"' + (k > 1 ? ',"…"' : '') + ']}'
    ), 'quick', o);
    const take = (v, have) => { const list = listOf(v, ['options', 'points', 'pts'], 'point'); if (!list) return null;
      strList(list, 6).forEach(x => { if (have.length < 2 && ptOK(x) && !P.concat(have).some(y => y.toLowerCase() === x.toLowerCase())) have.push(x); }); return have; };
    const v = await ask([], 2), have = take(v, []);
    if (!have) throw fail(null, raw(v));
    if (have.length < 2){ try { take(await ask(have, 2 - have.length), have); } catch (e){ if (e && e.code === 'aborted') throw e; } }
    return {options: have};
  }

  window.SpineLong = {angles, discussAngle, brief, structure, outline, rewriteOutline, draftPart, anotherTake, titleIdeas, judge, fix, facts,
    recommendJob, research, discussStructure, discussPart, judgeOutline, suggestPoint,
    _test: {lesson, locate, htmlOf, flatOf, rulesForJudging}, _prompts: {fix: fixPrompt, repair: repairPrompt}};
})();
