/* RollCall · by Zoke. The live link while a phone is a set's camera, and handing a request to Claude.
   Holds: what the phone says about 30 times a second (which set and camera, where it is, whether it records), and hearing it on the other open screens. Nothing here is kept: a finished move is saved like everything else. Also: sending a request into the Claude chat open beside the page.
   Needs: claude.ai's `room` (dev/mockdb.js stands in for it on localhost with ?mock).
   Gives: tell(state or null), watchPhone(callback, choose) which returns a stop function (choose picks one of the phones that are on, newest first); readyClaude(), sendToClaude(data, done(ok)), which is false when no chat can take it. */
let room;
const link = () => room ||= (async () => { try { return await window.claude?.use?.('room') || null; } catch { return null; } })();
let was = '';
export async function tell(s) { const r = await link(); if (!r) return false; const j = JSON.stringify(s); if (j === was) return true; was = j; r.presence({ phone: s }).catch(() => {}); return true; }
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every(v => typeof v === 'number' && isFinite(v)), word = v => typeof v === 'string' && v.length < 60;
function clean(s) {                                      // what other screens send is checked before it is used
  if (!s || typeof s !== 'object' || !word(s.set) || !word(s.cam)) return null; const on = s.on === true && nums(s.p, 3) && nums(s.q, 4);
  return { set: s.set, cam: s.cam, on, p: on ? s.p : null, q: on ? s.q : null, t: typeof s.t === 'number' && s.t >= 0 && s.t < 1e4 ? s.t : 0, rec: s.rec === true, play: s.play === true };
}
export function watchPhone(fn, choose) {
  let stop = () => {}, over = false, had = false;
  link().then(r => { if (!r || over) return; stop = r.onPeers(({ peers }) => { const p = peers.filter(x => !x.sameTab && x.presence?.phone).sort((a, b) => b.updatedAt - a.updatedAt).map(x => clean(x.presence.phone)).filter(Boolean), s = choose(p) || null; if (s || had) fn(s); had = !!s; }, () => fn(null)); });
  return () => { over = true; stop(); };
}

/* Sending to Claude has to happen in the click itself, so whether a chat can take it is asked beforehand: when a set opens, when the
   request box is entered, and after every send. Claude shows what is about to be sent and asks first. */
let chat = null;
export async function readyClaude() { const r = await link(); let can = ''; try { can = await r?.canSendToClaudeSession?.(); } catch {} chat = can === 'available' || can === 'available_if_summoned' ? r : null; }
export function sendToClaude(data, done) {
  if (!chat) return false; const plain = v => typeof v === 'string' ? v.replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim() : v, d = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, plain(v)]));
  let p; try { p = chat.sendToClaudeSession(d, { deliver: 'send', attachPresence: false, onStatus: s => { if (s.state === 'failed') done(false); } }); } catch { return false; }
  p.then(() => done(true), () => done(false)).finally(readyClaude); return true;
}
