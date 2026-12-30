# The `claude-artifacts` server: its step for each Artifact-tool step

**Notes for the scripts:** `db_list` with `as_file: true` saves a collection to a `.txt`, one note a line: give that file as `--notes`,
`--marks` or `--overall`. `count: 0`: pass the word `empty`.

Read the server's `guide` (topic `pages`) once per session before this chat's first publish, also when it only joins a board.
Where this skill names an Artifact-tool step, the server's step is:

| Artifact tool | claude-artifacts server |
|---|---|
| publish `file_path` + `files` + `capabilities` + `contract` | `publish_files` (`files`: `index.html` and each image as `{as, path}`, `contract`), then on a new board `declare_capabilities` with the full set |
| `action: "read"`, the board's url | `read_artifact` (the page's HTML; save it to a file where a step needs the file), `get_artifact` for its live version |
| `asset: true`, `file_paths` | `upload_asset` (`files`: `{name, path}`); each result's `opaque_id` is the asset id |
| reading an asset (`path` the asset id) | `read_asset` |
| `ArtifactData` `list` with `out_dir` | `db_list` on the collection; save the documents it returns as one JSON array (`[{id, data, version}, ...]`) in the same folder, e.g. `<board>/feedback/<date>/marks.json` (`render_marks.py` and `snapshot_board.mjs` read that) |
| `ArtifactData` `set` / `update` / `delete` / `batch`, pinned with `if_version` | `db_write` with `ops` (`set`, `update`, `delete`; `path` `<collection>/<doc id>`, `data` inline, `ifVersion` from the read for a doc that exists); up to 50 ops in one call, all or none |
| `ArtifactComments` (watch, read, reply, resolve) | `watch`, `read_comments`, `reply_comment`, `resolve_comment` |

A Send from the board (its page posts it) is missing from `read_comments` without `thread`: read it with `thread`, the id its message
gives. An empty listing doesn't mean no Send came.
