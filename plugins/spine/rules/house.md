# Ground rules

_Rule pack 2026-12-26. Applies to: any channel and standalone scripts. Status: ready._

General script craft. Used alone for a standalone script; for a new channel, used until that channel has its own learned pack.

Each rule: **what to do**, then why, how the studio spots it, what to write instead, its strength and where the
evidence is. Substance rules count in the score; wording rules are polish and never count.

## Start: angles and titles

### H-START-01 · Give every angle a question, a stake and a reason for now

- **Why:** An angle is a question someone wants answered. A topic on its own gives the viewer nothing to wait for.
- **Spot:** Claude: each angle card must fill question, stake and why now; a missing or vague one is flagged.
- **Better:** Topic: "city floods". Angle: "Who is responsible when a city floods?" Stake: "Your street floods and no one is blamed." Why now: a new plan in the news.
- **Ground** · substance · any · General script craft (house)

### H-START-02 · Make the angle specific enough to fit only this video

- **Why:** An angle that would fit any video on the topic leads to a script of general claims.
- **Spot:** Claude: would this angle fit three other videos on the same topic? If so, flag it and ask for the specific case.
- **Better:** Swap "the problem with plastic" for one object, one place or one person the whole video can follow.
- **Ground** · substance · any · General script craft (house)

### H-START-03 · Offer titles that state a plain, specific verdict

- **Why:** Titles that say plainly what the video finds tend to beat vague or teasing ones.
- **Spot:** Claude: each title option names the subject and says something definite about it.
- **Better:** "Why cheap phones slow down after a year" over "The truth about your phone". An "I looked into why…" frame also works.
- **Ground** · substance · longform · General script craft (house)

### H-START-04 · No shouting and no curiosity gaps in titles

- **Why:** Scare words in capitals and "the reason will surprise you" read as bait and tend to lose to plain titles.
- **Spot:** Deterministic: words in full capitals, "!" runs, and stock gap phrases from the language's list. Claude confirms.
- **Better:** Replace "This ONE decision RUINED everything!" with the decision itself: "How one zoning rule made rents double".
- **Ground** · wording · any · General script craft (house)

### H-START-05 · Never let the title promise more than the script delivers

- **Why:** A title that overpromises wins the click and loses the viewer when the answer turns out smaller.
- **Spot:** Claude: compare the title's claim with the brief's answer; flag any "finished" claim the script answers with "not quite".
- **Better:** If the answer is "partly", say "why it only half works" rather than "the fix that works".
- **Ground** · substance · any · General script craft (house)

## Brief

### H-BRIEF-01 · Hold one question for the whole video

- **Why:** A question set early and answered late is the thread viewers follow; without one, parts feel like a list.
- **Spot:** Claude: the brief must state the video's question in one line, and Structure must set it early and close it late.
- **Better:** One line the viewer could repeat: "Who actually pays when a city floods?"
- **Ground** · substance · any · weighted up · General script craft (house)

### H-BRIEF-02 · Name the viewer's stake before the mechanism

- **Why:** People stay for what happens to someone before they care how it works.
- **Spot:** Claude: the brief's stake names a person or the viewer, not a system.
- **Better:** "Your rent rises every year" before "how land supply works".
- **Ground** · substance · any · General script craft (house)

### H-BRIEF-03 · List every fact the script will need before writing

- **Why:** Research found early shapes the story; research found late gets bolted on.
- **Spot:** Claude: To research lists the figures, dates, quotes and people the angle depends on.
- **Better:** Each item is something checkable: "How many lakes the city had in 1970", not "research lakes".
- **Ground** · substance · any · House rule: verify facts on screen (~/.claude/house/verify-facts-on-screen.md)

### H-BRIEF-04 · Treat the length as a target, not a limit

- **Why:** Length should follow the story; padding to reach a length loses viewers and cutting a needed part loses sense.
- **Spot:** Deterministic: total of the parts against the target; Claude says what would be cut or added, never pads.
- **Better:** Over by a lot: merge two parts or drop the weakest example. Under: add depth to the main part, not a new tangent.
- **Ground** · substance · any · General script craft (house)

## Structure

### H-STR-01 · Open each part on its own smaller question

