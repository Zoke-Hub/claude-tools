# The script studio's rule pack: the one source. Edit the rules here, then run:
#   python3.12 -I build.py   (Windows: py -3.12 -I build.py)
# then copy rules.json to ../app/. It writes rules.json and the four readable files (house.md, and one per set of own_rules.py),
# then checks that the .md files and rules.json hold the same ids. Plain Python 3.10+, no packages; runs on Windows too.
import importlib.util, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
VERSION = '2026-12-26'

# the built-in channel's rules, sets and evidence are in own_rules.py; without that file the pack is the ground rules alone (the public edition)
def load_own():
    p = os.path.join(HERE, 'own_rules.py')
    if not os.path.exists(p): return None
    spec = importlib.util.spec_from_file_location('own_rules', p); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
OWN = load_own()
CRAFT, FACTS = 'General script craft (house)', 'House rule: verify facts on screen (~/.claude/house/verify-facts-on-screen.md)'

SETS = [
    {'id': 'house', 'name': 'Ground rules', 'layer': 'house', 'status': 'ready',
     'applies': 'any channel and standalone scripts',
     'note': 'General script craft. Used alone for a standalone script; for a new channel, used until that channel has its own learned pack.'},
] + (OWN.SETS if OWN else [])

R = []
LOCAL = r'Studies/|Tools and Setup' + ('|' + OWN.LOCAL if OWN else '')   # words a ground rule may not hold
def rule(id, set, form, stage, kind, title, why, spot, better, label, evidence, when_needed='', weight='normal', replaces=None):
    if set == 'house' and re.search(LOCAL, evidence, re.I): evidence = CRAFT   # ground rules travel to other channels: no pointers into this machine's studies
    R.append(dict(id=id, set=set, layer='house' if set == 'house' else OWN.LAYER, form=form, stage=stage, kind=kind,
                  title=title, why=why, spot=spot, better=better, when_needed=when_needed,
                  label=label, weight=weight, evidence=evidence, **({'replaces': replaces} if replaces else {})))

# =====================================================================================
# HOUSE: general craft for any channel and standalone scripts. Generic examples only.
# =====================================================================================
H = 'house'
# --- start: angles and titles
rule('H-START-01', H, 'any', 'start', 'substance', 'Give every angle a question, a stake and a reason for now',
     'An angle is a question someone wants answered. A topic on its own gives the viewer nothing to wait for.',
     'Claude: each angle card must fill question, stake and why now; a missing or vague one is flagged.',
     'Topic: "city floods". Angle: "Who is responsible when a city floods?" Stake: "Your street floods and no one is blamed." Why now: a new plan in the news.',
     'Ground', CRAFT)
rule('H-START-02', H, 'any', 'start', 'substance', 'Make the angle specific enough to fit only this video',
     'An angle that would fit any video on the topic leads to a script of general claims.',
     'Claude: would this angle fit three other videos on the same topic? If so, flag it and ask for the specific case.',
     'Swap "the problem with plastic" for one object, one place or one person the whole video can follow.',
     'Ground', CRAFT)
rule('H-START-03', H, 'longform', 'start', 'substance', 'Offer titles that state a plain, specific verdict',
     'Titles that say plainly what the video finds tend to beat vague or teasing ones.',
     'Claude: each title option names the subject and says something definite about it.',
     '"Why cheap phones slow down after a year" over "The truth about your phone". An "I looked into why…" frame also works.',
     'Ground', CRAFT)
rule('H-START-04', H, 'any', 'start', 'wording', 'No shouting and no curiosity gaps in titles',
     'Scare words in capitals and "the reason will surprise you" read as bait and tend to lose to plain titles.',
     'Deterministic: words in full capitals, "!" runs, and stock gap phrases from the language\'s list. Claude confirms.',
     'Replace "This ONE decision RUINED everything!" with the decision itself: "How one zoning rule made rents double".',
     'Ground', CRAFT)
