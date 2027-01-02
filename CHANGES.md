# What's new in Folio, PulseWise, MarkRoom, RollCall and Spine

Newest first, each entry dated. A version number can stay the same from one entry to the next, so an update goes by the
date: the entries after the date a tool's copy was installed on a computer are new there.

## 2027-01-02 (b) · Folio: the saved chat holds the whole chat

- **Messages you send while Claude is still working are saved too,** in their place in time, and recall finds them as yours. Claude Code doesn't hand them to Folio, so they were missing; they now come from the chat's own file after each reply.
- **So are the messages helpers, other chats and background jobs send,** kept apart from yours.
- **The pictures you send are kept,** once each and made small (at most 1280 pixels wide or high), in Folio's own folder. Their message names the file and recall tells Claude where it is, so "like in this one" can still be looked at after a fold. Packed with a FolioFiles zip, they go along in it and the FolioPack names each one.
- **Older chats get theirs at the next start,** while the chat's own file is still there. No chunk changes its number. Summaries made before stay as they are.
- `node tools/check-archive.mjs` compares every chat with its saved copy and lists what is missing, by kind.

## 2027-01-02 · MarkRoom: a bigger picture in the side panel

- In a narrow window the picture's lower edge can be dragged to make the picture bigger or smaller. Double-click puts it back.
- Scrolling up over the notes, when they are at their top, does the same; scrolling down takes it back first.
- The height is kept in that browser, for images and videos apart.

## 2027-01-01 · Folio: pick a lower fold point, and fewer chats written again

- **Custom starts at 100k** (it was 450k), up to 700k. On three weeks of real chats 150k to 200k cost the least, about a tenth under 450k. Lower saves no more, and the panel says so beside the slider. A Custom number you already have stays as it is.
- **A chat you come back to folds first.** Opening a chat after the prompt cache has gone, Folio now folds before anything else. Before, a message sent in the first seconds could go first and write the whole chat again. Such a message may now wait a few seconds for the fold.
- **Keep-warm also works while a question waits for you,** or a long tool runs. Before, a check-in only went after a finished reply.
- **After a restart Folio knows the cache is still warm** from its last check-in, and no longer folds such a chat as cold.

## 2026-12-31 (b) · PulseWise Go 0.9.8: swipe back to all computers

- **Swipe back.** When the app opens straight on one computer, a swipe from the edge now goes to all computers, as the chevron does. It did nothing before.
- **"Updating…"** stands alone while the numbers are being updated, in place of the computer's name and "Live".

## 2026-12-31 · MarkRoom: a tidier player, Mute, and a notes panel that stays as you left it

- **Player.** The buttons are in the middle with the time under them. Mute and the sound wave are on the left, speed and the full screen preview on the right.
- **Mute.** A button, or Shift + M. It stays muted until you press it again.
- **Speed** has its own menu, which always opens above the button.
- **Notes panel.** Open / Done / All and This tab / All tabs stay as you set them. Before, they went back to All when the board loaded again.
- **The last round's notes** (W) are listed in the notes panel too, not only drawn on the picture.
- **All tabs** lists the newest notes first.
- **Tab row.** Clearer version and All tabs buttons, and the scroll bar no longer sits under the tabs.

## 2026-12-30 (g) · Spine: its tests stay out of the way

- **Spine:** the app is the same. Only its tests changed, for anyone who runs them:
- They use a windowless browser where there is one, with its own temporary profile, so nothing shows in the Dock or the taskbar and your own browser
  is never touched. Without one they use an installed Chrome, Edge, Brave or Chromium, still hidden.
- They delete what they put in the temp folder, also when a run is stopped.

## 2026-12-30 (f) · PulseWise: no more "spare-…" beside a chat's name

- **The right folder.** A chat under "Other pulses" could show "spare-StqQQZ" instead of its project's folder. PulseWise now takes the folder from the Claude app's own record of the chat, and names none until it knows it.
  Time estimates go by the right project too.
- **Tests leave nothing behind.** What the tests of PulseWise and PulseWise Go put in the temp folder goes when they end, also when they are stopped. PulseWise Go's page tests use a browser without a window first.
  `python tools/run_tests.py` in PulseWise's folder runs all its tests, some side by side.

## 2026-12-30 (e) · MarkRoom: animations named A19_r12, no missed notes, a clearer window

- **Names.** An animation's file is named A19_r12; its tab reads "A19 Animation" or "A19 Storyboard" and its version r12. A storyboard and its animation share one tab, and one made again later
  closes by itself when the next render is posted. A second version of an animation has its own tabs (A19v2). Boards you have go on as they are.
- **No missed notes.** Claude can't post a new version while an open note, Overall notes included, has no answer.
- **A clearer window.** The tab you are on and everything under it are one colour, and only the picture's background is dark. All tabs lets you drag them into another order.
- **Claude's answers** are message bubbles under the note they belong to. Open a note again and the next answer comes under the last one.
- **Sizes.** Drag the notes' edge to make them wider, and the timeline's top edge to make it taller; a double-click puts either back. The player stays at the foot of the notes.
- **Timeline.** Zoomed in, a drag past its edge moves it along.
- **Wide images** use the whole height of the window.
- **Shortcuts** you changed stay yours after an update.
- **All notes of a tab.** "This tab" lists the notes of all its versions, Overall notes too: those of the version on screen first, then each other version's under a dashed line with its name.
  Send notes to Claude sends every open note in the panel. What was called a file and is a tab now says tab.

## 2026-12-30 (d) · Folio: a default that stays

- Ask Claude to make a setting your default in Folio, for example "make Balanced Automatic my default in Folio", and every new chat starts with it. Until now a new chat always
  took what you picked last, in any chat; without a default it still does. Chats you already have keep their own setting.

## 2026-12-30 (c) · MarkRoom: any two rounds compared, a clearer timeline, one key per action

- **Compare any two rounds:** point at a round in the round list and press Compare. The round you selected is always on the left; opening the other one swaps them. (It was the newer one on the left.)
- **The last round's notes** (W) say what was noted and what Claude answered when you point at one, on the picture and on the timeline.
- **A range on the timeline** moves whole when you drag it by its middle; its ends still move by themselves. Its note shows wherever you point at it. The playhead moves by its handle, or by a click below the
  notes. The hint box over the empty timeline is gone, and a range's two handles are the same width.
- **The video's parts** over the timeline fill as it plays and count their open notes; a double-click zooms to one. Where the timeline is zoomed in, an end the video runs on past is square.
- **Shortcuts:** each action has one key, and + in the shortcuts window adds a second. A tap on E switches the marks on or off, holding it hides them only while held (Shift + E is gone).
  H no longer picks Move (V does) and K no longer plays (Space does); keys you changed yourself stay.
