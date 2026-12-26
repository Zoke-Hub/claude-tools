Instructions for Claude: this is how to install Spine on the user's claude.ai account, or update the one they have. Do every step, in order. Spine is finished and tested: publish it and check it, and don't change it.

1. **Get the files.** Clone https://github.com/Zoke-Hub/claude-tools into a new temporary folder (`git -c core.autocrlf=false clone --depth 1 …`), or download it as a zip where git isn't installed. The page is every file in `apps/spine/app/`, except `MAP.md`, `logo.svg` and `logo-currentcolor.svg`.
2. **Look for a Spine that is already there.** List the user's own artifacts and look for the title Spine. If there is more than one, ask which. If there is one, this is an update: go to step 4.
3. **Install.** With the claude-artifacts tools (call `guide` first if it asks), publish the files with `publish_files`, each at its path inside `app/`: `app/index.html` is served at `index.html`, `app/fonts/IBMPlexSans-latin.woff2` at `fonts/IBMPlexSans-latin.woff2`. Title `Spine`, icon `Edit`. It starts private: leave it private. Then turn on what it needs with `declare_capabilities`, all four: `{"db": {}, "user": {}, "sample": {}, "downloads": {}}`. Go to step 5.
4. **Update.** First read the `rules.json` that is there. If its `sets` hold any set besides `house`, that Spine has a channel built in and this copy would take it away: stop and say so. Otherwise compare `list_files` with the files here by their sha256, and publish only those that differ, to the same artifact (its `slug` and `base_version`), without `remove`. Never touch its database: the user's scripts are in it. If nothing differs, say it is up to date and stop.
5. **Check it.** `list_files` must show every file with the same sha256 as here. Then ask the user to open the link and start a script from a topic. After an update, reload any Spine that is open.
6. **Tell the user:**
   - the link, and that it is private;
   - that it writes with their own Claude, so it counts towards their usage;
   - that it starts with the ground rules, for any channel: Settings, Channels adds their own, and Spine learns its rules from their transcripts and retention.
