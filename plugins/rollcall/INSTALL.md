Instructions for Claude: this is how to install RollCall on the user's claude.ai account, or update the one they have. Do every step, in order. RollCall is finished and tested: publish it and check it, and don't change it.

1. **Get the files.** They are beside this file: in the installed plugin, or in `plugins/rollcall/` of https://github.com/Zoke-Hub/claude-tools (clone it into a new temporary folder with `git -c core.autocrlf=false clone --depth 1 …`, or download it as a zip where git isn't installed). If the publishing tool can't read them there, copy them to a new folder inside the working folder first. The app is every file in `Trial/`, except the `dev/` folder and `MAP.md`: those are for testing and never go on the page.
2. **Look for a RollCall that is already there.** List the user's own artifacts and look for the title RollCall. If there is more than one, ask which. If there is one, this is an update: go to step 4.
3. **Install.** With the claude-artifacts tools (call `guide` first if it asks), publish the files with `publish_files`, each at its path inside `Trial/`: `Trial/index.html` is served at `index.html`, `Trial/fonts/IBMPlexSans.woff2` at `fonts/IBMPlexSans.woff2`. Title `RollCall`, icon `film`. It starts private: leave it private. Then turn on what it needs with `declare_capabilities`, all seven: `{"db": {}, "user": {}, "assets": {}, "downloads": {}, "camera": {}, "motion": {}, "room": {}}`. Go to step 5.
4. **Update.** Compare `list_files` with the files here by their sha256, and publish only those that differ, to the same artifact (its `slug` and `base_version`), without `remove`. Never touch its database: the user's projects are in it. If nothing differs, say it is up to date and stop.
5. **Check it.** `list_files` must show every file with the same sha256 as here. Then ask the user to open the link: the side menu says **Synced** within a few seconds. After an update, every device that has RollCall open needs a reload.
6. **Tell the user:**
   - the link, and that it is private;
   - that it starts empty, and they can ask you in a chat for the RollCall sample to look around first (don't open it now);
   - to sign in to the same Claude account on the iPad and the phone; **Open on a device** in RollCall shows a code to scan;
   - that the phone camera opens in Safari or Chrome, not in the Claude app, and asks once to use the camera and motion;
   - that the phone tracking engine (XR Engine, Niantic Spatial, https://github.com/8thwall/engine/blob/main/LICENSE) is free to use, but not as the main thing in a product that is sold.

When a prop is asked for with **Send to Claude** in a 3D set, `props-guide.md` in the artifact says how to make it.