- **Why:** The first seconds of a new part are where viewers decide to stay; a question gives them a reason.
- **Spot:** Claude: each part's summary implies a question; a part that opens on background is flagged.
- **Better:** Open the part "Why the drains fail" with "So who cleans a drain nobody owns?" rather than a date.
- **Ground** · substance · longform · weighted up · General script craft (house)

### H-STR-02 · End each part on something the next one picks up

- **Why:** A part that ends closed gives viewers a natural place to leave.
- **Spot:** Claude: read each part's last beat against the next part's first; flag a full stop with nothing carried over.
- **Better:** End on the open thread: "And that would have been fine, if the lakes were still there."
- **Ground** · substance · longform · weighted up · General script craft (house)

### H-STR-03 · Give each part one job

- **Why:** A part that tries to explain two things loses its question and runs long.
- **Spot:** Claude: a part summary that needs "and" between two ideas is flagged to split or trim.
- **Better:** Split "History and cost of the flood" into "How the lakes went" and "What one flood costs".
- **Ground** · substance · longform · General script craft (house)

### H-STR-04 · Plant something early that pays off late

- **Why:** A payoff the viewer was set up for makes the ending land and rewards staying.
- **Spot:** Claude: whole script; a pass, not a flag: it notes when nothing planted early returns at the end.
- **Better:** Show a map in part 1 that the ending returns to with one thing changed.
- **Ground** · substance · longform · General script craft (house)

### H-STR-05 · Put a sponsor read on a cliffhanger, not at the very start or end

- **Why:** Viewers skip a read and come back for an open question; a read with nothing pending costs more.
- **Spot:** Deterministic: sponsor position against the total; Claude: is the part before it ending on an open question?
- **Better:** Place the read straight after a part that ends on "…and that is where it gets strange."
- **Ground** · substance · longform · General script craft (house)

### H-STR-06 · Don't put an ad or promotion after the close

- **Why:** Once the story is over, anything after it is where viewers leave fastest.
- **Spot:** Deterministic: any sponsor or promotion part placed after the close.
- **Better:** Move it to a cliffhanger in the middle, or cut it.
- **Ground** · substance · longform · weighted up · General script craft (house)

### H-STR-07 · Vary part lengths so the video has a shape

- **Why:** Parts of equal length make a flat video; a long central part between shorter ones gives it a build.
- **Spot:** Deterministic: flag when all parts sit within about 15% of each other in length.
- **Better:** Let the main argument run longest, with a short, quick part before it and a short close after.
- **Ground** · substance · longform · General script craft (house)

## Outline

### H-OUT-01 · Write each point as one thing the viewer learns

- **Why:** An outline of one-line points shows what each part tells before any wording gets in the way.
- **Spot:** Deterministic: a point over about 25 words or holding a full script sentence is flagged.
- **Better:** "The first lake was drained by one engineer in the 1970s", not a paragraph.
- **Ground** · substance · longform · General script craft (house)

### H-OUT-02 · Put a person or a stake in every part

- **Why:** Parts carried by a person or a stake hold; parts carried by a system alone tend to lose viewers.
- **Spot:** Claude: each part's points include someone it happens to, or the viewer's stake.
- **Better:** Add "the family whose ground floor floods every year" to a part that is only about drainage capacity.
- **Ground** · substance · longform · weighted up · General script craft (house)

### H-OUT-03 · Tell history, policy and procedure through a person

- **Why:** A run of dates, rules or steps with no one to follow is the stretch most likely to lose viewers.
- **Spot:** Claude: a part whose points are mostly dates, rules or steps with no person is flagged.
- **Better:** Follow one official, worker or family through the events; every event tied to them must be true. Never invent one: say who it happens to, or put the viewer there.
- **Ground** · substance · longform · weighted up · General script craft (house)

### H-OUT-04 · Set every key number against another

- **Why:** A number alone is hard to feel; a comparison gives it size.
- **Spot:** Claude: a key figure in the points with nothing to compare it to is flagged.
- **Better:** Then and now, here and there, one group and another: "half of what it was", "more than the whole state spends on schools".
- **Ground** · substance · longform · General script craft (house)