rule('H-START-05', H, 'any', 'start', 'substance', 'Never let the title promise more than the script delivers',
     'A title that overpromises wins the click and loses the viewer when the answer turns out smaller.',
     'Claude: compare the title\'s claim with the brief\'s answer; flag any "finished" claim the script answers with "not quite".',
     'If the answer is "partly", say "why it only half works" rather than "the fix that works".',
     'Ground', CRAFT)
# --- brief
rule('H-BRIEF-01', H, 'any', 'brief', 'substance', 'Hold one question for the whole video',
     'A question set early and answered late is the thread viewers follow; without one, parts feel like a list.',
     'Claude: the brief must state the video\'s question in one line, and Structure must set it early and close it late.',
     'One line the viewer could repeat: "Who actually pays when a city floods?"',
     'Ground', CRAFT, weight='high')
rule('H-BRIEF-02', H, 'any', 'brief', 'substance', 'Name the viewer\'s stake before the mechanism',
     'People stay for what happens to someone before they care how it works.',
     'Claude: the brief\'s stake names a person or the viewer, not a system.',
     '"Your rent rises every year" before "how land supply works".',
     'Ground', CRAFT)
rule('H-BRIEF-03', H, 'any', 'brief', 'substance', 'List every fact the script will need before writing',
     'Research found early shapes the story; research found late gets bolted on.',
     'Claude: To research lists the figures, dates, quotes and people the angle depends on.',
     'Each item is something checkable: "How many lakes the city had in 1970", not "research lakes".',
     'Ground', FACTS)
rule('H-BRIEF-04', H, 'any', 'brief', 'substance', 'Treat the length as a target, not a limit',
     'Length should follow the story; padding to reach a length loses viewers and cutting a needed part loses sense.',
     'Deterministic: total of the parts against the target; Claude says what would be cut or added, never pads.',
     'Over by a lot: merge two parts or drop the weakest example. Under: add depth to the main part, not a new tangent.',
     'Ground', CRAFT)
# --- structure
rule('H-STR-01', H, 'longform', 'structure', 'substance', 'Open each part on its own smaller question',
     'The first seconds of a new part are where viewers decide to stay; a question gives them a reason.',
     'Claude: each part\'s summary implies a question; a part that opens on background is flagged.',
     'Open the part "Why the drains fail" with "So who cleans a drain nobody owns?" rather than a date.',
     'Ground', CRAFT, weight='high')
rule('H-STR-02', H, 'longform', 'structure', 'substance', 'End each part on something the next one picks up',
     'A part that ends closed gives viewers a natural place to leave.',
     'Claude: read each part\'s last beat against the next part\'s first; flag a full stop with nothing carried over.',
     'End on the open thread: "And that would have been fine, if the lakes were still there."',
     'Ground', CRAFT, weight='high')
rule('H-STR-03', H, 'longform', 'structure', 'substance', 'Give each part one job',
     'A part that tries to explain two things loses its question and runs long.',
     'Claude: a part summary that needs "and" between two ideas is flagged to split or trim.',
     'Split "History and cost of the flood" into "How the lakes went" and "What one flood costs".',
     'Ground', CRAFT)
rule('H-STR-04', H, 'longform', 'structure', 'substance', 'Plant something early that pays off late',
     'A payoff the viewer was set up for makes the ending land and rewards staying.',
     'Claude: whole script; a pass, not a flag: it notes when nothing planted early returns at the end.',
     'Show a map in part 1 that the ending returns to with one thing changed.',
     'Ground', CRAFT)
rule('H-STR-05', H, 'longform', 'structure', 'substance', 'Put a sponsor read on a cliffhanger, not at the very start or end',
     'Viewers skip a read and come back for an open question; a read with nothing pending costs more.',
     'Deterministic: sponsor position against the total; Claude: is the part before it ending on an open question?',
     'Place the read straight after a part that ends on "…and that is where it gets strange."',
     'Ground', CRAFT)
rule('H-STR-06', H, 'longform', 'structure', 'substance', 'Don\'t put an ad or promotion after the close',
     'Once the story is over, anything after it is where viewers leave fastest.',
     'Deterministic: any sponsor or promotion part placed after the close.',
     'Move it to a cliffhanger in the middle, or cut it.',
     'Ground', CRAFT, weight='high')