- **Escape** closes one thing at a time. Where the artifact itself is full screen, Escape leaves that first (the browser's own rule), so F or Shift + F leaves MarkRoom's view there.
- "Notes on the whole image / video" is now "Overall notes".

## 2026-12-30 (b) · PulseWise Go: answer Claude from your phone, and a page that fits a tablet

- **Answers.** Open a pulse that needs you and Claude's question stands below its beats, with the same options. One press sends it. Where there are several questions, or more than one answer,
  you pick first and press Send. Where Claude only asked in words, the reply Claude Code suggests is there with Send. "Close without answering" ends "Needs you". A plan's approval and permission questions
  are still answered on the computer. It needs this version of PulseWise as well as PulseWise Go 0.9.7.
- **Tablets.** The page now fits every size: two columns on a tablet held upright, and on its side the chats on the left with the open one beside them. A phone on its side uses its width too.
- **Stopped beats.** In a notification a beat that stopped is now a crossed square (⊠), or a red one in colour; before, it looked as if it ran or had not begun. Android's bar has it in red (app 0.7).
  Under the choice of squares in the settings stands what each one means.
- A question that Folio asks again after a fold is the same question to PulseWise: no second "Needs you", and one you closed stays closed.

## 2026-12-30 · Folio: a question stays after a fold, and /fold

- **`/fold`** folds the chat now, as Fold now in Folio's panel does. The line a fold leaves in the chat reads `/fold` too, no longer `/compact folio: fold`.
- What a fold leaves in the chat is one small line now, no longer a message in a bubble: "Folio · Chat folded". Where a question comes back it also says how much was freed.
- **Your question comes back.** In the desktop app a fold (or any /compact) closed the question Claude had just asked: its box, its buttons and the suggested reply. Folio
  now asks the same one again right after, word for word, without the model, so it costs nothing. If you or another chat write something first, it isn't asked again.
  The suggested reply may come back worded differently: in the app that text is Claude Code's own.
- A box the app can't show again, because one of its buttons no longer applies, comes back as words with its options.
- A question card left open for more than 30 minutes no longer counts as the end of Claude's reply, so no fold is sent while it waits.

## 2026-12-29 (f) · PulseWise: "Needs you" goes after 5 minutes when nothing was asked

- **PulseWise:** a chat where Claude only stopped with points still open says "Needs you" for 5 minutes, then leaves quietly: no "Done", no message to your phone. Its list is
  back as it was when Claude works there again. A question Claude asked with a card or at the end of its turn stays until you answer. PulseWise Live and PulseWise Go follow this by themselves.

## 2026-12-29 (e) · MarkRoom: a new window, compare, and a timeline down to the frame

- **MarkRoom's window** is new: the picture as large as your window allows, the notes beside it, and nothing left empty. In a narrow window the notes follow under it.
- **Compare:** another round of the same file with a slider or side by side, the newer one on the left, a video's two rounds on the same frame (Q). The last round's
  notes can show faintly over the new one, on the frame and on the timeline (W).
- **The timeline** shows the sound wave (R) and the video's cuts (↑ and ↓ go to them), and zooms down to single frames: pull an end of the bar under it, or press . and ,
  A range is one solid clip, from where it starts to where it ends.
- **Guides** (G): safe area, thirds, centre and crops, and any you ask Claude to add. **Copy** (⌘ or Ctrl + C) and **Save** (Shift + S) the frame or image at full size.
  **The preview alone**, full screen (Shift + F).
- **Shortcuts** have a window on the board: click a key, press the new one. The keys you know stay, but for one: Shift + ← / → no longer
  switches files on an image. Alt + ← / → does, on images and videos alike.
  A key you chose yourself stays yours, even where MarkRoom now uses it for something new.
- **Tabs:** × closes one at once, with Undo; closed ones wait in the file list. A dragged tab follows the pointer and the others slide aside.
- **An image** can have a note without a mark.
- Boards already made get all this when they are next refreshed.

## 2026-12-29 (d) · PulseWise: a list leaves once your answer is in

- **PulseWise:** a list whose last count never came stayed on the bar, "waiting for your reply", after you had answered Claude's question. It leaves now when that turn is
  over, and PulseWise Live and PulseWise Go stop saying that the chat needs you. A question still open stays, and a list Claude goes on with moves as before.

## 2026-12-29 (c) · PulseWise Go can keep Tailscale open

- **PulseWise Go 0.9.5:** for a computer you also use Tailscale for other things on, `pulsewise_go.py keep-tailscale on` opens it when you sign in and keeps it open when PulseWise Live
  closes. It is off unless you switch it on, and an update keeps it as you set it.
- **Fixed:** taking PulseWise Go off a Windows computer could leave Tailscale without its own start at the sign-in. It goes back now, to your own Startup folder where Windows allows no other.

## 2026-12-29 (b) · Nothing has to open with the computer

- **PulseWise Live 0.9.9 (Windows; the Mac's app follows)** brings PulseWise Go with it, and that brings Tailscale, so none of them has to open when you sign in.
  "Open at login" is still in PulseWise Live's menu for those who want it, and off unless you turned it on.
- **PulseWise Go 0.9.4** no longer starts at every sign-in, once PulseWise Live is 0.9.9 or newer. On Windows, where PulseWise Go installed Tailscale, Tailscale's own
  start at the sign-in goes too; taking PulseWise Go off the computer puts it back. On a Mac you switch that off in Tailscale's settings.

## 2026-12-29 · PulseWise Live and Tailscale come and go with Claude

- **PulseWise Live 0.9.8 (Windows; the Mac's app follows):** where you have set it up, it starts by itself when a chat begins to work, and closes when you quit the Claude app.
  Quit it yourself and it stays closed until you open it, or until Claude has been restarted.
- **PulseWise Go 0.9.3:** set up for away from home, Tailscale opens with PulseWise Live and closes with it. One you opened yourself is left alone.
  When a phone can't reach a computer, it says that Claude may be closed there.
- **PulseWise** starts PulseWise Live, and does nothing where that isn't set up.

## 2026-12-28 (g) · PulseWise: highlights that fit

- **PulseWise:** the highlight under the pointer now covers "Done" and "Other pulses" whole; on Windows it ended before the button did. A chat's name under
  "Other pulses" has its highlight evenly round it, with round corners; it was cut off at the name's last letter.

## 2026-12-28 (f) · PulseWise Go 0.9.2: the Colour setting in light mode

- **PulseWise Go:** in the settings, "Beats shown in" draws its coloured squares itself, green, blue and grey. The phone's own white square couldn't be seen
  in light mode. The notifications are as they were.

## 2026-12-28 (e) · Folio: a fold leaves no blue dot behind

- **No blue dot from a fold**, also at the fold point and right behind a reply. In the desktop app a fold ends like a turn of its own, which marks the chat
  unread. Folio now marks it read again when you have seen Claude's last reply: the chat was on screen as that reply ended, you have opened it since, or
  you pressed something in Folio's panel. It used to give up whenever the app still said "working", or when an earlier fold had left its dot.
- **A reply you haven't seen keeps its dot.** When Folio can't tell, the dot stays.
- A fold no longer waits four seconds after a reply. Folio's log has one line on the dot for each fold, with the reason when it stays.

## 2026-12-28 (d) · PulseWise Go: the Android app finds its computer; PulseWise Live 0.9.7 for the Mac and Windows

- **PulseWise Go on Android:** one button, "Get the app". Install it and press Open: the app knows your computer already, and the page stops offering it by
  itself. With the app there, the same button opens it. Once the app's notifications are on, the browser's stop, so each pulse comes once.
- **PulseWise Go, away from home:** the steps now say what to press in Tailscale, also to choose only the menu bar on a Mac. Claude says the same ones.
- **PulseWise Live 0.9.7:** its menu always has PulseWise Go: the code, or how to get it. The page with the code opens in a
  window of its own instead of your browser, also when you open PulseWise Go from the Start menu or Applications. The finished Mac app is in
  `apps/pulsewise-live/Releases`.
- **PulseWise:** reading files for later points no longer makes those points look as if they were under way.

## 2026-12-28 (c) · Folio: folds in time, also in a long reply

- **A long reply folds on its way.** In Automatic, on a model that takes a million tokens, Claude Code's own window is now 750,000 while your fold point
  is 500k or less, so a reply that keeps growing folds at about 717k and goes on. Above 500k it stays a million, and it moves with the Custom slider.
- **A fold that is due no longer gets lost.** Near the fold point Folio writes the summaries while Claude is still replying and sends the fold the moment
  the reply ends. A message that was waiting there used to start the next reply first, again and again; now the fold runs at the next quiet moment.
  When a fold waits, Folio's log always says why. A chat that folded during a reply isn't folded a second time after it.
- **Past the fold point** Claude reads one line asking it to keep big things out of the chat and to stop at a good place, and you get a short notice.
- **Watch:** Folio never steps in. Claude Code compacts the chat by itself, as without Folio.
- **Connectors:** a long list, search or log is shortened as shell outputs are, whole in recall. A font or file embedded in a page is left out with a
  note, and a call that would save or publish the page with that note in it is refused.
- **Button missing?** Send a message or type `/folio`. If it stays away, quit the Claude app and open it again. Folio's log now shows whether the app
  still asks for the button.

## 2026-12-28 (b) · PulseWise, PulseWise Go and PulseWise Live 0.9.6 for Windows

- **PulseWise:** a chat that waits for your answer now says so everywhere until you answer: on the phone, in the pill and under "Other pulses", and in its
  own band with one row, "Waiting for your answer", also when its list is finished or it has none. Claude is told the bar is on screen only while the app
  really draws it, and a small log helps find out why a band went missing. Where a point has one part alone and its job has several steps, the opened beat shows those steps, and the time
  left is the same on the list, the point and the track.
- **PulseWise Go:** notifications show every beat in its own place as a row of squares, plain or in colour (Settings, "Beats shown in"), and name the ones
  that were just done. Turning notifications on or changing them no longer fails with "That didn't work" when several things are asked at once or
  another program takes the whole processor, and a newer page always reaches the phone. On an iPhone the top bar is clear of the status bar.
  "Nudge all" below a computer's list nudges every chat that works there; so does the new hand beside the bell when you slide a computer. A line at the
  bottom says what a button did, and on which computer.
- **PulseWise Live 0.9.6 (Windows, in Zoke's setup pack):** the pill stays on the taskbar while the Start menu or the menu of its button is open.

## 2026-12-28 · PulseWise Go: one line on a small phone

- **PulseWise Go:** on a small phone the logo and the computer's name now get smaller together, so the top bar stays on one line. A very long name is
  cut, and "Live" stays in sight.

## 2026-12-28 · PulseWise Go: your pulses on your phone

- **PulseWise Go (new, optional):** a page your own computer shows on your phone, with every working chat, its beats and its time left, and which one
  needs you. Scan a code and it is there: on your Wi-Fi as it is, and away from home, with notifications, through a Tailscale account of your own.
  On Android a live progress bar can stand on the lock screen, and there is an app for it. How to get it: `apps/pulsewise-go/README.md`.
- **PulseWise:** each chat's progress file now also says what an opened beat holds (its parts with their counts, when it began and ended), which PulseWise
  Go shows. The bar itself is as it was.
- **PulseWise Live:** its menu has "Open PulseWise Go" with the code, where PulseWise Go is installed: on Windows from 0.9.5, in Zoke's setup pack.
  The Mac's code here has it too; the finished Mac app is still 0.9.4 without it, so on a Mac open PulseWise Go from Applications.

## 2026-12-27 · MarkRoom: N plays at 2×

- **MarkRoom:** N is 2× only while the video plays. Pausing, or N again, goes back to the speed before; N on a paused video plays it at 2×. A 2×
  picked in the speed menu stays.

## 2026-12-27 · MarkRoom: shortcuts you can change

- **MarkRoom:** ask Claude in the chat for the keyboard shortcuts you want, for example "make Z and X move one frame back and forward". Your keys
  stay through updates, the buttons' hints show them, and a key that already does something else is never taken over quietly. A board you
  already have gets them when it is next refreshed.
- The shortcuts are not under the licence: a new section 9 says so, for MarkRoom only.
- Fit is 0 again. If you'd rather keep Shift + /, ask Claude for it.

## 2026-12-26 (j) · Spine: three fact checks

- **Safer wording:** for a fact the sources can't confirm, Spine offers a line you can stand behind.
- **Facts that age:** the claim list marks what can be right today and wrong in a year, research asks for each source's date, and Spine offers wording
  that stays true.
- **"Well, actually":** a new check, on long videos and Shorts, for lines a viewer could correct: overstated, sums that don't add up, a missing condition.
- A page you already have stays as it is until you ask Claude to update it; your scripts stay in it.

## 2026-12-26 (i) · PulseWise Live 0.9.4 for the Mac

- **PulseWise Live:** 0.9.4 is built and checked on a Mac, and the finished app is in `apps/pulsewise-live/Releases`. A click on the very top line
  of the screen opens the list again after it was tucked away. With the menu bar and the Dock hidden, a zoomed window leaves the pill in its place.
- Its test groups no longer share one settings store, so a test no longer fails at random.

## 2026-12-26 (h) · PulseWise Live: the Mac app's code

- **PulseWise Live:** the code of its Mac app is here now, in `apps/pulsewise-live`, with how it is built and checked. Installing it works as before.

## 2026-12-26 (g) · PulseWise: the % beside the bar

- **PulseWise:** when there is no time left to show, the % stands beside the bar, at its right end. With one, both stay in the row over it.
  A finished list says how long it took, and no beat moves when you open one or when Claude's turn ends.

## 2026-12-26 (f) · RollCall and Spine join the tools

- **RollCall:** new here. A shoot planner: plan the shots on a computer, run the day from an iPad or a phone.
- **Spine:** new here. A script studio: from a topic to a checked script, for long videos, Shorts and reels.
- Both install like the other tools. Ask Claude for one by name and it sets up your own private page.
- Both start empty. To look around first, ask Claude "Show me the RollCall sample" or "Show me the Spine sample".

## 2026-12-26 (e) · The logos' font file is out

- **Folio, PulseWise and MarkRoom:** the font of the tools' names (Bespoke Sans) no longer ships, as its licence asks. MarkRoom's name is now
  a drawn shape, as the other two's already were. Everything looks the same.

## 2026-12-26 (d) · Folio: Claude remembers what you said after a fold; secrets stay hidden

- **Folio:** a fold is no longer lost to a picture. When the newest work held a picture, Claude Code turned Folio's fold down and summed
  the whole chat up itself, newest work and all, without a word. Pictures now leave a short note in their place, and if a fold is ever
  turned down again, the chat stays whole, the record goes back to before it, and Folio tries again after a later reply.
- **Folio:** what you asked for in one piece of work ("never cut long lines") stays in front of Claude after a fold, for as long as that
  work goes on, not only what you asked for every time. A long task is named by what it is about now.
- **Folio's recall:** it finds more of what was said, in other forms of a word and in any alphabet, says when something never came up in
  the chat, and says which newer chunks speak of the same. The rest of a message shown in part can be asked for.
- **Folio's to-dos:** one that later work finished is closed, by the words that show it; one asked for again since stays open.
- **Folio:** recall never shows a password, key, code, token or card number again: it says one stood there, and Claude asks you if it needs
  it. Email addresses and phone numbers come back as before. More forms of a secret are recognised (in JSON, in settings files, inside a web address, a card with its date), and
  ordinary program text is no longer taken for one. Secrets in the list of commands a chunk ran are hidden too, older ones included.
- **Folio:** its files are safer: one it can't read for a moment (another program holds it) is never written over, a chunk too big
  for one file no longer stops the rest of the chat from being saved, and a chat's fork never comes back into it.
- **FolioPack:** a file unticked after a pack that failed never goes into the next one. "Whole project" lists files however deep they sit,
  and says so when a project is too big to list whole. A pack's name is cleaned of what Windows or a Mac can't take in a file name. Opening a pack never writes
  over a file whose name only spells an accent another way, and names the files on its list that never arrived. Projects named in another
  alphabet each keep their own folder structure, and pack on Windows too.

## 2026-12-26 (c) · PulseWise: a truer time left, odd moments put right

- **PulseWise:** the time left follows the pace the list really goes at. Checked all through
  lists it wasn't tuned on, it was within half to double of the real time in 62% of the looks, up from 39%, and it no longer says
  "over the estimate" with work still to do.
- **PulseWise:** points that are mostly a machine's, an agent's or another chat's work are corrected by how such work turned out, and
  minutes beyond the longest list on record are not corrected at all.
- **PulseWise:** jobs and lists in odd moments: after `/clear` the bar follows the new conversation; jobs that finish together no longer
  wipe each other's kept times; two chats finishing at once both reach the time log; after a sleep, running jobs aren't marked stopped;
  a stopped timer leaves no ghost work; two points with one name keep their own counts.
- **PulseWise:** after a click in its panel, scrolling no longer snaps to the bottom or shakes in place.
- **PulseWise:** the % and time left stand in the row over the bar, a beat open or not. An update shows
  in open chats at once, in finished ones too. The fold arrow and the × sit in the middle of their highlight, one above the other.
- **PulseWise on Windows:** a background PowerShell command shows once, `progress.py run -- npx …` starts, and files read by their name.
- **PulseWise:** its helper is three files now (`progress.py` still the one to call).

## 2026-12-26 (b) · MarkRoom: a line that says a Send went, small windows, odd frame rates, whole saved copies

- **MarkRoom:** in a short window (a laptop's) a video tab's notes panel no longer runs past the bottom: it scrolls by itself, with Send
  always in view and the box a note is written in pinned at its top. The header no longer makes a narrow window slide sideways. Below 1000 px its tools show icons only.
- **MarkRoom:** a video at 23.976 or 29.97 frames a second shows proper timecodes (they read like 00:02:0.06), on the page and in the
  pictures Claude makes of the notes.
- **MarkRoom:** a saved copy keeps Claude's replies on whole-file notes, and the pictures and videos attached to notes (`--assets`).
- **MarkRoom:** a line under Send notes to Claude stays and says when the last Send went, with how many notes, or that it wasn't sent.
- **MarkRoom:** files added to a board in more than one go are all listed for its next publish, not only the last ones added.
- **MarkRoom:** two chats on one board: the skill says how the second one checks the page before it publishes, and how both answer one
  Send with the claude-artifacts server. Trial boards in the temp folder are no longer offered.
- **MarkRoom:** its page's code is split by area (`assets/board/`, with a MAP.md that says which file holds what). The page that comes out
  is the same.

## 2026-12-26 · Folio folds however long a chat gets; PulseWise's Nudge renews the time left

- **Folio:** a very long chat (about 400 chunks and more) could stop being saved and folded without a word: its record outgrew what the app
  takes as one value. The record now stays in Folio's own files and memory, so its length no longer matters; a chat that had stopped
  catches up by itself. When a save does fail, the panel says so. The panel also draws much faster in a long chat.
- **PulseWise:** a press on Nudge renews the time left with the counts, for the whole list and each open point, on a list Claude
  never estimated too. In a long chat it waits up to two minutes for the answer.

## 2026-12-24 (c) · MarkRoom: long videos go on a board faster

- **MarkRoom:** a long video goes on a board after one encode instead of up to four: a few seconds of it show which quality
  fits the size limit. The skill gives the exact shape for answering many notes in one call.

## 2026-12-24 (b) · PulseWise: scrolls after a click; both tools in smaller files

- **PulseWise:** after a click inside the band, it scrolls again instead of snapping back to its top. The desktop app
  empties a clicked band for a moment at every redraw, and each wheel step asks for one; the band now holds an empty frame
  that makes the app change it in place. The earlier try, which held the band still while the wheel moved, is gone.
- **PulseWise:** the time left goes by what was measured. A list Claude estimated keeps that estimate until a job has
  really timed its own remaining work; one kind of work never times another, and the estimate's reply names the figure
  the bar shows. A job once read 7 h 43 min left and finished 12 minutes later.
- **PulseWise's helper:** a step's name with a comma in it stays whole (`--step "<name>"`, or joined again after `--steps`),
  a step added along the way no longer marks the steps ahead as done, and a step started again counts only the time it ran.
- **PulseWise and Folio:** their long code files are split by area, each with a MAP.md that says which file holds what.
  Nothing else about them changes.

## 2026-12-24 · Folio: folds a little before the ceiling, and its history goes by topic

- **Folio:** in Automatic, a fold now comes up to 50k early: at the end of a reply that leaves the chat that close to the
  ceiling. A fold runs only between replies, so a long reply that started just under the ceiling used to run far past it.
  A small ceiling folds less early, the waits between folds are as before, and Watch still never folds by itself.
- **Folio:** after a fold, every rule the chat has set stays in view, not only the newest 25. Decisions, terms, files and
  values are those of the topics worked on last, a short side job keeping the work it came out of; every other topic is one
  line that says how much it holds. Recall lists them by topic, terms too.

## 2026-12-23 (b) · PulseWise: truer times, shorter notes

- **PulseWise:** a list cut short after it was estimated no longer counts as finished very fast, which had made the next
  lists' times read too low.
- **PulseWise:** its note about a long command is one short line, as Claude Code now sends its own.
- **PulseWise:** names for points and parts are asked for at about 22 characters (32 still fit), so fewer run over.
- **MarkRoom:** one rule its skill said twice is said once.

## 2026-12-23 · Folio: packs say what is new, no blue dot after a fold; PulseWise: better estimates

- **Folio:** every FolioPack now says what is new since the last one: the packs before it, then new chunks, rules,
  decisions and to-dos, and files new, changed and removed, by folder. The form shows when the project was last packed,
  and a second pack on one day takes a number.
- **Folio:** a pack opened where an older one is works as an update. New chunks come in, changed ones, tasks and to-dos
  are brought up to date, and untouched files are replaced. A file changed on that computer stays, with the new one
  beside it; removed files are listed and asked about, never deleted.
- **Folio:** in the desktop app, a fold no longer leaves the blue unread dot on a chat that was read before it. A
  reply's own dot stays.
- **Folio:** on Windows, project files with accents or another alphabet in their names now go into the zips, and Claude is told how to unpack them.
- **PulseWise:** estimates learn from the plan: one sent after a list's points changed is corrected and logged like the
  first. Corrections go by this chat's own past lists, then the project's, then all, recent ones counting more, and the
  bar starts at the figure Claude is given to quote.
- **PulseWise:** each chat's title, last opening and archived state come from its newest record when several Claude
  accounts are used on one computer.
- **PulseWise:** Nudge can be pressed from outside a chat (by PulseWise Live, its optional companion app), through a note
  in `~/.claude/progress/nudges/`.

## 2026-12-22 (e) · MarkRoom: Fit is Shift + /

- **MarkRoom:** the Fit button's shortcut is now Shift + / instead of 0. Boards already made get it when they are next refreshed.

## 2026-12-22 (d) · PulseWise: Nudge writes nothing in the chat

- **PulseWise:** a press on Nudge no longer sends a message or makes Claude reply. With Claude idle, it is asked over a
  copy of the conversation where the list stands ("Checking…" on the button) and the bar takes the answer. While Claude
  works, the reminder goes with the answer to its next tool call.

## 2026-12-22 (c) · PulseWise: no bar left "waiting" over a forgotten last count

- **PulseWise:** when Claude wraps up with a count still short, it is told to send the last count at once if the work is
  finished, and the point is ticked as the turn ends. If it sends none and asked the person nothing, the list leaves the
  bar at its last count instead of showing "waiting"; it is back when Claude works on it again. A list wrapped up with a
  question stays, waiting for the reply, as before.

## 2026-12-22 (b) · Ready for Opus 5.6 and Sonnet 5.6; fewer reminders; MarkRoom's skill loads less

- **Folio:** a chat in Automatic that changes models gets the million-token window on the new model after its next reply.
  Opus 5.6 and Sonnet 5.6 have their own prices, and the short names "opus" and "sonnet" mean them.
- **PulseWise:** estimates are corrected by the current model's own past lists once there are enough of them. Claude is
  reminded less: the side-by-side rule is given once per conversation, an estimate or heading is asked for only when it
  wasn't sent, the small model's plan is read out only when a point still lacks its count, and calls sent together
  count as one towards a reminder.
- **MarkRoom:** the skill's main file is less than half its old size. Publishing, shared boards, the reviewer's guide, the
  data formats and upkeep are in `references/`, read when needed. The board itself is unchanged.

## 2026-12-22 · PulseWise: no bar left open after a refused tick; estimates on steps not started

- **PulseWise:** a step Claude ticks done without having marked it started is refused as before, but when the turn
  ends it is ticked, so a list never stays open (and showing in every chat's panel) over a step that was already done.
  An opened step that hasn't started shows its estimate ("0% · estimate 8 min") instead of a time counting down.

## 2026-12-18 · Clean-up of all three tools; videos in MarkRoom notes

- **MarkRoom:** videos (MP4, MOV, WebM, up to 20 MB) can be pasted or dropped into notes like pictures, with a
  play-icon thumbnail and playback in the large view. Copy all notes says "Whole video:" for a video's whole-file note
  and includes whole-file notes that hold only attachments. Clearing a text mark's words removes only that mark, as
  Delete does. The "Show on the image" cue is one short swell, or a still ring with reduced motion. A removed live round
  no longer opens from its waiting notice; author names are fetched once instead of on every keystroke; help text and
  docs match the current header; the README says the fonts are inside the page; a first test suite.
- **PulseWise:** a reload no longer leaves the scroll hold stuck; other chats' time left holds still while the band
  scrolls; a part named with a code in it can be removed; old-version fallbacks, duplicate code and stale comments
  removed; a slow test sped up.
- **Folio:** keep-warm check-ins and fold notes that answer late are logged and counted in Folio's own cost; one
  session's saving notes no longer reach the next; duplicate helpers joined and stale comments fixed; the settings-replay
  tool takes its numbers from the chat it replays or a --needs file instead of built-in study figures; the README
  covers small windows, keeping the cache warm, Suggestions and keepWarm.

## 2026-12-16 (f) · PulseWise: a failed or stale job never pins a later list

- **PulseWise:** a job counts only on its own chat's bar and its own list. A new list starts clean: an ended job of an
  earlier list never shows on it, even when its file is written again later, and a job of an earlier list that is
  still running joins a point only by its name, never by its number. A failed job shows as failed only while its own
  list is current; one of an earlier list leaves the bar when it ends.
- **PulseWise:** a point renamed in place drops the ended work done under its old name.
- **PulseWise:** a script whose heartbeat has stopped, while the process list can't be read, ends as stopped after
  2 minutes instead of keeping its point running.
- **PulseWise:** a follow-up message that names no points keeps all the points an agent was handed, not only its first.

## 2026-12-16 (e) · PulseWise: a done point shows done; only live pulses under Other pulses; steady scroll

- **PulseWise:** a point ticked done whose own job has ended shows done even while the agent that did it (one doing
  several points, named after the first) works on its later points: the agent moves on to its next open point.
- **PulseWise:** "Other pulses" lists only chats with a point open or work running. An empty or finished pulse no
  longer shows; one stopped with points open stays until you open it.
- **PulseWise:** scrolling the bar with the wheel works after a click inside it: while the wheel turns, the bar holds
  still, and it catches up once the wheel rests.

## 2026-12-16 (d)

- **PulseWise:** an agent handed points by number is refused while any of them has no parts laid out, naming them, so its job's steps always have parts to fill.

## 2026-12-16 (c) · PulseWise: an agent's job follows its changed work; a new point starts clean

- **PulseWise:** when a follow-up message or a renamed or re-planned point changes an agent's work, the agent is told
  how to restart its progress job for the work as it now is; the restart takes the old job's place on the bar, so a
  step that was dropped no longer waits there.
- **PulseWise:** a point that takes another one's place in the list under a new name keeps its times and estimate but
  starts with no count or parts; parts already under way carry over only to a point of the same name.

## 2026-12-16 (b) · PulseWise: Nudge reaches Claude at once; the time left matches what Claude says

- **PulseWise:** Nudge reaches Claude at once. While Claude works, the reminder arrives at its next tool round; while
  it is idle (background work may still run), the press starts a turn by itself, marked as PulseWise's message, not
  yours. Claude answers the Nudge first, then carries on. One press asks once.
- **PulseWise:** a refreshed estimate shows on the bar exactly as Claude gives it, no longer corrected by past
  estimates, and the estimate tool's reply names the figure the bar shows so Claude tells you that same figure.
- **PulseWise:** an agent's progress lines name the parts already listed for its point, so its job's steps fill them;
  a running job that fills none of its point's listed parts is pointed out to Claude once.

## 2026-12-16 · MarkRoom: no empty strip at the top of full screen on a Mac

- **MarkRoom:** full screen on a Mac no longer pushes the header down; it starts at the very top, as on other systems.

## 2026-12-15 (b)

- **PulseWise:** when a point is ticked while parts listed under it are still short and no job filled them, Claude is told which, so a finished point isn't left over empty parts.

## 2026-12-15 · PulseWise: the list survives a restart; the turn's end spares points never started (number unchanged)

- **PulseWise:** the task list, its counts, times and estimate are kept with the conversation, so the bar still has
  them after the app restarts, a chat is resumed or the chat is compacted. Where no list was kept, Claude's counts and
  list moves get one plain line asking it to send the whole list again.
- **PulseWise:** the end of Claude's turn (wrap_up, or a turn ending without it) never ticks a point that never
  started: it stays open, waiting. A point whose count of Claude's own is still short stays open too, shown as waiting
  for the person's reply (or stopped), with no time left counting down; only a job, agent or command keeps a point
  running in the background between turns. The reply to wrap_up says which points stayed open and why.

## 2026-12-12 · PulseWise: no time left guessed from one quick step (number unchanged)

- **PulseWise:** a job whose steps carry no sizes no longer stretches one quick finished step into a long time left
  (one short step, then a long one, could read 40 minutes left). Once the running step has run three times as long as
  the finished steps' average, the job shows its % alone and the list's time left falls back to Claude's estimate.
  Evenly run steps, sized steps and item counts tell their time left as before.

## 2026-12-12 · PulseWise: an opened point over its estimate, parts weighed by their minutes (number unchanged)

- **PulseWise:** an opened point whose own estimate is used up reads "over the estimate" beside its %, as the pulse
  does for the whole list, instead of "under 1 min left" and then nothing.
- **PulseWise:** Claude can give each part of a point its minutes (`min` in the count tool's parts). The point's % and
  its close-up then weigh each part by them, and a part without minutes counts as the average of the others; with none
  given, parts weigh as before. Lists saved earlier keep working. Claude's instructions ask for the minutes.

## 2026-12-12 · PulseWise: ticks one at a time, enforced (number unchanged)

- **PulseWise:** a task list update that ticks a point done straight from "not started" is refused when that point
  never ran (never in progress, no count with pieces done, no job or agent on it), alone or in a batch. Claude is told
  to mark it in progress with its count first, or to drop a point that was skipped; the list stays as it was. Points
  that did run still tick as before, several at once too, and the end-of-turn tick, `advance`, a new list and a list
  laid out again are unchanged.
- **PulseWise:** Claude's instructions say so, beside "tick it as it really finishes, one at a time".

## 2026-12-12 · MarkRoom: playback speed, N for 2× (number unchanged)

- **MarkRoom:** a video tab's control bar has a playback speed menu beside the timecode: 0.25×, 0.5×, 1×, 1.5× and 2×.
  It shows the current speed, the sound keeps its pitch, and the speed stays when another video tab or version opens.
- **MarkRoom:** N switches a video to 2× and back to the speed it had before (1× at first). It works on read-only
  boards too and changes nothing in the notes; typed into a note box, N is just a letter.

## 2026-12-12 · PulseWise: quieter hover notes (number unchanged)

- **PulseWise:** hovering the time left at the pulse's right end shows only its note, with no highlight box round the %
  and time left (nothing happens on a press there). The same goes for the parts of an opened beat's close-up.
- **PulseWise:** the time left's note is shorter, so it shows whole inside the window ("Claude said 8 min; estimates
  run long: 2.1 min").
- **PulseWise:** the note beside the fold chevron is as tall as the chevron's button, so the two line up top and bottom.

## 2026-12-12 · PulseWise: one time-left wording, an opened point's time left, a note on where it comes from (number unchanged)

- **PulseWise:** a time left reads the same everywhere: "6 min left", "1 h 05 min left", "under 1 min left" (it was
  "about 6 min" on the pulse and "6m left" or "30s left" on a job's row).
- **PulseWise:** an opened point's readout shows its own time left beside its % (its running work's, or what is left
  of Claude's estimate for it), where before the time left went away once a point was opened.
- **PulseWise:** hovering the time left at the pulse's right end says where it comes from: the running work's own
  counts, or Claude's latest estimate (a refresh's too) and how much past estimates corrected it ("Claude said 8 min;
  its past estimates ran long, so this counts 2.1 min").
- **PulseWise:** "about 4 steps left" is gone: a count of steps says nothing of time, so only the % shows there.

## 2026-12-12 · Folio: Suggestions to cut what every message reads, with Do it (number unchanged)

- **Folio:** the panel's Suggestions now also lists ways to cut the part every message reads again, each with what it
  saves a message: tools loaded in every chat that this chat hasn't used, long CLAUDE.md lines whose house note already
  holds the detail, and (as suggestions only) the memory index and the skills list. Opening a row shows exactly what
  would change: the file or setting, and each line before and after. Nothing changes until **Do it** is pressed; Folio
  then keeps a backup of the file, says in a toast what changed, and offers **Undo** on the row. Tools Claude Code loads
  itself go on the settings' blocked-server list; tools the Claude app adds say where to switch them instead, with no
  button (the browser pane's: the app's Settings > Code). A shortened line keeps its rule and points to its note, and
  is offered only when the note holds the rest. Folio never removes a skill, never reads or changes locked notes, and
  rows it can't act on have **Got it** to put them away.

## 2026-12-12 · PulseWise: the band scrolls after a click; "Listed below" waits its turn (number unchanged)

- **PulseWise:** after a click on the band in the desktop app, the wheel over it jittered and never scrolled: the click
  left the band's focus ring on the button clicked, the app keeps a focused element in view, and the band is drawn again
  every second or so while work runs, so each wheel move was put back. Where no terminal draws the band (its buttons
  are pointer-only there), a click no longer leaves the ring on them, and the wheel scrolls the band before and after a
  click. In the terminal the ring still walks the buttons with Tab and the arrows.
- **PulseWise:** in an opened beat, "Listed below" (the part standing for the sub-tasks listed under the bar) goes
  last while nothing of its sub-tasks is done yet, after the work under way; once a piece is done it keeps its place.

## 2026-12-12 · Folio: small-window mode (number unchanged)

- **Folio:** on a model window of 200k or less (as Folio measures it), Folio picks the setting itself: the Lean,
  Balanced, Light and Custom buttons and the Custom slider give way to one line, "Small window: Folio picks the best
  setting". A fold starts once the work since the last one reaches the size where a fold pays for itself (it rewrites
  the cache once, then every request reads less; worked out from the chat's own growth per request and the model's
  prices), and never later than two requests' growth before Claude Code would compact; every fold goes deep to the
  newest work (10k on 200k). Back after an hour away, Folio folds whenever there is work past that newest part (larger
  windows still wait for 50k of it). Folio's own part (its brief and folded-history list) is held
  to 5% of the window (10k on 200k): older entries are shown shorter, each brief item and value on one short line;
  recall still keeps every word. The figures, the saving box and the fold list stay. Larger windows are unchanged.

## 2026-12-12 · Folio: keeps the prompt cache warm while you're away (number unchanged)

- **Folio:** the prompt cache lasts an hour after its last use, and the message after that writes the whole chat to it
  again. 55 minutes after each reply, Folio sends one tiny check-in (a copy of the chat's last request with a one-word
  ask, no tools), which reads the cache and starts its hour again; at most 3 in a row (about 3 hours away), then none
  until the next message. Never during a reply, after a fold, on a chat under 20k, or once the cache has gone cold; a
  check-in that finds it cold stops the run. Each is logged with what it read, wrote and cost, and counts in the real
  saving as Folio's own call. The cold fold waits for the cache's hour from the last check-in. A setting, "Keep the
  prompt cache warm while you're away", on by default; `/folio warm-now` sends one at once and shows what it read and
  wrote.

## 2026-12-12 · Folio: every fold goes deep, the newest keep sized to the window (number unchanged)

- **Folio:** every fold goes as deep as it can: down to what never folds (Claude Code's own part, Folio's history and
  brief, and the newest work), warm folds as well as cold ones, no longer to half the fold point. Lean, Balanced, Light
  and Custom still set where a fold starts, on the same scale; the line under them reads "Folds at 300k, down to 40k ·
  about 400k in context".
- **Folio:** the newest work kept word for word is 4% of the model's window, at least 10k and at most 40k (40k on 1M,
  16k on 400k, 10k on 200k), instead of a fixed 80k. Folio's own history and brief are not capped; they shrink as
  before. The kept-parts aim and Watch's wait before summarising stay where they were.
- **Folio:** on a smaller window each mode's fold point comes down, to the nearest 10k, so a fold starts before Claude
  Code would compact, with room left for one long reply: on 200k Folio folds first.

## 2026-12-12 · Folio: the real saving counted request by request, in plain tokens too, and each fold's payback (number unchanged)

- **Folio:** the real saving counts each request once, by its message id, across the whole record: a chat carried on
  under a new id holds copies of earlier requests, which were counted again. The comparisons without Folio now keep
  the outputs Folio shortened whole (the part cut grows them, and Claude Code alone loses it at its next compaction),
  and leave out recall's read-backs where the recalled text would still be in that comparison's context; where Claude
  Code's own compaction would have taken it, getting it back counts there as it does with Folio. Recall logs what it
  read (the call's id, when its oldest chunk was saved, the outputs it read back) in Folio's log only; older log lines
  are taken as still in context, and the script says how many. Each chat's saving is worked out again once.
- **Folio:** the saving's box has a switch at its top, Cost and Tokens: Cost shows the five priced lines as before,
  Tokens four lines in plain tokens (no prices; a cache rewrite is the same tokens, so it has no line) that add up
  exactly. Each line has a hover note on what it counts, and the box always opens on Cost. The script prints both.
- **Folio:** each fold's line in Recent activity shows what the fold cost (its cache rewrite less reading the same
  tokens) and after how many requests the drop paid it back, "cost 1.3M · paid back in 6", or "not paid back" when the
  next fold came first. Older folds are priced once from Folio's log.

## 2026-12-12 · PulseWise: a turn's end without wrap_up, "Listed below" added up, and the list's time left (number unchanged)

- **PulseWise:** in an app version with no wrap_up tool, a finished list no longer stays blue at 100% when the turn
  ends. A turn that ends normally with no wrap_up runs the same end-of-turn tick: each point in progress whose work is
  over is ticked, one whose work runs on (a job, agent or command, or a count with pieces to go) stays on the bar,
  running in the background, until that work ends. Points not started stay open, as the turn may have stopped to ask
  the person. A turn ended by a Stop, an API error or a refusal ticks nothing, and a turn with both wrap_up and its end
  ticks and logs once. Such a list goes to
  the time log as complete. Claude's guidance says so, with or without the tool.
- **PulseWise:** the "Listed below" part of an opened beat says its parts added up: "2 of 4 clips" when they all count
  one kind of piece, else the same % its fill shows (a part with no count weighs as one piece). A part partly done moves
  it, where before it counted only whole parts done.
- **PulseWise:** the pulse shows the whole list's time left beside its % from the first message, "about 6 min": Claude's
  corrected estimate less the time worked since (waits for the person left out), and no more than the open points' own
  estimates, so a point finished early takes its share off. Running work's real time left stands in wherever it can
  tell, and the total is never less than it, so the uneven-steps time left of 2026-12-07 carries on into it. Once the
  estimate is used up it reads "over the estimate" until renewed. The estimate tool takes a refresh for the current
  list (minutes still to go, for the list and each open point): it renews only the time left, is not logged as a new
  list, and the time log keeps learning from the first estimate; a 0 for a point still open means nothing is left on
  it. Nudge asks for a refresh on a list that was estimated (one never estimated is not asked, so its time log stays
  clean), and so do points added to an estimated list (a point only renamed does not ask). Other pulses get the same
  time left, in their own short form ("6m left"). A list with no estimate shows its running work's time left alone, as
  before.

## 2026-12-08 · Folio: fixes from a long chat's review (number unchanged)

- **Folio:** mending older folded chats no longer copies big transcripts at every start. A transcript is read a range at
  a time, never whole, so a chat of any size is read without running out of memory. One over what a single write takes
  (4 MiB) is never backed up or written: it is read once and recorded in `relinked.json` by its size and time, with the
  rows it would need, and not read again until it changes. A backup is made only just before a write, and each chat
  keeps one backup, `~/.claude/folio/relink-backups/<chat>.jsonl`, in place of one per day. A failed read or write is
  recorded the same way, so the same file is never tried again. Backups already in dated folders stay as they are.
- **Folio:** a fold on a cold cache (an hour or more idle, when the next request writes the whole cache again anyway)
  folds deep: down to what no fold takes (Claude Code's own part, the brief and folded history, and the newest ~80k of
  work), not only to the floor, and parts may fold there with no strip first. The cold fold now runs once the context
  is 50k over that point. Warm folds at the ceiling are unchanged. The fold's log line names the deep point (`deepTo`).
- **Folio:** size estimates count pictures, at about width × height / 750 tokens each (the long edge scaled to 1568 px
  first), read from the tool's record (a Read of an image) or from the image's own header (PNG, GIF, JPEG, WebP), else
  about 1,500; a prompt's pasted images ("[Image #1]") count too. A fold's plan counts the pictures it drops from the
  results it keeps (every kept message of results is rebuilt as text), so the planned saving matches what it frees.
- **Folio:** the brief no longer only grows. After each part, an open value given again under its name keeps only its
  newest; a done task's open and parked items close with it (unless a later part worked on them); and items something
  newer replaced leave the ledger (each part's card keeps its own words). The ledger log line counts what left.
- **Folio:** each log line is written once. A field can no longer stand over the line's own time, chat or kind (pack
  scan stages logged `"at":"start"`, which made identical lines; the map line's field is now `from`, the relink lines'
  chat is `of`), and "Claude Code's auto-compact window left as it is" is written once a day per reason, not at every
  start.
- **Folio:** the panel is no longer cut on big chats. It measured its drawing by the whole tree (structure and picture
  sources included), and shortened it past 90,000 characters; the app's bound counts only the texts a drawing shows
  (words, button labels, picture alts, a region's props). The panel now counts those, as the app does: a long chat's
  panel with a chunk's whole outline open comes to under 10,000 characters of text in the tests, where the old count
  read over 90,000 and cut it. Past the bound it still shortens as before; a whole tree past a million characters does too.
- **Folio:** the panel is drawn afresh only when something it shows moved. A write that changes nothing on it (a
  request counted, Claude's fold note, a word in the map) hands back the drawing made last, so the 2 to 4 redraws a
  second while Folio works cost next to nothing. FolioPack, while open or looking through the project, is always drawn
  afresh. Each draw reads its values once instead of in several places.
- **Folio:** the panel shows the re-reads figure beside "saved so far": the tokens not read again because of the folds,
  each fold's real drop times the requests from the first one after it until the next fold (the last fold's until
  now), captioned "not re-read", with the hover note "Each fold's drop × the requests until the next". The footer
  keeps its saved figure alone. Each fold's drop is kept with the chat from its first measured result (`foldDrops`), so
  a chat folded before this version shows the figure from its next fold on.
- **Folio:** a done task no longer closes the follow-ups it leaves for the person. When the brief is tidied, an open or
  parked item that names the person (the name in `~/.claude/house-private/me.json`, when there is one) or is addressed
  to them ("the person / the user / you" to test, check, decide, pick …; "ask the user …"; "your decision") stays as it
  is. With no `me.json`, only the wording finds one; no name is written in Folio's code.
- **Folio:** the mend's old chat backups are offered to the person for the Recycle Bin / Trash once nothing in them can
  be lost: when the chat's live transcript still starts with every byte of the backup, or when it starts with the backup
  as the mend wrote it and a week has passed since a check first found it so. Any other backup stays and is logged once
  (`backup-kept`). Checked at a start, once a day at most (`~/.claude/folio/backups-checked.json`): sizes first, then the
  two files read side by side a range at a time, never whole; an unchanged backup already judged isn't read again. Folio
  moves nothing by itself: a note with the person's next prompt has Claude ask them, saying how many backups, how much
  space, and that each chat still holds every byte; on their yes Claude calls Folio's new `bin_backups` tool, which moves
  exactly that set (each only if unchanged since the check and its chat's transcript is still there). A set is asked
  about at most once a day; a no isn't asked again until the set grows. The dated folders of older Folios are covered
  too, and a dated folder left empty is removed. Never a hard delete: on Windows a file goes only where that drive's
  bin keeps files (not set to delete at once, no policy against it) and is well within its size (Windows would delete a
  file too big for the bin outright); otherwise it stays where it is.
- **Folio:** Automatic's warm fold at the ceiling now folds as deep as the cold fold: down to what never folds (Claude
  Code's own part, the brief and folded history) and the newest ~80k, not only to the floor, so each fold's cache write
  buys a longer stretch before the next. It folds only chunks already summarised (the summaries every closed chunk gets
  anyway), so it starts no summary of its own; where summaries aren't ready it folds as deep as the ready ones allow.
- **Folio:** pictures stay in the newest work. A fold keeps the image blocks of the results it keeps in the newest ~80k
  (`KEEP_RECENT`), as the model read them (read from the conversation in the API's form, so a picture kept by an earlier
  fold is kept again); older kept results still go back as text with the note. The plan's `pictureSaves` counts only
  those older pictures, and a result whose pictures were in a tool's blocks or an MCP result now gets the note too
  (before, only a Read's image did).
- **Folio:** the line under the strategies now says what the whole context comes to when a fold starts, after the
  strategy's own number: "Folds at 500k, down to 250k · about 680k in context". It is the setting with what never folds
  on top (Claude Code's own part, the brief and folded history, the newest kept work), as the fold check measures it,
  to the nearest 10k. It shows once the chat's context has been measured; before that, what never folds is only a guess,
  so the line stays as it was. Custom keeps its meaning and its slider stops.
- **Folio:** the re-reads figure covers a chat's whole history, not only the folds since this version. Once per chat,
  at its next request, Folio reads its own log for that chat (`~/.claude/folio/log/<day>/<chat>.jsonl`; the fold,
  fold-result and measure lines only, never the transcript): each fold's freed tokens, and its place from the next
  fold's count of requests since it, the last fold placed at the chat's own count. Folds already measured are kept as
  they are and the logged ones before them go in front. A gap in the log costs only what it can't place; a chat with
  nothing logged keeps the figure hidden. The chat is marked (`rereadsBackfilled`) so this runs once.
- The panel shows Folio's real saving beside "saved so far": what the chat would have cost without Folio (Claude Code's own compaction at 96.5% of the window, a ~20k summary, its cache rewritten; the same cold returns) less what it really cost (every request's input, cache reads and writes, output, and Folio's own light-model calls), in uncached input tokens' worth. A loss shows as it is. Its hover note: "Cost without Folio, less the real cost · <re-reads> not re-read"; the re-reads figure no longer has a box of its own. The footer is unchanged.
- The model lives in hooks/saving.ts (no runtime imports); measure.ts moves it at every request; rereads.ts works it out once per chat from the transcript (streamed a range at a time through relink's linesOf) and Folio's log, and keeps `saving` and `savingBackfilled` in the chat's index.
- New tools/real-saving.mjs: `node real-saving.mjs <transcript.jsonl> [--log <folio log dir>] [--window <tokens>] [--json]` prints the real cost, the other way's cost, the saving, and the requests, folds, compactions and cold returns behind it, using the panel's own code (Node 22.18+, or older Node 22 with type stripping turned on by itself).
- Tests: tests/real-saving.test.tsx (the model on a made-up chat, the transcript replay, streaming, the once-per-chat backfill, the panel's text and hover); panel-light and panel-decisions updated for the re-reads figure moving into the hover note.
- "Open tasks" are "To-dos" wherever Folio shows or writes them: the panel's box ("To-dos · N"), the brief in the history block, the fold note's question, Haiku's summary rules, FolioPack's brief.md and its line, recall's listings, README and comments. Ids (O548) and stored keys (`openTasks`, ledger kind `task`, the `open-tasks` section key) are unchanged. Tasks (T1, T2…) keep their name.
- recall: new kind "todo" lists the brief's to-dos; kind "task" still lists the chat's tasks and then the to-dos. The history block's recall lines say so (map version 4, so an older map is built again at its next fold).
- Browse all tasks: each task row shows its fold state beside its status ("folded", "12 of 20 folded", "not folded yet"), on its one line. Opening a task hides the other tasks, with "← Back to all N tasks" under it (less to draw).
- Empty chunks (no words and no tool input in their original: a compaction's own marks) are left out of the panel's task lists, a task's chunk count and runs (a run goes on over their numbers), the history block's task lines, headings and state now, the fold note's list, and recall's task listing and task cards. Their numbers stay used and recall still reads them by number. A new chunk is marked when its original is written (`isEmpty`); a chat saved before is checked once from the originals of its small chunks (`emptiesChecked`).
- Folio's own model calls are counted from their real usage: every light-model call (summaries, outlines, digests, recall answers, FolioPack's sorting) logs its real input and output tokens, cache reads and writes, and the model that answered on its `haiku` log line, and goes into the real saving from them (characters at 4 a token only where a reply gives no usage); FolioPack's sorting stays out of the chat's saving. The fold note (a fork on the main model) logs its tokens on its `fold-note` line and is counted too, priced as a request of the chat; the history replay reads both back.
- The real saving is priced per model from the current price list: each request of the chat at the rates of the model that answered it (a chat can switch models; an unknown one at Opus 5.5's, and the script says so), cache reads at the model's own read price (0.1 of input where none is stated), cache writes at 1.25 (5 minutes) or 2 (1 hour) times input; Folio's light calls at the answering model's rates (Haiku 5.5 when none is named, its dearer tier past 100k tokens in). The panel's figure stays in tokens' worth at the chat's model's full input price; a saving kept in the older way of counting is worked out again once from the chat's history.
- The real saving's hover note names Folio's own cost: "Cost without Folio, less the real cost · Folio's own 150k · 1.3M not re-read". The script (tools/real-saving.mjs) prints Folio's own cost, dollars beside each figure, and the price basis (each model with its requests or calls and its rates).
- The footer reads "Folio · ↓6.3M" (a down arrow and the number, no word). A Button's label takes only text, so the arrow is the ↓ character.
- Folio: the real saving no longer drops the requests and Folio calls made while it is first worked out from a long
  chat's history; they are added on top once the history is read.
- Folio: when the person says no to binning old chat backups and Folio can't save that answer, Claude is no longer told
  the backups couldn't be moved; the answer stands ("Kept").

## 2026-12-08 · PulseWise: every point's parts with the list, still beats until their work runs (number unchanged)

- **PulseWise:** Claude is asked to lay out every point's parts when it writes a task list, not as each point starts,
  so the bar shows the whole plan sized from the first message. The same words are in what Claude reads at the start,
  the count and estimate tools, the small model that lays out a new list (now parts or a count for every point it can)
  and the Nudge. A new list of four or more points whose points not yet started still have no parts a call or two in
  gets one note asking for them. Parts found later are still added as before.
- **PulseWise:** each part is sized in the real pieces it finishes one by one (edits, checks, screens, functions), in
  whatever unit fits it, never "1 file" for a file that takes many edits. Lists and bars under a beat are unchanged.
- **PulseWise:** a beat moves only while its point's work runs: in progress on the list, begun before the list says so,
  or a job or agent for it running. Parts laid out for a point not started yet leave its beat still; a done point never
  moves.
- **PulseWise:** a point laid out ahead says its size beside "not started" (for example "not started · 0 / 5 edits").
- **PulseWise:** background work no longer joins a point not yet started just because it was marked as having no count;
  it joins the point in progress.

## 2026-12-07 · MarkRoom and PulseWise: a clean-up (number unchanged)

- **MarkRoom:** while E is held, an Undo or Delete of an earlier mark of the same note no longer hides the mark drawn
  during the hold or brings back one drawn before it. Hiding marks is now one state (shown, hidden, E held, E held
  while hidden), and the marks drawn during a hold carry it with them instead of a place in the note.
- **MarkRoom:** the tab row's cue redraws once per frame while the row scrolls, looks its pieces up once, and works out
  the scroll bar's thumb in one place; a resize redraws it once. A repeated style line removed; the E key's line in
  SKILL.md wrapped like the rest.
- **PulseWise:** click areas and the Done and Other pulses press areas count one no-break space at one width, and the
  press area's width comes from the pill's own width (the same widths as before). The pill keeps its own press as a
  fallback; its comments describe the layers as they are.

## 2026-12-07 · Folio: Undo right after a fold reads true, and a clean-up (number unchanged)

- **Folio:** an Undo after a fold and before Claude's next request now counts the chunks back in the context reading at
  once, and no longer takes their saving off the "saved" figure (no request had added it yet), so "saved" no longer
  drifts low.
- **Folio:** a clean-up with nothing else to see: unused bar labels and a spare bar slot removed, the big figure's
  unused trailing-words option removed, the older-word rewrites gathered in one place each, stale comments fixed.

## 2026-12-07 · Folio: "chunks" again, everywhere (number unchanged)

- **Folio:** the pieces a chat is kept in are called chunks again, in every word people and Claude read: the panel,
  Recent activity, the hover notes, toasts, the recall tool and its answers ("chunk 32"), the folded history, the notes
  that stand in for stripped tool calls ("Recall chunk 41"), the fold note, FolioPack's text and the README.
- **Folio:** older chats keep working and change over by themselves. Recall takes `chunk` and still takes `part`, and
  queries such as "part 32" or "parts 31-33"; older "Recall part N" notes and folded-history lines are still read. Saved
  activity lines from the last few weeks ("Folded 3 parts") show as "chunks" without their files being rewritten, and
  a chat's folded history is written in the new word at its next fold. Saved data keeps its names.

## 2026-12-07 · Folio: a bolder meter, the modes' lines on hover, split records joined after a fold (number unchanged)

- **Folio:** the panel's top is one row, the lockup and the Watch and Automatic buttons. What each mode does is now that
  button's hover note instead of a line under them.
- **Folio:** the meter's figure is larger and heavier, with "of N to fold" and the whole context stacked beside it, and
  what Folio has saved is its own figure at the right. The bar's two marks are labelled under it ("back to N",
  "folds at N") and drawn in the text's own colour, so they show on a light theme too.
- **Folio:** a chat that moved to a new session and has folded or compacted since is still joined to its older record:
  the match also uses the first calls of the chat's own record, not only those of its live messages.

## 2026-12-07 · MarkRoom: the tab row shows its hidden tabs, and a key for Hide marks (number unchanged)

- **MarkRoom:** when the tabs run past the edge of the tab row, that edge fades out and a small chevron sits on it,
  shown only while there are more tabs that way; a click scrolls the row by about its width. A row that fits shows
  neither. The open tab is kept clear of the faded edge, and a click on a chevron leaves a note being typed in its box.
  The mouse wheel and a sideways swipe still scroll the row. A thin scroll bar under the row (shown only while the tabs
  run past its edge) shows where the row is scrolled and can be dragged; the header keeps its height.
- **MarkRoom:** holding E hides the marks while it is held, and they come back on release; a mark drawn while E is held
  stays in view, also once the board has saved it (it used to vanish when the store's copy of the note came back), and
  after E is let go; the next press hides it like any other. Shift + E switches hiding on or off like the eye button,
  and while hiding is on, starting a new mark brings every mark back and turns it off. E does nothing while a note or
  field is being typed in, key repeat is ignored, and switching to another window lets go of a held E. The eye button's
  hover box and the shortcut line under the image name the key.

## 2026-12-07 · PulseWise: uneven steps' time left, and the Other pulses chevron (number unchanged)

- **PulseWise:** a job started from a shell can size its steps: `progress.py start "Board" --steps "Encode:12,Stills:0.5"`
  gives each step a weight after its last colon (a name with a colon and no number after it stays whole), and
  `--totals "Encode:12 videos"` gives a step its items before it runs. Without them every step counts as an equal
  share, so one long first step made the time left read 1h 31m where 8 minutes were left. The helper's version is 11.
- **PulseWise:** the time left follows those sizes, and a step not started yet is drawn at the pace the finished ones
  kept. Where every step has its items from the start, the steps are weighed by them. Where nothing sizes the steps and
  the finished ones took very different times, the time left goes by the time per counted item, or reads "about N
  steps left" when there are no counts. A job file from an older helper with no weights still reads right.
- **PulseWise:** Claude's guidance and the README say to give steps that differ a lot in size their weight or item
  count at `start`.
- **PulseWise:** the Other pulses button draws the same chevron as Done (pointing right while shut, down while open)
  instead of a text arrow; one helper makes both buttons. Each button's label is now the text it draws, chevron room
  included, so a press anywhere on the drawn pill, the chevron too, is the button's, and its hover box lines up with
  it. The terminal keeps the text arrow (it draws no pictures).

## 2026-12-05 · One logo lockup in every tool (number unchanged)

- **Folio:** the panel's lockup follows the shared spec: "Folio" in Bespoke Sans ExtraBold 14 px over "by Zoke" in
  Hubot Sans 10.5 px, drawn as outlines from the fonts bundled in `images/fonts/` (each with its licence beside it), so
  it looks the same on every computer. The mark is 88% of the height from the capitals' top to the baseline of "by",
  centred on it, 8 px from the name.
- **MarkRoom:** the board header's lockup follows the same spec: the bare M (no tile) in its red, "MarkRoom" in Bespoke
  Sans ExtraBold 14 px over "by Zoke" in Hubot Sans 10.5 px. The fonts ship in `skills/markroom/assets/fonts/` with
  their licences and are embedded in each built board for the lockup only (the rest of the board keeps its font). The
  M runs from the top of the name's capitals to the baseline of "by", 8 px from the name. A board picks it up at its
  next build or `--append`.
- **MarkRoom:** one interface font: the board's text is IBM Plex Sans and its timecodes, file names and counts are
  JetBrains Mono (replacing IBM Plex Mono; the unused Newsreader is gone). Both ship in `skills/markroom/assets/fonts/`
  with their SIL OFL licences and are embedded in each built board, so a published board no longer loads Google Fonts.
- **Folio:** the big figure (how much is left to fold) stays in the system font, semibold. A font embedded in a
  picture makes the desktop draw that picture as nothing, so no Folio picture carries one.
- **PulseWise:** the credit lockup in the band's corner follows the same spec: the pulse in its blue, "PulseWise" in
  Bespoke Sans ExtraBold 14 px over "by Zoke" in Hubot Sans 10.5 px, drawn as outlines from the fonts bundled in
  `fonts/` (each with its licence beside it). The pulse runs from the top of the name's capitals to the baseline of
  "by", 8 px from the name. PulseWise draws its lockup at 0.85 of the shared size, at Zoke's request (2026-12-05): the
  whole lockup scales together (name about 12 px, "by Zoke" about 9 px, a 7 px gap), keeping the spec's proportions,
  and the button row's height follows it.
- **PulseWise:** on Windows the credit lockup is drawn at 82/90 of its Mac size: the app shows the same picture about a
  tenth larger there beside the band's text (measured on screenshots of both), so it now looks the same size on both.
- **PulseWise:** opening a beat or Other pulses is instant again. The credit lockup's outlined words were drawn at full
  precision (about 6,000 characters), and the app turns every picture into an image again on each click; they are now
  on a 0.1 px grid with relative commands (about 3,400 characters for the whole lockup), the same shapes to the eye.
- **PulseWise:** a job whose steps are the point's sub-tasks (named after them) fills each one with its step: each
  sub-task is one segment of the opened beat's bar, with its step's count, and no longer also a list under the bar
  with no numbers beside a "Listed below" segment.
- **PulseWise:** the bars draw again. A version earlier today embedded a font in every picture with text, and the
  desktop draws such a picture as nothing but its description (the bars and beat names vanished). No picture carries a
  font now: the band's text is in the system fonts, as before.
- **PulseWise:** the "Done · N" button's arrow is a drawn chevron (the band's own), pointing right while the list is
  shut and down while it is open, centred on the label, with the same room on its left as the label has on its right.

## 2026-12-04 (late) · PulseWise: each beat's name under its own beat, and an agent named for several points (number unchanged)

- **Names under their beats:** every beat's name starts under its own beat. It runs on past the beat only where no
  other name is shown, cut with "…" (or the number alone, "5.") where the next name starts. The running beat's name (or
  the opened one's) is shown whole; names under the beats it runs over are left out, their hover boxes kept. A beat too
  narrow for anything shows no name, so the name before it may run on over it.
- **An agent's title names its points:** an agent titled for several points ("Spine: points 1-5") whose brief names
  none gets one progress job per point and lands on the first, as when its brief names them; a brief that names points
  still wins. A follow-up message naming no points reads the title the same way.

## 2026-12-04 (evening) · Folio: a folder structure you change by asking Claude (number unchanged)

- **Your own structure:** ask Claude to change how Folio lays out folders. Folio's new `folder_structure` tool has
  Claude ask first whether it is for just this project or for all projects, then settle a few questions with you and
  show the proposed folders and rule in the chat. Folio checks the draft (`Work` and the tools' folders in it stay as
  they are; no empty folders) and nothing is saved until you say yes.
- **All projects or one:** for all projects it becomes the rule every chat carries; for one project, that project's
  chats carry it instead, and Claude offers to reorganise the project into it, moving files only on your yes. Folio
  itself never moves a file.
- **Reset and undo:** go back to Folio's own rule, or undo the last change. Kept in `~/.claude/folio/folders.json`;
  with nothing saved, everything works as before.

## 2026-12-04 (last) · MarkRoom, Folio and PulseWise: the header and credit tuned (numbers unchanged)

- **MarkRoom:** the save state sits beside the lockup, the zoom controls on the top row at the right and the Version list
  at the far right of the tab row; the lockup is smaller (24 px) and the top row 38 px. In full screen the strip kept for a
  Mac's menu bar shows on a Mac only, and the notes panel keeps its share of the width (about 360 px).
- **Folio:** the lockup is a little bigger, drawn from the mark's own edges, and its top is level with the Watch /
  Automatic buttons; the mode's line sits under the buttons.
- **PulseWise:** the credit lockup is 22 px and no longer makes its row taller than the buttons beside it.

## 2026-12-04 · PulseWise: one part per piece of work, the bar kept after a turn, waits off the bar, labels that only cut, its logo (number unchanged)

- **One piece of work shows once:** a helper job doing the same work as Claude's count (no count of its own yet, or a
  step counting the same total in the same unit) is the point's one part: it shows Claude's count until it counts
  itself, then its own; never a second part beside Claude's. Claude is told so when the job joins and in the count's
  reply, and the count tool says a job's count is the point's count.
- **A job that prints no count:** after 30 s of output with none, its `run` says so and Claude is told how to feed it
  (`progress.py step`). `run --count-lines "<regex>" --total N --unit <things>` counts one item per matching line.
  A `run` job now takes in an outside `step` before each write, so a fed count sticks and never goes back to null.
  The helper is version 10.
- **Counts are kept:** a list laid out again by the small model and sent back keeps its points' counts, times and work.
  A job that named its point by number (an agent's own too) keeps that point in a list written afresh, and its agent
  follows it, filling the part named like it.
- **The bar survives the turn's end:** wrap_up leaves a point open while its work runs (a job, agent or command, or a
  count with pieces to go), shown as "running in the background"; it is ticked when that work ends. Counts from jobs
  move it between turns. The count tool's and wrap_up's replies say whether the bar is on screen.
- **Waits are not work:** a background `sleep` timer or a loop that waits for a file or a process stays off the bar,
  its track and its end too; the count tool and the progress notes say so.
- **Labels only cut:** a short label for a long name may only drop words (no new word, no number for a word), is
  checked in code, and falls back to the name cut at a word; the small model gets the list's heading. Claude is asked
  once, as it sends the list, to rename a point over 32 characters.
- **Hover boxes show whole:** the one-row band (no list of its own) keeps a row over its button for the box; every box
  stays inside the band at any width, and a wrapped button row is allowed for.
- **The pulse's labels:** a short beat's label runs on under the next beat where that one's label leaves room; the
  readout's % keeps a clear gap from the ×.
- **Logo:** the PulseWise mark (14 px) beside "PulseWise · by Zoke", and the plugin's icon (`.claude-plugin/icon.png`).
- **Credit lockup:** "PulseWise · by Zoke" is now the lockup in the band's bottom-right corner: the mark as tall as two
  lines (26 px) beside "PulseWise" (12 px, semibold) over "by Zoke" (10 px, dim).
- **Blue mark:** the PulseWise mark is drawn in the pulse's own run colour, #4C8DF6 in the dark theme and #2F6FE4 in
  the light one; the plugin icon is the same mark on #2F6FE4.
- **One-row band:** no padding row any more; the Other pulses button's hover box opens beside it, in its row.

## 2026-12-04 · Folio: one record per chat, folds keep results linked, its logo (number unchanged)

- **A fold keeps every tool result linked to its call:** Claude Code writes a fold's chat under new row ids, and a
  result it copied by its handle kept its old call's id as parent: the app drew finished calls as still running, a
  resume dropped results as orphaned and loaded only the stretch after the newest one ("Messages in this session from
  before ... weren't loaded"). Every message of tool results now goes back rebuilt (a picture in one becomes a note to
  read the file again). Closed chats folded before this are mended once, on the next start of any chat: a backup first
  in ~/.claude/folio/relink-backups/, only chats open nowhere, never the running one.
- **One chat, one record, whatever session id Claude Code gives it:** A session that opens on a copy of another
  record's messages (same tool call ids) carries that record over (copied; the old folder kept, each naming the
  other); parts the record had folded fold again from their summaries with nothing added to the total. Two records
  already split are joined once on load (both kept first in ~/.claude/folio/joins/). The footer and the panel show the
  chat's whole total.
- its new mark beside "Folio" in the panel's header, and as the manifest's icon.
- **Credit lockup:** The panel's header is the new lockup: Folio's mark, as tall as the two lines beside it, then
  "Folio" over "by Zoke". The mark is now Folio's "done" green (#2DA44E on light, #3FB950 on dark), in the panel and
  the manifest's icon alike.

## 2026-12-04 (later) · MarkRoom: a two-row header with the tools in it, no board name, the mark in red (number unchanged)

- **Two slim rows:** row 1 holds the MarkRoom lockup (the mark as tall as "MarkRoom" over "by Zoke"), the mark-up tools
  centred (Move to Text, the colours, Undo, Hide marks) and the save state and Version list at the right; row 2 holds
  the file tabs and the zoom (−, %, +, Fit, Fill, 1:1, full screen). The tool bar over the frame is gone. In a narrow
  window the tools show icons only (the tooltips keep the names); the tab row scrolls, with the mouse wheel too.
- **No board name on the page:** the artifact's own title names the board. A Send and Copy all notes still name it from
  `--title`; after a rename, the next build takes the new title (the page can't send the title it could read, and the
  pinned runtime may not offer it). `--subtitle` is accepted and ignored.
- **The mark in red:** #D1242F on light, #F0524A on dark, in the header, the favicon (which follows the browser's theme)
  and the plugin's icon.

## 2026-12-04 · MarkRoom: publishes on the claude-artifacts server, a calm header, the new logo (number unchanged)

- **A whole page, doctype first:** the built `index.html` begins with `<!DOCTYPE html>` and is a whole document
  (`<html lang="en">`, `<head>` with charset, viewport and the credit notice, `<body>`), so the `claude-artifacts`
  server's `publish_files` takes it (it refused the old fragment: "must be HTML ... ensure it begins with
  <!DOCTYPE html>"); the Artifact tool takes it too. Every build, `--append` and `--asset` checks the doctype is first and
  appears once, and a saved copy (`snapshot_board.mjs`) no longer wraps the page in a second shell.
- **Both toolsets in the steps:** SKILL.md maps each Artifact-tool step to the server's (`publish_files` with
  `contract: "0.2.96"`, then `declare_capabilities` with the full set; `db_write` / `db_list` for the probe, replies and
  rounds; `upload_asset` for live rounds; `read_artifact`, `read_asset`, `watch`). Both attach files only from the chat's
  own folders: a board kept elsewhere needs its folder added to the session first. `build_board.mjs --tool
  artifact|server` prints that toolset's steps (board.json keeps it; both until it is known); board.json keeps the
  server's `slug` beside the `url`.
- **A calm header:** the board's name gets its room first and reads in full; the MarkRoom mark sits before it; the
  "MarkRoom · by Zoke" credit is smaller and quieter (under the name in a narrow window); the line beside the name
  follows the file on screen (the file's name on a board with no tabs, nothing once tabs name the files) instead of a
  stale first file and size; the save chip shows only while connecting, saving or when a change didn't save, and
  "Saved" for a moment after; the Version control shows a short form ("r07 · latest") with every full label in its
  menu; a lone tab keeps its whole label; a tab row that scrolls keeps its tabs centred on the header.
- **The new logo:** the MarkRoom mark (#3A63D8) in the header at 20 px, as the board's favicon, and as the plugin's
  icon.

## 2026-12-02 · PulseWise: unplanned work on the bar, codes kept out, a restart said; Folio: codes set apart (numbers unchanged)

- **Unplanned work is a part:** a retry, a re-encode, a format fix or an extra upload goes on the bar as a new part with
  its count before it runs (the aims and the count tool say so in one line).
- **Long foreground commands:** one that ran longer than about 30 s without the helper gets one note per list, with the
  line to use next time (`progress.py run --name "<what it does>" --point N -- <command>`).
- **A stalled part is asked about:** a part whose count hasn't moved for six of Claude's calls while work goes on is
  asked about once: add the work it doesn't name as its own part, or split it.
- **Codes never leave the chat through PulseWise:** an owner code, an `--owner-code` / `--check-code` value, a
  CODE / TOKEN / KEY variable and keys or tokens are put as "[code]" before anything reaches the small model (the
  request and Claude's work so far), in every name, heading and label on the bar, and in the job files and history
  progress.py writes (job files an older helper wrote are cleaned too). A heading or name the small model returns
  with one still in it is dropped. The helper is version 9.
- **A restart said once:** when PulseWise was updated but the running copy didn't load it (or the helper is newer than
  the one it ships with), the person gets a toast and Claude a note: "PulseWise was updated: restart Claude to load it."
- **The bar draws on stricter app versions:** the fold chevron's hover box was placed at a fraction of a column,
  which a stricter Claude Code refuses ("Box prop left must be an integer"), skipping the whole bar; every hover box
  now sits on whole cells.
- **Corner buttons' highlight shows whole:** the fold chevron and the readout's × sit one column in from the band's
  edge, centred in their click area, which now shows the middle of the app's button, so the highlight is an even square
  round the icon instead of one cut off on the right and bottom.
- **"steps" as a unit:** the reply says what to send in its place ("files", "clips", "checks", "renders").
- **Folio** sets unlock codes apart with its other private items (a flag's value, a CODE variable, a word starting with
  "!"): summaries, originals and FolioPacks hold a placeholder, and the code stays in this computer's private file.

## 2026-12-02 · Folio: Automatic keeps Claude Code's window at a million (number unchanged)

- **A million that stays:** when a chat opens in Automatic (or Automatic is pressed), Folio now saves Claude Code's
  auto-compact window at a million (`/autocompact 1000000`) even where Claude Code's own 'auto' already gives a million.
  Claude Code's 'auto' can lower the window after a chat's first request; a saved size stays put, so Claude Code never
  compacts before Folio folds. A million already saved is left as it is, and Watch still puts back what was there.

## 2026-12-01 · PulseWise: the bar kept true at every reply (number unchanged)

- **Every reply starts with the bar:** Claude reads the bar's jobs and its agents' state before anything else, ticks the
  points whose work is really finished and refreshes the counts of the running ones. PulseWise never ticks a point
  itself; between replies, its Nudge asks for the same.
- **Extra work gets its own step:** an agent's brief (and the helper's own help) says that any extra work it decides on
  along the way (a rerun, a side check, a fix, a retry) becomes a step of its job the moment it starts.

## 2026-11-30 · PulseWise: early work counts on the point that names its kind (number unchanged)

- **Work goes where its kind is named:** a background command, agent or job whose name names a kind of work (tests or
  suites, a render, an upload, a freeze, an install, a push, a publish) goes to the point that names the same kind,
  even when it runs early beside another point, and Claude is told to start that point and count it there.
- **The guidance says so too:** the bar's rules, the new-list note, the no-count note (which now names the point the
  command belongs to) and the small model's planning brief, which gives such a point its pieces as parts.

## 2026-11-30 · Folio: the meter shows what a fold can take; folds go down to half (number unchanged)

- **Ceilings on the work a fold can take:** the context less what never folds (Claude Code's own part, the folded
  history and kept parts, the newest 80k). Light folds at 400k, Balanced at 300k, Lean at 200k, Custom from 450k to
  700k (amber from 550k); every fold goes down to half its ceiling. Older Custom picks move onto the new scale.
- **The meter:** the big figure is the work a fold can take ("120k of 300k to fold"); the whole context sits small at
  the figure's right, and the tokens saved at the right of the line under the bar. The bar is as it was.
- **A reopened chat:** parts that leave the chat when it is reopened, with no compaction, read as folded and go into
  the folded history, no longer as "compacted by Claude Code".
- **Overlaps:** a bar's hover line covers the colour keys and the saved figure while it shows; long task and part
  titles are cut at their size column instead of running under it.
- **Quiet connectors:** once a chat has 20 parts, each fold moves the connectors (MCP servers) its newest 20 parts
  didn't use behind ToolSearch, for that chat alone: their tools' schemas leave the context and their names stay
  listed, so Claude can still load one. One used again comes back at the next fold. Folio's and PulseWise's own tools
  never move.

## 2026-11-30 · PulseWise: agents keep their beat; hover boxes above the bars (number unchanged)

- **An agent stays on its own beat:** a follow-up message moves it only when it names a point by number; its other
  words ("cut the testing") no longer move it to the list's test beat. An agent sits on the point its own progress job
  reports, and one moved by mistake goes back there.
- **Hover boxes sit above their bars,** so the text under a bar (the Tracks caption) no longer shows through them.

## 2026-11-30 · PulseWise: agents' jobs, sub-task lists and beats (number unchanged)

- **Follow-ups get through in auto mode:** a message to an agent goes out exactly as written; its fresh progress lines
  reach the agent once, with the answer to its next call.
- **A finished job finishes all its steps,** also any it never stepped into, so no step stays "not started" on the bar.
- **One agent, several points:** a brief or follow-up that names points by number ("points 5-8") gives the agent one
  progress job per point, and the numbers it names are kept.
- **A sub-task list sent again replaces the old one** (a part already under way stays until removed with
  `remove: true`), and a part added later goes before those not started.
- **A beat an agent's job reports shows the whole job's %,** with the current step's count beside it; a plain count of
  Claude's for the same point stands aside, or is refused while the job runs.
- **Smaller:** a tick with no total keeps the point's last total; the band's bars start 1 px in (no stray pixels at the
  left edge); button hover boxes sit above their own buttons; matching bars for a beat's listed parts.

## 2026-11-29 · PulseWise: no more "Other work" beat (number unchanged)

- **Work keeps its beat:** a job or agent left from an earlier list joins the point that shares a meaningful word with
  it, even one not started yet; PulseWise checks again when the list changes or a point starts.
- **Nothing is lumped together:** work that fits no point gets a beat of its own under its own name, and opening it
  shows the same segments as its bar under Tracks.

## 2026-11-27 · PulseWise: bug hunts show their parts (number unchanged)

- **A search for a cause gets parts:** the code it reads (files), the cause by name, the fix and its tests, so an opened
  beat shows a list instead of a stripe; the cause stays in the list by name until it is found.
- **A point left uncounted is asked again** after a while, for the parts it has once its cause is found.
- **Counts in steps, stages or parts are sent back:** count the things worked on (files, tests, clips) instead.

## 2026-11-27 · Folio and PulseWise: new chats start on the last pick; no one-part beats (numbers unchanged)

- **Folio:** Watch or Automatic, the strategy and Custom's ceiling picked last, in any chat, are what a new chat starts
  with until another is picked (kept beside FolioPack's Saves to, in `~/.claude/folio/prefs.json`). A chat Folio already
  knows keeps its own.
- **PulseWise, beats with real parts:** the small model lays out parts only where a point works through two or more named
  things. A point that is one thing (one build, one install) is counted as it is, with no one-line list that repeats its
  name; a point whose things the request never named is asked for them, by name, as it starts.
- **PulseWise, counts inside a step:** an agent's or a helper's step that runs tests counts their checks, and one that
  fixes failures counts the failures, so a test step moves instead of standing still.

## 2026-11-27 · MarkRoom, Folio and PulseWise: work the same without the setup pack (numbers unchanged)

- **MarkRoom on Windows without the setup pack:** `render_marks.py` reads and writes the notes as UTF-8 itself, so notes
  in any language no longer stop it where Windows' own code page is in use (the pack had set `PYTHONUTF8`).
  `build_board.mjs` finds ffmpeg from PowerShell or cmd too, not only from Git Bash, so pictures in WebP, HEIC or TIFF
  and very large ones are converted wherever it runs.
- **MarkRoom's own rules travel with it:** "the dashboard" or any review page means a MarkRoom; things are *in* the
  MarkRoom; each changed file gets its own link. These now sit in the skill's description, which every chat lists, so
  they hold before the skill is loaded. Every sheet someone picks from goes in the MarkRoom, a tab per sheet; a board
  published from another Claude account is replaced by a new one, with its link saved.
- **MarkRoom builds new boards in `Work/MarkRoom/<name>`**, where Folio's folder rule keeps each tool's files. A project
  that already keeps its boards somewhere else keeps them there.
- **Folio's folder rule** adds what the setup pack's keep-every-version rule said: a version is never overwritten or
  deleted, a new one takes the next number (r01_, r02_), and a replaced note or handoff is kept under a dated name.
- **PulseWise:** many items of one kind inside a point (downloads, conversions, renders) go in one batched script that
  counts them as they finish, and the helper runs with `py` where Windows has only the launcher.
- **Updating:** each tool's README now points to `UPDATE.md`, which also reinstalls a tool whose update keeps its version
  number (`claude plugin update` alone keeps the old copy then).
- **PulseWise folds down:** a chevron at the right end of the band's top row folds the band to one row, this chat's
  pulse the way another chat's shows (the heading, the %, a thin bar of the points and what runs now); the chevron,
  then pointing up, or the row's bar brings the whole band back as it was.
- **PulseWise, tidied:** one helper decides when two names mean the same work; a list's layout is kept with the bar's
  state and asked again once if it never came back (a reload mid-ask); a point's parts are worked out once per draw.

## 2026-11-27 · PulseWise (number unchanged)

- **PulseWise tells Claude what the bar is for.** In place of a rule for each case, Claude reads four aims in plain
  words: the whole plan at once (one point per job, each point's parts laid out as it starts, renders, uploads and
  checks included); each piece of work once, counted in the things worked on, never "steps"; the truth about now;
  the plan kept current. The count and estimate tools and agents' briefs say the same.
- **New task lists laid out by Haiku.** A new list goes to a small model in the background, with your latest message
  and what Claude has done since; its plan (a point joining two jobs split, each note or file its own part, the
  renders and uploads listed up front, a heading) reaches Claude with one of its next calls. Setting `organiseLists`
  turns it off.
- **A job fills the part it was listed as.** A render or upload listed as a sub-task is filled by its job when it runs,
  under the listed name on the bar, its track and the readout; a job no part names joins its point as a part.
- **The heading stays over the bar** the whole time, with the point Claude is on and the part it is doing under it.
- **Taken out:** reading a count out of a point's name, the "looks like point N" note, and the note for a
  `--point` past the list's end. The aims and the laid-out plan cover what they tried to catch.

## 2026-11-27 · Folio (number unchanged)

- **Folio, project folders for any kind of work:** the project-folders rule now has Claude shape a project's folders
  to the way the person works, keeping the same order: a README at the top, a few top-level folders named as the
  person names things, what the work makes kept by stage (drafts apart from deliveries) and by piece with every version
  logged, sorted References, and Work for everything else. Video work keeps its folders as before (Animations, Renders,
  Segments, Work/Scripts); other work takes its folders from what the person asks for and the files they have, and
  Claude says in one line what each holds. Claude offers to change the layout when the way the person works changes.
- **Folio, FolioPack opens faster on big projects:** while its loading box waited to be drawn, FolioPack asked the app
  for the time once for every file it listed (about 3,600 times on a 3,600-file project, 16,000 on a 16,000-file one).
  It now asks once at a time (again after 200 files if an answer never came): on the test project, the first look
  starts in about 0.3 s instead of 2.3 s.
- **Folio's tests** allow 30 seconds each (heavy ones 60), since the test runner runs a dozen files at once and each
  test then takes five or six times as long as alone.

## 2026-11-26 · PulseWise (number unchanged)

- **PulseWise, a heading and sub-tasks:** each task list gets a heading, the request it is for, shown over the bar.
  A task with parts of its own counts them as sub-tasks, shown when you open its beat: its bar split per part when the
  work takes a while (footage rows FF6 to FF9 by their clips), a list with their counts when it's short (done ones
  bright), or their names when they can't be counted.
- **PulseWise, every task counted:** a task that starts without a count is asked for one at once, and a name that
  already holds a count ("FF6–FF9", "2 notes") gives it. "No count" is kept for work that can't be sized up front,
  with a reason.
- **PulseWise, work done twice:** Claude goes over a new list for work done twice and says what it merged. PulseWise
  tells Claude when a job's or agent's step names another task's kind of work (an agent's "Check render" beside a
  "Check r02" task), or names a task number the list doesn't have. An agent gets a follow-up message with fresh
  progress lines, its task number as the list stands then, and its brief names the list's other tasks to leave alone.

## 2026-11-26 · MarkRoom (number unchanged)

- **MarkRoom, one board for several chats:** before a chat makes its first board, it looks for boards that other open
  chats in the same project are using and asks whether to post there or make a new board. A chat that joins adds its
  files as tabs of its own and publishes the board once. Send to Claude names each tab's chat; the Claude app hands a
  Send to one chat, which passes each other chat its part at once, and each chat works only on the tabs it posted. The board builder records which chat posted each file (`--chat`) and
  lists a project's boards (`--find`) from `~/.claude/markroom/boards.json`.
- **MarkRoom, whole-file notes counted on their tab:** a note in "Notes on the whole image" or "Notes on the whole
  video" now counts as an open note on its tab in the tab row, in the Version list and in the close-tab message, the
  same way the Send button already counted it. Marking it done or reopening it updates the count, and so does a reply
  from Claude that marks it done. A whole-file note holding only pictures now shows its Open / Done state and the Mark
  done link too.
- **MarkRoom, a note's colour:** a note written on a video with no marks takes the colour picked in the tool bar,
  instead of always red; a note with marks still takes its first mark's colour. The colour swatches in the note's box
  now work on every note: picking one changes the note's own colour (its number and its marker on the timeline) and
  leaves its marks as they are. Undo takes it back.
- **MarkRoom, one mark at a time:** clicking a mark picks its whole note; clicking one of its marks again picks that
  mark alone, so a drag moves just it and Delete or Backspace removes just it (Undo brings it back). Esc goes back to
  the whole note.

## 2026-11-25 · PulseWise (number unchanged)

- **PulseWise, points sized by Claude's estimate:** a point not yet done is drawn as big as Claude's estimate for it
  (corrected by how past estimates turned out), so the points ahead show the work they hold instead of taking the
  size of whichever point finished first. A running point grows past its estimate once it takes longer; a point with
  no estimate takes the chat's typical point length, as before.

## 2026-11-25 · MarkRoom 1.0.0 (number unchanged), later

- **MarkRoom, notes move along the video timeline:** drag a note's pin sideways to move its moment, or a range note's in
  or out end to move that end; Shift + drag slides the whole range at the same length. The frame follows while
  dragging, and ⌘Z / Ctrl+Z undoes a move. A range note now shows an in wedge and an out wedge, each pointing outward
  from its time, with the bar between.
- **MarkRoom, the open tab stays in view:** when the tabs are wider than the board, the tab row scrolls to keep the
  open tab in view when the board opens or updates (a new round, a closed tab, the window resized).

## 2026-11-25 · MarkRoom 1.0.0 (number unchanged)

- **MarkRoom, versions in the order they were made:** a tab's Version dropdown lists its files newest first by when each
  was added, so "· latest", the tab's name, the file the tab opens and Alt+Up/Down all follow it. Live rounds arrive from
  the board's database in the order of their ids, which could put an older round above a newer one. A board picks this
  up once its page is refreshed and republished.
- **MarkRoom, boards publish on the Claude app's runtime 0.2.96:** on the app's newer runtimes 0.2.98 and 0.2.99, Send
  notes to Claude is refused (`claude_unavailable`, right after the app says a send is available); the same board on
  0.2.96 sends. The build script and the skill now give `contract: "0.2.96"` for every publish. A board keeps the
  runtime it was published with, so a board already on 0.2.98 or 0.2.99 needs one republish to move back.

## 2026-11-25 · Folio 1.0.0 (number unchanged)

- **FolioPack, Saves to says what it takes:** the empty box reads "Enter path here", and the line under it reads
  "Default path:" and the default folder, which still glides when it is too long. The line stays when you type a path,
  so you can see where Reset goes back to.

## 2026-11-24 · Folio 1.0.0 (number unchanged), later still

- **Folio, Claude Code's window follows Automatic:** pressing Automatic runs `/autocompact 1000000`, so Claude Code's
  own compaction waits until a million tokens while Folio folds the chat; pressing Watch runs `/autocompact` with what
  was there before (`auto`, or the window you had set). A chat that opens in Automatic sets it once. Nothing runs when
  the window is already a million, on a model that takes fewer tokens, or when `CLAUDE_CODE_AUTO_COMPACT_WINDOW` sets
  it; a window you change by hand after Automatic is left as you set it. The command saves the window for the model,
  so it covers every chat on that model: the last chat switched decides.

## 2026-11-24 · MarkRoom 1.0.0 (number unchanged), later

- **MarkRoom, M for Marker:** the Marker tool's key is M, as its button and the empty-notes line say (it was P).

## 2026-11-24 · MarkRoom 1.0.0 (number unchanged)

- **MarkRoom, more room for the board's name:** a board of several files no longer shows a count of its images and
  videos beside its name (its tabs show the files). A board of one file still says what it is. A board published
  before drops the count the next time a round is added to it.

## 2026-11-24 · Folio 1.0.0 (number unchanged), later

- **FolioPack, the default folder in full:** under Saves to, the default folder's whole path, from the project's own
  folder (My Project/Work/Folio/Folio packs); a path too long for the box rests, glides along to its end, rests and
  glides back.
- **FolioPack in a big project and a long chat:** it looks through the project much faster: several folders read at
  once, a long chat's words read from the newest part back only as far as the commands Folio uses, and Haiku's
  batches after the first asked four at a time. Close while it is still looking stops the look (the Haiku answers it
  already has are kept), and opened again it looks afresh.
- **FolioPack, a loading box while it looks:** a look that takes over 2 seconds shows what it is doing, the time since
  it started and a bar, then its three steps (listing the project's files, finding the files shell commands made,
  Haiku sorting them by kind), each with its count and its own time: a tick and the time it took once done, a clock
  counting up while it runs.
- **FolioPack never carries the sender's MarkRoom board:** a board travels as its files and notes, never as the board.
  Its files are known by what they hold: `board.json` goes without its `url` and `page` and without each file's
  `asset`, `posterAsset` and `live`; the page goes with `"url":""` and its `/_blob/` files turned back into the board's
  own; the live round docs stay behind. In the FolioFiles zip the stripped copies come from a `(boards)` folder beside
  the list (a second `zip -qr` on a Mac, `-C` lines at the list's end on Windows). START-HERE.md and `import_pack` say
  that links to claude.ai artifacts in a pack belong to the computer that sent it (make a new board from the files),
  and the rule goes into the chat's brief once, so it outlasts compactions. A pack made before this fix may still
  carry a board's link: take it out before using that board.

## 2026-11-24 · Folio 1.0.0 (number unchanged)

- **Folio, a note never stands in for real text:** a tool call whose text is one of Folio's "[Folio stripped this …]"
  notes (Claude copying a shortened old call from its context into a new message, brief or file) is refused, and
  Claude is told to write the text out and to recall the part first if it needs the words. Reading, searching and
  Folio's own tools are left alone.

## 2026-11-23 · Folio 1.0.0 (number unchanged), later

- **Folio, FolioPack lists by the project's own folders:** a section for each folder at the project's top (Animations,
  Renders, Segments, References, Work first, then the rest by name), its folders as rows, the files at the top, caches
  last; the same in This chat and Whole project. The Renders folder shows as it is kept: Drafts first, then Final, each
  with its animations inside. Haiku only splits the files that sit together in one folder by kind, and a file never
  leaves its folder. System files (`.DS_Store`, `Thumbs.db`) are left out.
- **Folio, FolioPack faster:** Haiku sorts at low effort with room to answer (it used to spend its whole cap thinking,
  about 28 seconds a call, and give no answer); a batch that got no answer isn't asked again for 6 hours while its files
  stay the same; files in the Renders folder aren't sent to Haiku.

## 2026-11-23 · Folio 1.0.0 (number unchanged)

- **Folio, project folders:** a short rule in every chat (`projectLayout`, about 400 tokens) for laying out a
  project's folders: `Animations`, `Renders/Drafts` and `Renders/Final` by animation, `Segments` by animation, sorted
  `References`, and `Work` for everything else (`Work/Scripts`, `Work/Backup` and a folder for each tool), with a
  README at the top and folder names starting with a capital letter. Claude offers to tidy a project that has drifted
  and moves files only on a yes. A project's own layout rule comes first, and a code repository keeps its own.
- **Folio, where new files go:** the note on where a project already keeps each kind of file has a setting of its own
  now, `projectPlaces` (it was `projectLayout`, which is the folder rule's from today). It comes after the folder rule
  and fills in where a project doesn't follow it yet, or where the rule names no place; with the folder rule off, it
  reads as before. If you turned `projectLayout` off to stop the note, turn `projectPlaces` off instead.
- **Folio, a copy in the project:** in a project with a `Work` folder at its top, each chat's Folio files are copied
  there as Folio writes them (`projectCopies`, on): the summaries, part cards, tasks and ledger in `Work/Folio/<chat>/`,
  and the originals, shortened outputs and log in `Work/Backup/Folio/<chat>/`. Folio still reads only its own store,
  never copies the private file, and writes no copy in the home folder or a code repository.
- **Folio, FolioPack:** with Saves to empty, a pack goes to the project's `Work/Folio/Folio packs` (or `~/FolioPacks`
  with no project folder, or in a code repository), and nothing in that folder is packed again, whatever the case of
  the project's folder name. Renders kept by stage group under their animation; voiceover segments, the script and
  breakdown, and Work's folders get groups of their own. Each stage of a scan and of a pack goes to the log.
- **Folio, fixes:** FolioPack no longer hangs on a chat whose quoted script is full of JSON: braces inside quotes stay
  as written, and the path reader stops at 50 values as it goes.

## 2026-11-23 · PulseWise 1.0.0 (number unchanged)

- **PulseWise, a point handed to background work:** Claude's own count stands aside when the point's jobs report the
  work: while Claude's turn waits on that work with a count that never went past 0, or when the count's total is the
  steps of the point's one stepped job. No grey "waiting on its background work" block stuck at 0 drags the beat down.
- **PulseWise, one slow call:** while one of Claude's calls runs over 30 seconds with its count unchanged (an upload, a
  publish, a render), Claude's part stays where it stood as that call began, so the beat doesn't sink through the call.
- **PulseWise, the count tool:** it asks Claude not to count a point it hands whole to a background agent or job, and
  to send each new count as soon as a piece finishes, before a slow call.

## 2026-11-21 · Folio 1.0.0 (number unchanged)

A redesign of how Folio keeps a chat. A chat's saved data upgrades the first time it loads: the old `index.json` is kept
beside it as `index.v1.json`, nothing is deleted, and every part keeps its number.

- **Folio, parts and tasks:** a part is one turn of the chat. Long turns are cut into legs of about 40k, short turns
  join the part before, and every part belongs to a task (T1, T2…). Each part has a card on disk (`parts/`), with the
  chat's `tasks.json` and `ledger.json`.
- **Folio, the ledger:** rules, decisions, terms, values and open tasks, each with an id and a status, in place of the
  brief that only grew.
- **Folio, the folded history:** a map with a fixed budget: the tasks, the parts' headings, values by task, the brief and
  "State now". Exact values (ids, colours, paths, numbers) stay in the context. Old big tool inputs and outputs become
  one-line notes that say how to recall them.
- **Folio, folding:** sizes are real tokens, through a ratio measured per chat. A fold starts at the ceiling and goes down
  to the floor: Light 550k to 350k, Balanced 400k to 250k, Lean 300k to 180k, Custom one slider with the floor at
  62.5%. A fold that can't pay for itself waits. In Automatic, a fold also runs after an idle hour, and can happen in the
  middle of a reply when Claude Code compacts there.
- **Folio, recall:** new parameters (`part`, `kind`, `depth`, `amount`, `ask`, and `asks` for several at once); no model
  unless asked, whole messages and no repeats; an exact phrase or a short message comes first. A prompt or a subagent's
  brief that names something only folded parts hold gets one pointer line.
- **Folio, the log:** one dated file per chat per day in `~/.claude/folio/log/`: Haiku calls, folds, waits and recalls, as
  sizes and kinds only, never the chat's words.
- **Folio, the panel:** the strategies in a frame with the slider on its own row; the parts grouped by task, with the
  tasks under the chat strip; Open tasks; Recent activity, one line per recall with real icons; the meter red past the
  ceiling; FolioPack pinned at the bottom under a rule. It also draws in the terminal, VS Code and mobile.
- **Folio, removed:** pins and Brought back, side-message tidying and Put back, joins, Worth a look, the heads-up toast,
  and the "folds next" count and colours (the meter's figure turns red past the ceiling instead).
- **Folio, FolioPack:** Haiku sorts the project's files into categories (renders under each animation, segment and final
  renders apart); Folio's rules fill the gaps and take over when Haiku gives no answer, and answers are kept per
  project. Packs carry each part's card, the tasks and the ledger (pack form 3); older packs still open.
- **Folio, fixes:** the chunks wrongly marked "compacted" are found and repaired on upgrade; a failed or cut-short first
  load no longer empties a chat; a saved file Folio can't read is kept aside, never written over.
- **Folio, settings:** `shortenOutputs` now shortens only outputs over 20,000 characters, never file reads or outputs
  inside subagents; `promptPointers` (on) and `foldNote` (off until tried in the app) are new. The note on where the
  project keeps its files (`projectLayout`, 2026-11-19) carries on as before.

## 2026-11-20 · MarkRoom 1.0.0 (number unchanged)

- **MarkRoom:** the save status beside "Notes on the whole image" is one short word that fits beside the heading even in
  the narrowest notes column ("Saving…", "Saved", "Local"), never cut off with "…". Its full sentence shows the moment
  the pointer is on it, and screen readers hear it. A save that fails shows its whole message under the heading, in the
  warning colour, until it goes through. The heading keeps its height while typing, so the box under it no longer
  jumps when the Open chip appears.

## 2026-11-20 · PulseWise 1.0.0 (number unchanged), later

- **PulseWise:** a job no longer lands on the wrong agent's beat. A job goes to the agent that started it, else to the
  agent named most like it, not the first agent sharing two words with it.
- **PulseWise:** each background agent that does work gets the progress lines in its brief from PulseWise itself: its
  job's name (the agent's own) and its point's number, so it lands on its own beat; agents that only look things up
  are left alone. Claude no longer writes these lines.
- **PulseWise:** a step's numbers count the items inside it, never its place in the list, and `progress.py step` takes
  `--unit` ("Tests · 14 / 16 tests"). Steps reported late or skipped over share the time since the last report
  instead of counting for nothing, and the first step runs from the start. The helper is version 7.
- **PulseWise:** names. Claude is asked for names of 32 characters or fewer, telling words first, without what every
  point shares; an agent's model shows as a tag when it differs from the chat's; a beat whose one agent is named like
  it says "Agent (Fable)" once. Haiku labels a list's long names together, keeping each one's first word.
- **PulseWise:** a point is work ticked on its own; the reply and waiting for the person are not points. Short lists
  (three points or fewer, no background work) are not asked for an estimate; estimates take decimals and are clock
  time, and PulseWise corrects them by past ones itself (logged as `corrected_min`). A point an agent or job carries
  needs no count, and a new job with the same name as a stopped one is its redo.
- **PulseWise:** hover boxes follow the pointer: the app no longer turns them into cards that came back after a click
  or a redraw. They are a solid strip inside the band, under the pulse, on a track's title row, or beside the buttons.

## 2026-11-20 · PulseWise 1.0.0 (number unchanged)

- **PulseWise:** a job no longer sits on the bar with "no report" for good. A command that is stopped or fails takes
  the helper job it reports with it, whichever way it ends (an agent's own command when Claude stops the agent
  included); an agent Claude stops, or that fails, takes its own step-by-step jobs with it, while one that only
  finished its turn leaves them waiting. A job with no report for 2 hours leaves the bar as stopped (its file is left
  open, so a late report brings it back).
- **PulseWise:** its tests fill in the fields Claude Code 2.1.326 added to an agent's entry.

## 2026-11-19 · Folio 1.0.0 (number unchanged)

- **Folio:** where new files go. As a chat starts, Folio reads where the project already keeps renders, editing and
  design projects, references and sound, and tells Claude in a short note to save new files of each kind there (a
  skill's own place still wins). Folders that differ in one name only read as one place (`segments/<animation>/renders`),
  and renders numbered by round keep their numbering. Auto-save, backup and scratch folders don't count, and in a
  folder of several projects a place counts only when every project keeps that kind there. Nothing is moved or
  renamed; a project with no clear layout, one too big to read whole, and the home folder get no note. A new setting,
  `projectLayout`, turns it off.

## 2026-11-19 · PulseWise 1.0.0 (number unchanged)

- **PulseWise:** a beat fills from what it is told. Claude counts its own work on a point through a new `count` tool
  ("Claude · 2 / 5 edits"), and the empty "no count for Claude's own work" part is gone: an uncounted Claude part
  never shows beside jobs, and a point whose jobs are done stops just short of full until it is ticked.
- **PulseWise:** Claude is reminded to count a point after 8 of its calls without one, and asked about a background
  command still running 20 calls on with no count (it keeps running, or it is done). Nudge asks for the list, the
  counts and that background work.
- **PulseWise:** servers and watchers stay off the pulse: a track that says "serving", never holding the bar open.
  A command and the helper job its script starts show as one bar, and a job can name its point (`--point 3`).
  Background work started right after Claude counts a point joins that point.
- **PulseWise:** list changes show at once (points added, taken off, renamed); a point renamed in place keeps its
  time and count. A long name gets a short label from Haiku instead of Claude being asked to send the list again.
- **PulseWise:** a new list asks Claude for an estimate (an `estimate` tool), and each finished list is written to
  `~/.claude/progress/eta-log.jsonl` with the real times, waits for the person left out; the next estimate ask says
  how the past ones turned out. The helper is version 6 (`--point` takes the point's number).
- **PulseWise:** Other pulses shows every local chat on this computer, from any project (a chat in another project
  names its folder on its row). It finds the Claude app's chat records where the app from the Microsoft Store now
  keeps them (`%LOCALAPPDATA%\Claude-Data`), so other chats' titles show again and a finished chat leaves once you
  open it, or if you were on it when it finished, instead of staying up to two hours; an archived chat leaves at once.
- **PulseWise:** the end of Claude's turn (wrap_up) no longer ticks every point while this chat's background work
  still runs, so a point waiting on that work (an install after a retest) stays open. A script that starts its
  helper jobs one after another keeps them all on its command's point, and one piece of work outside the list
  names its own beat instead of "Other work".

## 2026-11-19 · MarkRoom 1.0.0 (number unchanged)

- **MarkRoom:** a link to a live round now opens it when the link opens a closed board. The page used to look for the
  linked round only in the first batch of rounds it was sent, which can come from the app's cache without it; then
  the newest round came forward instead. The link now waits for its round however the rounds arrive, and for an
  anchor the app sets just after the page loads; the viewer's first click or key press drops a link still waiting.
- **MarkRoom:** a new round comes forward only where it belongs: in the tab on screen, or in a related tab. A file
  built with `build_board.mjs --for "<tab>"` (a character sheet for an animation's tab, say) is related to that
  tab, and files made for the same tab are related to each other. A round in an unrelated tab moves no one: the
  corner notice says it has arrived, with Open. A note being typed still holds a round back until it is saved. A
  round you were only told about comes back as a notice on your next visit until you open or dismiss it, and
  `--for` warns when no tab on the board has the name it gives.
- **MarkRoom:** dismissing a newer file's notice no longer marks a live round as unseen, which brought an
  already-seen round forward again on the next visit. A scroll or zoom also drops a link still waiting for its round.
- **MarkRoom:** the Version list sits at the far right of the header, outside the tab row, so it never scrolls away.
- The page's version stamp is now 4 (`--link` reads it as before). A board gets these changes from its next republish.

## 2026-11-17 · MarkRoom 1.0.0 (number unchanged)

- **MarkRoom:** a link Claude sends opens the file it names on every board, whatever page the board was published
  with. A board only gets new page code from a republish, and pages from before `#open-<file id>` links opened the
  first tab for them. The page now carries its version (`markroom-page`), `build_board.mjs --published` records
  which one a board's published copy runs, and `--link <file id>` prints the link in the form that page reads: the
  plain `#<file id>` for an older page (with a one-time note that a republish would update it), else `#open-`.
  The current page also opens a plain `#<file id>`, a live round included, so links in older messages keep
  working after a republish; the page's own anchor still keeps your place.

## 2026-11-15 · Folio 1.0.0 (number unchanged)

- **Folio:** the Custom slider's knob is a larger disc (about 10 px, a little past the 8 px track) and sits on the
  track's centre; before, it was smaller than the track and 1 px low. The knob travels the whole slider on a layer of
  its own, so at the lowest or highest stop it covers that rounded end, with nothing past it. The fill is a gradient
  fixed to the track, blue up to 500k and blending to amber at 550k, so neither rounded end changes colour during a
  drag. After the code is reloaded the slider sets its pointer listener again, once, so the knob can't stay where it
  was dragged while the panel keeps its old value.

## 2026-11-15 · PulseWise 1.0.0 (number unchanged)

- **PulseWise:** a job's counts land on its own point. A job whose helper names only the shell or interpreter running
  it ("bash", "python") is matched to its command by the script file it runs, or by its name in the command
  (`progress.py run --name "..."`), so the command and its job show as one bar instead of two. With two points running
  side by side, a job that no command reports joins the one its name fits, not just the one listed last.
  A job first read before its command came in is linked at its next report, so the point's % counts that work once.
- **Shorter names:** Claude is asked to keep every point, job and background description to 32 characters, summarised,
  so the bar and its hover boxes show them whole; a list with longer names gets a note asking for it again with them
  summarised, and the list sent so keeps its points' times. A command still running after Claude finished no longer
  carries "left running after Claude finished" in its label.

## 2026-11-14 · Folio 1.0.0 (number unchanged)

- **Folio:** a fold no longer leaves its whole folded history in the chat. The fold's message is one short line
  ("[folio: folded history] Earlier parts of this chat were folded by Folio; …"), and Claude gets the same history
  in a context block of its own (`folio-history`), sent again after every fold, FolioPack rebuild and compaction.
  Folds made before keep their long messages until the next fold folds them away.
- **FolioPack:** "This chat" also lists files a shell command made or used (renders above all), from the chat's
  commands, old chats included: a file a command names, and in a folder a command names, the files that changed
  while the chat ran. Renders are grouped under their animation's name (the nearest folder above the renders folder
  that isn't a working folder such as anim or comp), with a row per place when one animation has renders in several.

## 2026-11-14 · PulseWise 1.0.0 (number unchanged)

- **PulseWise:** the beats' click and hover areas line up with the beats again. Each picture now sits in a box exactly
  as wide as the columns its click areas use and fills it, so the two stretch together whatever width the app gives
  the band; before, a picture sized in pixels could come out wider than its click areas, which then sat further left
  the further right a beat was. The pulse's and the other chats' bars are also pressed level with where they are drawn
  (they sat 1 px high).

## 2026-11-14 · MarkRoom 1.0.0 (number unchanged)

- **MarkRoom:** Claude replies to each note as soon as its change is made, instead of all at once at the end, so the
  replies can be read while the work goes on and a misread note can be put right before the render. Notes are marked
  done together once the new round is up; a note changed after its reply is picked up again instead of being closed.
- **MarkRoom:** each note keeps where it stands in its own fields (replied and waiting for the round, changed since, not
  acted on, done), so a new chat reads it the same way, a note Claude chose not to act on stays open, and a Send pressed
  during the work doesn't start notes that are already handled over again. Moving a mark after Claude's reply now
  counts as a change, like editing the text, and opens the note again.

## 2026-11-13 · Folio, PulseWise and MarkRoom 1.0.0 (numbers unchanged)

Fixes for states that could get stuck or go out of step, each tested on the old and the new code, and a clean-up.

- **Folio:** after `/clear` the new chat starts on its own: nothing from the old chat is folded back in, packed twice or
  recalled. "Folding…" and "Packing…" never stick; a second Fold now or Undo during a reply waits its turn instead of
  replacing the first. New tool output is saved word for word even while older parts are being summarised. A recalled
  or pinned answer is looked up again once newer parts could change it, Unpin sticks, and pins age out. Restore and Undo
  no longer count a saving twice.
- **PulseWise:** a job that stops reporting shows "no report" instead of failing, and carries on if it reports again;
  no false "Stopped" toasts or taskbar flashes after the computer sleeps. A turn that ends with points open reads
  "waiting for your reply" and the bar stops counting. A waiting helper agent is no longer marked done. Jobs killed or
  cut off by a power loss don't come back on a reload. Each toast and flash happens once. The progress helper treats
  `sys.exit(0)` as done, closes every open job at exit, and keeps two updates to one job from crossing.
- **MarkRoom:** a note whose save fails is retried and the save chip stays in error until it lands; words typed in the
  whole-file note survive Claude replying to it; a note started and left empty is thrown away; after a version switch
  the range chip clears; undo goes to the file the step belongs to; a lost connection to the board reconnects.

## 2026-11-12 · MarkRoom 1.0.0 (number unchanged)

- **MarkRoom:** the tool bar's two thin dividers sit centred between their groups (about 12 px of clear space on each
  side), and the second one, between the colours and Undo, is drawn at all (it was hidden by another style).
- **MarkRoom:** new keys. Alt/Option + ← / → opens the tab to the left or right, and Alt/Option + ↑ / ↓ the newer or
  older version of the open tab (keeping your place, as the Version list does). Moving a tab along the row is now
  Alt/Option + Shift + ← / →, or a drag. None of them act while typing in a note.

## 2026-11-09 · MarkRoom 1.0.0 (number unchanged)

- **MarkRoom:** a board you come back to opens where you left it. The Claude app reloads a board when you return to its
  chat, and that reload used to land on the first file baked into the page; now each viewer's browser keeps the file
  they were on, its zoom and spot, and a video's moment (paused), live rounds included. A round that arrived meanwhile
  opens instead, keeping your place when it is a newer version of the same tab, with **Back** in the corner notice.
- **MarkRoom:** switching versions of a video keeps the playhead whenever the two renders have the same length and frame
  rate; a change in the beat labels no longer sends the other version back to the start.
- **MarkRoom:** a `#open-<file id>` link opens its file the first time it is followed in a browser, even over a newer
  live round; the same link brought back by a later reload counts as a plain visit.

## 2026-11-07, later · MarkRoom 1.0.0 (number unchanged)

- **MarkRoom:** dragging the playhead on a video's timeline shows the frames as it goes (one seek at a time, always to
  the newest spot), and so do held arrow keys and the −1f / +1f buttons. Clicking, double-clicking or dragging on the
  timeline, or dragging a tab, never selects text. New boards keep a keyframe every half second in their review videos
  (a render's own copy is re-encoded when its keyframes are further apart than a second), so the preview keeps up.

## 2026-11-07 · Folio 1.0.0, PulseWise 1.0.0, MarkRoom 1.0.0 (numbers unchanged)

- **MarkRoom:** a link Claude sends ends in `#open-<file id>` and opens that file directly, even when a newer round is
  waiting (that round still opens on the next plain visit); a link to a closed tab lands on the nearest open one.
  Whenever Claude changes something in a board, its message links straight to each file that changed.
- **PulseWise:** a background job started for a point of the task list is filed under that point. On Windows, when a
  long job or the whole list finishes while the Claude app is behind other windows, its taskbar button flashes until
  you come back. Its tests pass on Windows as well as the Mac.
- **Folio:** the context bar's hover texts name how much of each kind of work sits below and above the fold-back line
  (the two add up to the whole), and both parts of the room lead with the room left before the fold. Its tests pass on
  Windows as well as the Mac.
