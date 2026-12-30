// MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The names of an animation's renders and storyboards, read from the file's own name:
//   A19_r12.mp4      animation A19, render 12: shown as r12 in the tab "A19 Animation" (or "A19 Storyboard")
//   A19v2_r01.mp4    the second version of A19, counted from r01 again, in its own tab "A19v2 Animation"; with --same-tab it goes
//                    into A19's tab, shown as v2·r01 there and r02, r03 after it
// Each animation has one count for its storyboards and renders together, so no file name is ever used twice.
//
// A tab is known by its group, which never changes; the name it shows is its newest round's `tab`. So the tab an animation
// starts in as a storyboard becomes "A19 Animation" with the first render, its notes, place and links as they were. Tabs named
// before this ("Animation · A19", "Storyboard · A19", rounds r311, r333) are recognised and carried on, never renamed in place.
import fs from "fs";
import path from "path";

const KINDS = { animation: "Animation", storyboard: "Storyboard" };
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const two = (n) => String(n).padStart(2, "0");

// "A19v2_r12.mp4" -> { full: "A19v2", base: "A19", ver: 2, n: 12, name: "A19v2_r12" }; null for any other name
export function parseName(file) {
  const m = /^(.+?)_r(\d{2,})$/i.exec(path.basename(file).replace(/\.[^.]+$/, "")); if (!m) return null;
  const v = /^(.*[^\s_-])v(\d+)$/i.exec(m[1]), ver = v && +v[2] >= 2 ? +v[2] : 1;
  return { full: m[1], base: ver > 1 ? v[1] : m[1], ver, n: +m[2], name: m[1] + "_r" + m[2] };
}
// what a round is of: its own record, or for one posted before this its tab's name ("Animation · A19", "A19 Storyboard")
export function pieceOf(im) {
  if (im.name && im.piece) return { full: im.piece, kind: im.kind };
  const g = String(im.group || ""), m = /^(animation|storyboard)\s*[·:-]\s*(.+)$/i.exec(g), z = /^(.+?)\s+(animation|storyboard)$/i.exec(g);
  return m ? { full: m[2].trim(), kind: m[1].toLowerCase() } : z ? { full: z[1].trim(), kind: z[2].toLowerCase() } : null;
}
const groupOf = (im) => im.group || im.id;
const roundsOf = (images, full) => images.filter((im) => { const p = pieceOf(im); return p && same(p.full, full); });
const last = (l) => l.reduce((a, im) => (!a || (im.added || "") >= (a.added || "") ? im : a), null);
const isKind = (kind) => (im) => pieceOf(im).kind === kind;

// Where a new round goes and what it is called: { name, label, piece, kind, group, tab, closes?, for? }. Throws in words when the
// file's name can't be used.
export function nameRound(images, file, kind, sameTab = false) {
  const p = parseName(file), base = path.basename(file);
  if (!KINDS[kind]) throw new Error('--as is "animation" or "storyboard".');
  if (!p) throw new Error(`${base}: name it <animation>_rNN, such as A19_r12 (a second version: A19v2_r01). --next <animation> gives the next free name.`);
  const mine = roundsOf(images, p.full), named = mine.filter((im) => im.name), top = Math.max(0, ...named.map((im) => parseName(im.name).n));
  if (p.n <= top) throw new Error(`${base}: ${p.full} is at r${two(top)} on this board already. Name it ${p.full}_r${two(Math.max(top, mine.length) + 1)}.`);
  if (sameTab && p.ver < 2) throw new Error("--same-tab is for a second version of an animation (A19v2_r01), to put it in the first one's tab.");
  // a version once put in the first one's tab stays there
  const first = p.ver > 1 ? roundsOf(images, p.base) : [], homes = new Set(first.map(groupOf)), shared = p.ver > 1 && first.length > 0 && (sameTab || mine.some((im) => homes.has(groupOf(im))));
  const all = shared ? first.concat(mine) : mine, who = shared ? p.base : p.full;
  const anim = last(all.filter(isKind("animation"))), boards = all.filter(isKind("storyboard")), main = anim ? groupOf(anim) : "";
  const side = last(boards.filter((im) => groupOf(im) !== main));       // a storyboard made again, in a tab of its own
  const group = kind === "animation" ? main || (side ? groupOf(side) : who) : side ? groupOf(side) : main ? who + " Storyboard" : who;
  const opens = shared && !mine.some((im) => groupOf(im) === group);     // the first of its version in this tab says which version it is
  const out = { name: p.name, label: (opens ? "v" + p.ver + "·" : "") + "r" + two(p.n), piece: p.full, kind, group, tab: who + " " + KINDS[kind] };
  if (kind === "storyboard" && main && group !== main) out.for = main;
  if (kind === "animation") {                                            // the animation is up: its storyboard tabs close by themselves
    const closes = [...new Set(boards.map(groupOf))].filter((g) => g !== group && isKind("storyboard")(last(images.filter((im) => groupOf(im) === g))));
    if (closes.length) out.closes = closes;
  }
  return out;
}
// A tab about to be made by name (--group "Animation · A26") for an animation whose storyboard has a tab here and which has no
// animation tab yet: that storyboard tab, where the render belongs. Null when there is none.
export function boardTabFor(images, group) {
  const p = images.some((im) => groupOf(im) === group) ? null : pieceOf({ group }); if (!p || p.kind !== "animation") return null;
  const l = roundsOf(images, p.full), b = last(l.filter(isKind("storyboard")));
  return b && !l.some(isKind("animation")) ? { tab: groupOf(b), full: p.full } : null;
}
// every tab an animation has: its rounds' notes are read together before a new one is posted
export const tabsOf = (images, full) => { const p = parseName(full + "_r00"); return [...new Set([...roundsOf(images, p.full), ...(p.ver > 1 ? roundsOf(images, p.base) : [])].map(groupOf))]; };

// The next free name of an animation: after its highest number on the board and among the project's files. Rounds from before these
// names count too, so its count goes on instead of starting over beside them.
export function nextName(images, full, folder) {
  let top = roundsOf(images, full).length, seen = 0;
  for (const im of roundsOf(images, full)) if (im.name) top = Math.max(top, parseName(im.name).n);
  const walk = (dir, deep) => {
    let l; try { l = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of l) {
      if (++seen > 400000) return;
      if (e.isDirectory()) { if (deep < 12 && !e.name.startsWith(".") && e.name !== "node_modules") walk(path.join(dir, e.name), deep + 1); }
      else { const p = parseName(e.name); if (p && same(p.full, full)) top = Math.max(top, p.n); }
    }
  };
  if (folder) walk(folder, 0);
  return full + "_r" + two(top + 1);
}