rule('H-STR-07', H, 'longform', 'structure', 'substance', 'Vary part lengths so the video has a shape',
     'Parts of equal length make a flat video; a long central part between shorter ones gives it a build.',
     'Deterministic: flag when all parts sit within about 15% of each other in length.',
     'Let the main argument run longest, with a short, quick part before it and a short close after.',
     'Ground', CRAFT)
# --- outline
rule('H-OUT-01', H, 'longform', 'outline', 'substance', 'Write each point as one thing the viewer learns',
     'An outline of one-line points shows what each part tells before any wording gets in the way.',
     'Deterministic: a point over about 25 words or holding a full script sentence is flagged.',
     '"The first lake was drained by one engineer in the 1970s", not a paragraph.',
     'Ground', CRAFT)
rule('H-OUT-02', H, 'longform', 'outline', 'substance', 'Put a person or a stake in every part',
     'Parts carried by a person or a stake hold; parts carried by a system alone tend to lose viewers.',
     'Claude: each part\'s points include someone it happens to, or the viewer\'s stake.',
     'Add "the family whose ground floor floods every year" to a part that is only about drainage capacity.',
     'Ground', CRAFT, weight='high')
rule('H-OUT-03', H, 'longform', 'outline', 'substance', 'Tell history, policy and procedure through a person',
     'A run of dates, rules or steps with no one to follow is the stretch most likely to lose viewers.',
     'Claude: a part whose points are mostly dates, rules or steps with no person is flagged.',
     'Follow one official, worker or family through the events; every event tied to them must be true. Never invent one: say who it happens to, or put the viewer there.',
     'Ground', CRAFT, weight='high')
rule('H-OUT-04', H, 'longform', 'outline', 'substance', 'Set every key number against another',
     'A number alone is hard to feel; a comparison gives it size.',
     'Claude: a key figure in the points with nothing to compare it to is flagged.',
     'Then and now, here and there, one group and another: "half of what it was", "more than the whole state spends on schools".',
     'Ground', CRAFT)
rule('H-OUT-05', H, 'longform', 'outline', 'substance', 'Check every fact before it reaches the script',
     'A wrong fact undoes the whole video; checking late means rewriting late.',
     'Deterministic: every figure, date, quote and attribution in the points goes to Facts as unchecked until verified.',
     'Mark the claim, find the source, and change the point if the source says something else.',
     'Ground', FACTS)
# --- write: substance
rule('H-WR-01', H, 'any', 'write', 'substance', 'Open in a situation, image or checked claim, not an argument',
     'The first minute decides who stays; a scene or a striking fact pulls people in faster than a thesis.',
     'Claude: opening part only: does it place the viewer somewhere or show something before arguing?',
     'Start with the street under water and the shopkeeper sweeping it out, then ask the question.',
     'Ground', CRAFT)
rule('H-WR-02', H, 'longform', 'write', 'substance', 'Make every part\'s first line a hook',
     'The seconds after a new section starts are where viewers decide; a flat first line lets them go.',
     'Claude: the first line of each part is read on its own: does it raise a question, a stake or a surprise?',
     'Instead of "Let\'s look at the history", start "In 1976, one signature drained the first lake."',
     'Ground', CRAFT, weight='high')
rule('H-WR-03', H, 'any', 'write', 'substance', 'Explain a hard term straight after you say it',
     'An unexplained term makes the viewer feel left behind, and they leave.',
     'Claude: technical or local terms without a plain meaning within the next sentence are flagged.',
     '"It\'s called a storm-water drain, the channel that\'s meant to carry rain, not sewage."',
     'Ground', CRAFT)
rule('H-WR-04', H, 'any', 'write', 'substance', 'Don\'t stack figures for more than about 20 seconds',
     'A long run of numbers with nothing human between them tires the viewer.',
     'Deterministic: more than about 6 figures a minute held for over 20 s. Claude suggests where to break it.',
     'After two or three figures, add a person, a stake or a short verdict: "That\'s a fifth of the city."',
     'Ground', CRAFT,
     when_needed='When the numbers are the point, keep them but spread them out and set each against another.')
