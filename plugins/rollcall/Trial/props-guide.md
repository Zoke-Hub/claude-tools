# Making props for RollCall's 3D sets

For Claude, in any chat and on any account: what to do when a request arrives from RollCall (Send to Claude in a 3D set), when a “RollCall: make this prop…” line is pasted, when the user says “make my RollCall props”, or drops a 3D file in the chat. The artifact is the one the request came from (or the one titled RollCall). Added props live in the artifact's database in `library/`, so they show in every project on every device.

## A request typed under Make new

1. Read what is waiting: `db_query` on the artifact, collection `library`, where `kind == "ask"`. Each has `text`, and `of` when a variant of an added prop is wanted.
2. Build the prop as a recipe (below) at real size in metres. Where RollCall's code is on this computer (the `Trial/` folder), look at it first in the local test copy (run `Samples/open_sample.py`, open `http://127.0.0.1:8787/?mock&nosample&dev=<name>`, `S.library.push({...})`, then open a set), and fix what looks wrong. Elsewhere, check the sizes and joins by reading the numbers again.
3. **New prop:** `db_write` `set` on the same `library/<id>` with `ifVersion`, replacing the request: `{ id, kind: "recipe", name, cat, color, frame, v: [], parts, at }`. It appears under Added at once.
   **Variant** (`of` is set): read `library/<of>`, add `{ id, name, color?, frame?, s?, parts? }` to its `v`, write it back, and delete the request.

## A 3D file dropped in the chat (.glb, .gltf, .obj, .fbx, .stl)

Without RollCall's code on this computer: tell the user to drop the file on the open set, which does all of this by itself. With it:

1. `python3 Work/Props/convert.py <file> <out>.gltf` (Windows: `py -3`) in the background, then open `http://localhost:8774/` in the browser pane. It prints the size in metres and the triangle count.
2. `upload_asset` the result to the artifact, named `<name>.json` (a .gltf is JSON).
3. `db_write` `set` `library/<new id>`: `{ id, kind: "model", name, cat: "3D files", dims: [w, h, d], src: <asset url>, asset: <asset id>, v: [], at }`.
A file can also be dropped straight on an open set, or added with the button beside Send to Claude.

## The recipe

`y = 0` is the floor, `+z` is the front, centred on x and z. `parts` is a list (up to 400) of:

| `s` | `d` | also |
|---|---|---|
| `box` | width, height, depth | `round` corner radius |
| `cyl` | top radius, bottom radius, height | `open: true` for a tube, `seg` sides |
| `cone` | radius, height | |
| `sphere` | radius | `k3: [x, y, z]` stretches any part |
| `torus` | ring radius, thickness, degrees | |
| `lathe` | | `pts: [[radius, height], …]` spun round |
| `tube` | radius | `pts: [[x, y, z], …]`, `closed` |
| `extrude` | depth | `pts: [[x, y], …]` outline, `round` bevel |

Every part: `p` position `[x, y, z]` of its centre (lathe, tube and extrude: of its own zero), `r` turn in degrees, `mirror: "x"` or `"z"` for a twin on the other side, `c` colour (`"main"`, `"frame"` or a `#hex`: use main and frame for what the user should be able to recolour), `m` material (`matte`, `wood`, `metal`, `gloss`, `fabric`, `glass`, `brick`, `glow`), `rough`. `light: { c, cd }` adds a lamp after dark; `always: true` keeps it and a glow on by day.
