# How an animation's files, tabs and rounds are named

MarkRoom reads all of it from the file's name. The chat names the render, MarkRoom does the rest. These names are MarkRoom's own: where a
general rule numbers renders another way (one running rNN for a whole project, `r12_<what>`), an animation's files take these names
instead. The rest of such a rule stands: every render is kept, none overwritten, each logged.

| File | Tab | Round |
|---|---|---|
| `A19_r01.jpg`, posted `--as storyboard` | A19 Storyboard | r01 |
| `A19_r02.mp4`, posted `--as animation` | A19 Animation (the same tab, renamed) | r02 |
| `A19v2_r01.mp4` (a second version of it) | A19v2 Animation | r01 |

- **One count per animation**, from r01, its storyboards and renders together, so no name is used twice. The number is the render's own, posted or not:
  `build_board.mjs --out <board> --next A19` prints the next free name, after the rounds on the board and the files in the project folder
  (`--project <folder>` for another). Log it under that name.
- **Never a longer name**: `A19_r12`, not `A19_r12_mask` or `r311_a19`. What changed goes in the log and in the replies.
- **From storyboard to animation: one tab, never a second one.** The first render goes in as the next round of the storyboard's own tab, and the
  tab takes the new name; its notes, older rounds, place and links stay with it. `--group "Animation · A19"` beside a storyboard tab is refused.
- **A storyboard made again** later, for all of it or a part: `--as storyboard`. It gets its own "A19 Storyboard" tab. The next
  `--as animation` goes in the Animation tab, and the storyboard's tab closes by itself (All files brings it back).
- **Two versions of one animation**: `A19v2_r01`, counted from r01 again, in tabs of its own. To put it in the first one's tab instead, add
  `--same-tab` to its first post: it shows there as v2·r01, then r02, r03, and stays in that tab. Which of the two: ask the user if they
  haven't said.
- **A board from before these names** ("Animation · A19", r311, r333) goes on as it is: post with `--as`, and the round goes in that tab, which
  then reads "A19 Animation". Its old rounds keep their names, links and notes; the count goes on after them. Never rename them.
- Anything that isn't an animation's (a character sheet, a contact sheet, a logo) keeps `--group` and a label.
- On a page published before page 6 the tab keeps its old name and no storyboard tab closes, until a republish; the script says so.