rule('H-WR-05', H, 'any', 'write', 'substance', 'Link lines by cause or turn, not "and then"',
     'Story moves on "but" and "so"; a chain of "and then" reads like a list.',
     'Claude: a long stretch where lines follow in plain order with no cause or turn is flagged.',
     'Rewrite "They drained the lake. And then they built houses." as "They drained the lake, so the water had nowhere to go."',
     'Ground', CRAFT)
rule('H-WR-06', H, 'longform', 'write', 'substance', 'Let a skit act out the point, not follow it',
     'A scene that shows the idea as it\'s made holds; a scene after the point repeats it.',
     'Claude: a skit or scene placed after the line that already made its point is flagged.',
     'Move the scene to where the idea first comes up, and cut the line that explained it.',
     'Ground', CRAFT)
rule('H-WR-07', H, 'any', 'write', 'substance', 'Ask a question only where the next line answers it',
     'A question the script answers straight away pulls the viewer forward; one left hanging hands them an exit.',
     'Claude: questions to the viewer that aren\'t answered within the next line or two are flagged.',
     '"So why does it keep happening? Because no one owns the drain."',
     'Ground', CRAFT,
     when_needed='A real decision question ("would you?") can close a video as its single ask.')
rule('H-WR-08', H, 'any', 'write', 'substance', 'Keep a rewrite about the same length as the original',
     'A rewrite that grows shifts the timing of the whole script; new detail should replace, not add.',
     'Deterministic: characters before and after every suggestion; over about 10% longer is flagged.',
     'Cut a weaker clause when adding the stronger detail.',
     'Ground', CRAFT)
rule('H-WR-09', H, 'any', 'write', 'substance', 'Never put words in quotation marks that weren\'t said',
     'A made-up quote is a factual error with someone\'s name on it.',
     'Deterministic: every quotation goes to Facts; Claude flags quotes without a source.',
     'Paraphrase without quotation marks, or find the real line and cite it.',
     'Ground', FACTS, weight='high')
rule('H-WR-10', H, 'longform', 'write', 'substance', 'Make the sponsor segue carry the story, not announce a break',
     'A line that says "let\'s pause" tells the viewer they can leave; a line that holds the question keeps them.',
     'Claude: reads the way into the sponsor for a line that announces a break, in any language.',
     'Carry the open question into the read: "To show you who pays that bill, here\'s today\'s sponsor."',
     'Ground', CRAFT,
     when_needed='When the sponsor is woven into the story (the product is part of the argument, or the read uses the video\'s own examples), there is no break to announce and nothing to flag. Check only that the story picks up cleanly after it.')
rule('H-WR-11', H, 'longform', 'write', 'substance', 'Close with the answer, then one small human beat',
     'The close should settle the video\'s question; a short human line after it is what people remember.',
     'Claude: does the close answer the brief\'s question? Is there a personal line or proposal after the big answer?',
     'Answer the question in two or three lines, then one personal sentence about why it matters.',
     'Ground', CRAFT)
rule('H-WR-12', H, 'any', 'write', 'substance', 'Leave no line a viewer can answer with "well, actually"',
     'One line a viewer can correct fills the comments with corrections, and the rest of the video loses trust with it.',
     'Claude: reads as the viewer who knows the subject best, for a line they could correct from the script\'s own words or common knowledge. The why gives the reply that viewer would post.',
     'Look for "always", "everyone", "the only" or "proves" where the script shows less, sums or comparisons that don\'t add up, a missing condition, two lines that disagree. Say exactly as much as is true ("most", "in that test"), or add the missing half in a few words; one precise word, not a pile of hedges.',
     'Ground', CRAFT, weight='high',
     when_needed='It is plainly an opinion, a joke or a figure of speech, or the line only lacks a source: sources are the Facts list\'s job.')