### H-OUT-05 · Check every fact before it reaches the script

- **Why:** A wrong fact undoes the whole video; checking late means rewriting late.
- **Spot:** Deterministic: every figure, date, quote and attribution in the points goes to Facts as unchecked until verified.
- **Better:** Mark the claim, find the source, and change the point if the source says something else.
- **Ground** · substance · longform · House rule: verify facts on screen (~/.claude/house/verify-facts-on-screen.md)

## Script (Shorts)

### H-SH-01 · Tell one insight in full

- **Why:** A Short with one idea told completely holds better than three ideas told halfway.
- **Spot:** Claude: a Short whose body carries more than one main claim is flagged.
- **Better:** Keep the strongest idea and cut the rest, or save them for another Short.
- **Ground** · substance · shorts · General script craft (house)

### H-SH-02 · Write the script first, then draw the hook from it

- **Why:** A hook written first promises things the Short may not pay; a hook drawn from the script always lands.
- **Spot:** Workflow: the Hook stage only opens once a base script exists.
- **Better:** Find the most surprising true thing in the script and lead with it.
- **Ground** · substance · shorts · General script craft (house)

## Hook (Shorts)

### H-SH-03 · Put the specific thing in the first line

- **Why:** A topic label isn't a hook; an object, a number, a place or a clash is.
- **Spot:** Claude: a first line that names only a topic is flagged.
- **Better:** "This one bus route carries more people than some airlines", not "Let's talk about public transport".
- **Ground** · substance · shorts · weighted up · General script craft (house)

### H-SH-04 · For a claim, answer the doubt in the second line

- **Why:** A surprising claim invites "that can't be true"; answering it at once stops the swipe.
- **Spot:** Claude: a hook that states a finding with no second line backing it is flagged.
- **Better:** "Scientists can read silent speech from brain signals. It only works when the person wants it to."
- **Ground** · substance · shorts · General script craft (house)

### H-SH-05 · Take a hook's mechanism, never its words

- **Why:** Copied lines from other creators sound borrowed and risk copying their work.
- **Spot:** Claude: compares the hook with known source lines in the channel's reference sheets; a close match is flagged.
- **Better:** Keep the move (a flip, a clash, a task for the viewer) and write it on your own subject.
- **Ground** · substance · shorts · General script craft (house)

## Rework (Shorts)

### H-SH-06 · Make the lock-in pick up the hook straight away

- **Why:** The lines after the hook must pay its promise quickly, or the viewer feels baited.
- **Spot:** Claude: the lock-in is read against the chosen hook: does it continue the same thread within a few seconds?
- **Better:** If the hook is a price gap, the next line asks where the difference goes.
- **Ground** · substance · shorts · General script craft (house)

## Write

### H-WR-01 · Open in a situation, image or checked claim, not an argument

- **Why:** The first minute decides who stays; a scene or a striking fact pulls people in faster than a thesis.
- **Spot:** Claude: opening part only: does it place the viewer somewhere or show something before arguing?
- **Better:** Start with the street under water and the shopkeeper sweeping it out, then ask the question.
- **Ground** · substance · any · General script craft (house)

### H-WR-02 · Make every part's first line a hook

- **Why:** The seconds after a new section starts are where viewers decide; a flat first line lets them go.
- **Spot:** Claude: the first line of each part is read on its own: does it raise a question, a stake or a surprise?
- **Better:** Instead of "Let's look at the history", start "In 1976, one signature drained the first lake."
- **Ground** · substance · longform · weighted up · General script craft (house)

### H-WR-03 · Explain a hard term straight after you say it

- **Why:** An unexplained term makes the viewer feel left behind, and they leave.
- **Spot:** Claude: technical or local terms without a plain meaning within the next sentence are flagged.
- **Better:** "It's called a storm-water drain, the channel that's meant to carry rain, not sewage."
- **Ground** · substance · any · General script craft (house)

### H-WR-04 · Don't stack figures for more than about 20 seconds

- **Why:** A long run of numbers with nothing human between them tires the viewer.
- **Spot:** Deterministic: more than about 6 figures a minute held for over 20 s. Claude suggests where to break it.
- **Better:** After two or three figures, add a person, a stake or a short verdict: "That's a fifth of the city."
- **When it's needed:** When the numbers are the point, keep them but spread them out and set each against another.
- **Ground** · substance · any · General script craft (house)