# --- write: wording (polish; not scored)
rule('H-WD-01', H, 'any', 'write', 'wording', 'Vary sentence length',
     'Lines of the same length in a row drone, even when each one is fine.',
     'Deterministic: four or more sentences in a row within about 20% of each other in length.',
     'Break the run with a very short line, or let one longer sentence build to the point.',
     'Ground', CRAFT)
rule('H-WD-02', H, 'any', 'write', 'wording', 'Let a sentence run long only when it is easy to say',
     'Real speech has the odd long sentence. Two in a row, or one that never ends, are hard to say and to follow.',
     'Deterministic: a sentence over about 40 words, or two over about 25 in a row (English; other languages use their own threshold).',
     'Keep one long sentence that carries a single thought. Split the second of two, at the "and" or "which".',
     'Ground', CRAFT)
rule('H-WD-03', H, 'any', 'write', 'wording', 'Cut stock phrases and filler',
     'Phrases every video uses make the script sound generic.',
     'Claude: stock phrases and filler, judged in the script\'s own language as a native editor hears them; no word lists.',
     'Say the specific thing the phrase was standing in for.',
     'Ground', CRAFT)
rule('H-WD-04', H, 'any', 'write', 'wording', 'Avoid the patterns that make writing sound machine-made',
     'Groups of three, "it\'s not X, it\'s Y" turns and a summary line after every paragraph make a script sound written by AI.',
     'Claude: "it\'s not X, it\'s Y" turns, reflex groups of three, a summary line after every paragraph, judged in the script\'s own language.',
     'Keep one of them where it truly fits; rewrite the rest plainly.',
     'Ground', CRAFT)
rule('H-WD-05', H, 'any', 'write', 'wording', 'Write in one voice',
     'Switching between "I", "we" and a narrator voice makes it unclear who is talking.',
     'Claude: flags a part whose voice differs from the rest of the script.',
     'Pick the channel\'s voice and use "we" only when the team is meant.',
     'Ground', CRAFT)
rule('H-WD-06', H, 'any', 'write', 'wording', 'Write the way people talk',
     'A script is heard, not read. Speech mixes very short lines with the odd long one, links thoughts and shortens words.',
     'Claude: a stretch that sounds read aloud: every sentence mid-length and complete, no contractions, nothing linking one thought to the next.',
     'Say it aloud and write what came out. Start on "but" or "so" where one thought turns on the last, and use "it\'s" and "don\'t".',
     'Ground', CRAFT)
rule('H-WD-07', H, 'any', 'write', 'wording', 'Keep every figure and name when only the rhythm changes',
     'A line reworked for its sound can quietly lose the year or the name that made it worth saying.',
     'Workflow: Spine turns down a rhythm fix that loses a figure or a name.',
     'Change the shape of the sentence and leave its facts alone.',
     'Ground', CRAFT)
rule('H-WD-08', H, 'any', 'write', 'wording', 'Write several takes and keep the one closest to speech',
     'The first wording is rarely the most natural one; choosing between real alternatives beats polishing one draft.',
     'Workflow: Spine drafts three takes and keeps the closest to how the channel talks, or to how people talk when that isn\'t measured yet.',
     'Try it plain, try it loose, try it from the person or place first, then keep one.',
     'Ground', CRAFT)
# --- shorts (house, any channel)
rule('H-SH-01', H, 'shorts', 'script', 'substance', 'Tell one insight in full',
     'A Short with one idea told completely holds better than three ideas told halfway.',
     'Claude: a Short whose body carries more than one main claim is flagged.',
     'Keep the strongest idea and cut the rest, or save them for another Short.',
     'Ground', CRAFT)
rule('H-SH-02', H, 'shorts', 'script', 'substance', 'Write the script first, then draw the hook from it',
     'A hook written first promises things the Short may not pay; a hook drawn from the script always lands.',
     'Workflow: the Hook stage only opens once a base script exists.',
     'Find the most surprising true thing in the script and lead with it.',
     'Ground', CRAFT)
rule('H-SH-03', H, 'shorts', 'hook', 'substance', 'Put the specific thing in the first line',
     'A topic label isn\'t a hook; an object, a number, a place or a clash is.',
     'Claude: a first line that names only a topic is flagged.',
     '"This one bus route carries more people than some airlines", not "Let\'s talk about public transport".',
     'Ground', CRAFT, weight='high')
rule('H-SH-04', H, 'shorts', 'hook', 'substance', 'For a claim, answer the doubt in the second line',
     'A surprising claim invites "that can\'t be true"; answering it at once stops the swipe.',
     'Claude: a hook that states a finding with no second line backing it is flagged.',
     '"Scientists can read silent speech from brain signals. It only works when the person wants it to."',
     'Ground', CRAFT)
rule('H-SH-05', H, 'shorts', 'hook', 'substance', 'Take a hook\'s mechanism, never its words',
     'Copied lines from other creators sound borrowed and risk copying their work.',
     'Claude: compares the hook with known source lines in the channel\'s reference sheets; a close match is flagged.',
     'Keep the move (a flip, a clash, a task for the viewer) and write it on your own subject.',
     'Ground', CRAFT)
rule('H-SH-06', H, 'shorts', 'rework', 'substance', 'Make the lock-in pick up the hook straight away',
     'The lines after the hook must pay its promise quickly, or the viewer feels baited.',
     'Claude: the lock-in is read against the chosen hook: does it continue the same thread within a few seconds?',
     'If the hook is a price gap, the next line asks where the difference goes.',
     'Ground', CRAFT)
rule('H-SH-07', H, 'shorts', 'write', 'substance', 'End on the payoff, with one short ask at most',
     'Every second of asking after the story is where viewers leave; the payoff is the natural end.',
     'Claude: the asks at the end, how many and how long they run, in any language.',
     'One line under about 3 seconds, chosen by the Short\'s job, or no ask at all.',
     'Ground', CRAFT)
rule('H-SH-08', H, 'shorts', 'texthook', 'substance', 'Keep the on-screen text short and adding something',
     'The text hook is read in a glance; repeating the spoken line wastes the frame.',
     'Deterministic: more than about 6 words is flagged. Claude: does it say something the spoken hook doesn\'t?',
     'Spoken hook gives the story; the text gives the number or the question in a few words.',
     'Ground', CRAFT)
rule('H-ANY-01', H, 'any', 'write', 'substance', 'Use the same rules in every language, with its own word lists',
     'Checks must work for Hindi, Hinglish and English alike; a measure built for English misjudges other languages.',
     'Rule for the studio: wording checks use per-language lists and thresholds; English-only measures (reading grades) are never applied.',
     'Add a language\'s stock phrases and break phrases to its list before scoring its wording.',
     'Ground', CRAFT)

# the built-in channel's own rules, if this edition has one
if OWN: OWN.add(rule)

# =====================================================================================
# Readable files
# =====================================================================================
STAGES = [('start', 'Start: angles and titles'), ('brief', 'Brief'), ('structure', 'Structure'), ('outline', 'Outline'),
          ('script', 'Script (Shorts)'), ('hook', 'Hook (Shorts)'), ('rework', 'Rework (Shorts)'),
          ('write', 'Write'), ('texthook', 'Text hook (Shorts)')]
LABELS = {'Tested': 'Tested on the channel\'s own data, beyond chance',
          'Lead': 'Points the same way, but small or not beyond chance',
          'Ground': 'Ground rules: craft from the house skills, for every channel',
          'Style': 'The channel\'s own style, kept for its voice; not a claim about what holds viewers',
          'Studio': 'How the studio itself works, as the owner decided; not a claim about viewers',
          'Single source': 'Provisional: one source, not yet tested',
          'Pattern': 'Seen more in this channel\'s popular videos than its others; not tested on retention',
          'Not supported': 'Tested on the channel\'s own data and not borne out; kept only as craft, never scored'}