### H-WR-05 · Link lines by cause or turn, not "and then"

- **Why:** Story moves on "but" and "so"; a chain of "and then" reads like a list.
- **Spot:** Claude: a long stretch where lines follow in plain order with no cause or turn is flagged.
- **Better:** Rewrite "They drained the lake. And then they built houses." as "They drained the lake, so the water had nowhere to go."
- **Ground** · substance · any · General script craft (house)

### H-WR-06 · Let a skit act out the point, not follow it

- **Why:** A scene that shows the idea as it's made holds; a scene after the point repeats it.
- **Spot:** Claude: a skit or scene placed after the line that already made its point is flagged.
- **Better:** Move the scene to where the idea first comes up, and cut the line that explained it.
- **Ground** · substance · longform · General script craft (house)

### H-WR-07 · Ask a question only where the next line answers it

- **Why:** A question the script answers straight away pulls the viewer forward; one left hanging hands them an exit.
- **Spot:** Claude: questions to the viewer that aren't answered within the next line or two are flagged.
- **Better:** "So why does it keep happening? Because no one owns the drain."
- **When it's needed:** A real decision question ("would you?") can close a video as its single ask.
- **Ground** · substance · any · General script craft (house)

### H-WR-08 · Keep a rewrite about the same length as the original

- **Why:** A rewrite that grows shifts the timing of the whole script; new detail should replace, not add.
- **Spot:** Deterministic: characters before and after every suggestion; over about 10% longer is flagged.
- **Better:** Cut a weaker clause when adding the stronger detail.
- **Ground** · substance · any · General script craft (house)

### H-WR-09 · Never put words in quotation marks that weren't said

- **Why:** A made-up quote is a factual error with someone's name on it.
- **Spot:** Deterministic: every quotation goes to Facts; Claude flags quotes without a source.
- **Better:** Paraphrase without quotation marks, or find the real line and cite it.
- **Ground** · substance · any · weighted up · House rule: verify facts on screen (~/.claude/house/verify-facts-on-screen.md)

### H-WR-10 · Make the sponsor segue carry the story, not announce a break

- **Why:** A line that says "let's pause" tells the viewer they can leave; a line that holds the question keeps them.
- **Spot:** Claude: reads the way into the sponsor for a line that announces a break, in any language.
- **Better:** Carry the open question into the read: "To show you who pays that bill, here's today's sponsor."
- **When it's needed:** When the sponsor is woven into the story (the product is part of the argument, or the read uses the video's own examples), there is no break to announce and nothing to flag. Check only that the story picks up cleanly after it.
- **Ground** · substance · longform · General script craft (house)

### H-WR-11 · Close with the answer, then one small human beat

- **Why:** The close should settle the video's question; a short human line after it is what people remember.
- **Spot:** Claude: does the close answer the brief's question? Is there a personal line or proposal after the big answer?
- **Better:** Answer the question in two or three lines, then one personal sentence about why it matters.
- **Ground** · substance · longform · General script craft (house)

### H-WR-12 · Leave no line a viewer can answer with "well, actually"

- **Why:** One line a viewer can correct fills the comments with corrections, and the rest of the video loses trust with it.
- **Spot:** Claude: reads as the viewer who knows the subject best, for a line they could correct from the script's own words or common knowledge. The why gives the reply that viewer would post.
- **Better:** Look for "always", "everyone", "the only" or "proves" where the script shows less, sums or comparisons that don't add up, a missing condition, two lines that disagree. Say exactly as much as is true ("most", "in that test"), or add the missing half in a few words; one precise word, not a pile of hedges.
- **When it's needed:** It is plainly an opinion, a joke or a figure of speech, or the line only lacks a source: sources are the Facts list's job.
- **Ground** · substance · any · weighted up · General script craft (house)

### H-WD-01 · Vary sentence length

- **Why:** Lines of the same length in a row drone, even when each one is fine.
- **Spot:** Deterministic: four or more sentences in a row within about 20% of each other in length.
- **Better:** Break the run with a very short line, or let one longer sentence build to the point.
- **Ground** · wording · any · General script craft (house)