def md_for(set_id):
    s = next(x for x in SETS if x['id'] == set_id)
    rs = [r for r in R if r['set'] == set_id]
    out = [f"# {s['name']}", '', f"_Rule pack {VERSION}. Applies to: {s['applies']}. Status: {s['status']}._", '', s['note'], '']
    out += ['Each rule: **what to do**, then why, how the studio spots it, what to write instead, its strength and where the',
            'evidence is. Substance rules count in the score; wording rules are polish and never count.', '']
    for st, name in STAGES:
        g = [r for r in rs if r['stage'] == st]
        if not g: continue
        out += [f'## {name}', '']
        for r in g:
            hi = ' · weighted up' if r['weight'] == 'high' else ''
            out += [f"### {r['id']} · {r['title']}", '',
                    f"- **Why:** {r['why']}",
                    f"- **Spot:** {r['spot']}",
                    f"- **Better:** {r['better']}"]
            if r['when_needed']: out += [f"- **When it's needed:** {r['when_needed']}"]
            if r.get('replaces'): out += [f"- **Replaces on Instagram:** {', '.join(r['replaces'])}"]
            out += [f"- **{r['label']}** · {r['kind']} · {r['form']}{hi} · {r['evidence']}", '']
    return '\n'.join(out)

def check():
    errs = []
    ids = [r['id'] for r in R]
    if len(ids) != len(set(ids)): errs.append('duplicate ids')
    for r in R:
        if len(r['title']) >= 70: errs.append(f"{r['id']} title {len(r['title'])} chars")
        if len(r['why']) >= 140: errs.append(f"{r['id']} why {len(r['why'])} chars")
        if r['label'] not in LABELS: errs.append(f"{r['id']} label {r['label']}")
        if r['stage'] not in dict(STAGES): errs.append(f"{r['id']} stage {r['stage']}")
        if r['kind'] not in ('substance', 'wording'): errs.append(f"{r['id']} kind")
        if r['layer'] == 'house' and re.search(LOCAL, ' '.join(str(v) for v in r.values()), re.I): errs.append(f"{r['id']} house rule points at this channel or machine")
    return errs

if __name__ == '__main__':
    errs = check()
    if errs: print('\n'.join(errs)); sys.exit(1)
    data = {'version': VERSION, 'labels': LABELS,
            'scoring': {'substance': 'counts in the score; weight "high" counts double', 'wording': 'polish: shown apart, never counted'},
            'stages': {'longform': ['start', 'brief', 'structure', 'outline', 'write'],
                       'shorts': ['start', 'brief', 'script', 'hook', 'rework', 'texthook']},
            'sets': SETS, 'rules': R}
    # newline: the same bytes on Windows and the Mac, so app/ still compares equal with the live page
    with open(os.path.join(HERE, 'rules.json'), 'w', encoding='utf-8', newline='\n') as f: json.dump(data, f, ensure_ascii=False, indent=1)
    for s in SETS:
        with open(os.path.join(HERE, s['id'] + '.md'), 'w', encoding='utf-8', newline='\n') as f: f.write(md_for(s['id']))
    # cross-check: ids in the .md files == ids in rules.json, per set
    J = json.load(open(os.path.join(HERE, 'rules.json'), encoding='utf-8'))
    bad = 0
    for s in SETS:
        md_ids = set(re.findall(r'^### ([A-Z]+-[A-Z]+-\d+)', open(os.path.join(HERE, s['id'] + '.md'), encoding='utf-8').read(), re.M))
        js_ids = {r['id'] for r in J['rules'] if r['set'] == s['id']}
        if md_ids != js_ids: bad += 1; print('MISMATCH', s['id'], md_ids ^ js_ids)
    size = os.path.getsize(os.path.join(HERE, 'rules.json'))
    print(f"rules {len(R)} | json {size // 1024} KB | md/json match: {'yes' if not bad else 'NO'}")
    for s in SETS:
        rs = [r for r in R if r['set'] == s['id']]
        by = {}
        for r in rs: by[r['stage']] = by.get(r['stage'], 0) + 1
        lab = {}
        for r in rs: lab[r['label']] = lab.get(r['label'], 0) + 1
        print(f"  {s['id']:14s} {len(rs):3d}  stages {by}  labels {lab}")
    sys.exit(1 if bad else 0)