### H-WD-02 · Let a sentence run long only when it is easy to say

- **Why:** Real speech has the odd long sentence. Two in a row, or one that never ends, are hard to say and to follow.
- **Spot:** Deterministic: a sentence over about 40 words, or two over about 25 in a row (English; other languages use their own threshold).
- **Better:** Keep one long sentence that carries a single thought. Split the second of two, at the "and" or "which".
- **Ground** · wording · any · General script craft (house)

### H-WD-03 · Cut stock phrases and filler

- **Why:** Phrases every video uses make the script sound generic.
- **Spot:** Claude: stock phrases and filler, judged in the script's own language as a native editor hears them; no word lists.
- **Better:** Say the specific thing the phrase was standing in for.
- **Ground** · wording · any · General script craft (house)

### H-WD-04 · Avoid the patterns that make writing sound machine-made

- **Why:** Groups of three, "it's not X, it's Y" turns and a summary line after every paragraph make a script sound written by AI.
- **Spot:** Claude: "it's not X, it's Y" turns, reflex groups of three, a summary line after every paragraph, judged in the script's own language.
- **Better:** Keep one of them where it truly fits; rewrite the rest plainly.
- **Ground** · wording · any · General script craft (house)

### H-WD-05 · Write in one voice

- **Why:** Switching between "I", "we" and a narrator voice makes it unclear who is talking.
- **Spot:** Claude: flags a part whose voice differs from the rest of the script.
- **Better:** Pick the channel's voice and use "we" only when the team is meant.
- **Ground** · wording · any · General script craft (house)

### H-WD-06 · Write the way people talk

- **Why:** A script is heard, not read. Speech mixes very short lines with the odd long one, links thoughts and shortens words.
- **Spot:** Claude: a stretch that sounds read aloud: every sentence mid-length and complete, no contractions, nothing linking one thought to the next.
- **Better:** Say it aloud and write what came out. Start on "but" or "so" where one thought turns on the last, and use "it's" and "don't".
- **Ground** · wording · any · General script craft (house)

### H-WD-07 · Keep every figure and name when only the rhythm changes

- **Why:** A line reworked for its sound can quietly lose the year or the name that made it worth saying.
- **Spot:** Workflow: Spine turns down a rhythm fix that loses a figure or a name.
- **Better:** Change the shape of the sentence and leave its facts alone.
- **Ground** · wording · any · General script craft (house)

### H-WD-08 · Write several takes and keep the one closest to speech

- **Why:** The first wording is rarely the most natural one; choosing between real alternatives beats polishing one draft.
- **Spot:** Workflow: Spine drafts three takes and keeps the closest to how the channel talks, or to how people talk when that isn't measured yet.
- **Better:** Try it plain, try it loose, try it from the person or place first, then keep one.
- **Ground** · wording · any · General script craft (house)

### H-SH-07 · End on the payoff, with one short ask at most

- **Why:** Every second of asking after the story is where viewers leave; the payoff is the natural end.
- **Spot:** Claude: the asks at the end, how many and how long they run, in any language.
- **Better:** One line under about 3 seconds, chosen by the Short's job, or no ask at all.
- **Ground** · substance · shorts · General script craft (house)

### H-ANY-01 · Use the same rules in every language, with its own word lists

- **Why:** Checks must work for Hindi, Hinglish and English alike; a measure built for English misjudges other languages.
- **Spot:** Rule for the studio: wording checks use per-language lists and thresholds; English-only measures (reading grades) are never applied.
- **Better:** Add a language's stock phrases and break phrases to its list before scoring its wording.
- **Ground** · substance · any · General script craft (house)

## Text hook (Shorts)

### H-SH-08 · Keep the on-screen text short and adding something

- **Why:** The text hook is read in a glance; repeating the spoken line wastes the frame.
- **Spot:** Deterministic: more than about 6 words is flagged. Claude: does it say something the spoken hook doesn't?
- **Better:** Spoken hook gives the story; the text gives the number or the question in a few words.
- **Ground** · substance · shorts · General script craft (house)
