/* Spine page, state: the page's names and helpers ($, esc, ico), the theme, the open script's state (S, SET, captureState, applyState, blankState). */
const APP = 'Spine';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mmss = m => { const s = Math.round(m * 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const wpm = () => S.pace * 60;   // spoken words a minute
const ico = (id, cls = 'i sm') => `<svg class="${cls}"><use href="#i-${id}"/></svg>`;
document.title = APP; $('#appName').textContent = APP;

/* ---------- theme: System (default), Light, Dark; kept in this browser ---------- */
const store = { get(k){ try { return localStorage.getItem(k); } catch { return null; } }, set(k, v){ try { localStorage.setItem(k, v); } catch {} } };
function setTheme(t){ document.documentElement.dataset.theme = t; store.set('ss-theme', t); $$('[data-theme-set]').forEach(b => b.classList.toggle('on', b.dataset.themeSet === t)); }
setTheme(store.get('ss-theme') || 'system');

/* ---------- core (core.js), the two writing engines, and the open script ---------- */
const CS = window.SpineCore || null;
const eng = n => { const e = window[n]; if (!e) throw Object.assign(new Error('The writing engine didn\'t load. Reload the page, then try again.'), {code:'engine'}); return e; };
const LONG = () => eng('SpineLong'), SHORT = () => eng('SpineShorts');
// the channel built into this edition (channel-own.js), or none: its key is '' then, which no channel has
const OWN = window.SpineOwn || null, OWNK = OWN ? OWN.k : '';
const isOwn = k => !!OWN && k === OWNK, ownRule = r => !!OWN && String((r && r.set) || '').startsWith(OWNK + '-');
const S = {lang:'English', channel:OWNK || 'standalone', form:'long', target:22, sponsor:false, spMode:'segue', sTarget:75, pace:2.9, plat:new Set(['yt'])};
const DEFAULTS = {target: 22, sTarget: 75, pace: 2.9};   // long-form: median since June 2026; Shorts: Zoke's choice; pace: the average of the long-form (2.7) and Shorts (3.1) transcripts
const SET = {maxTier:'complex', target:DEFAULTS.target, sTarget:DEFAULTS.sTarget, pace:DEFAULTS.pace, studio:null, rv:{}, apply:[], ground:[], groundNo:[], groundCand:null, shared:[], train:[], trainProps:[], trained:[], speech:{}};
// saved settings: Writing defaults, the strongest Claude level, the Studio export summary and the rule changes decided; ground: channel rules made ground rules;
// groundNo: candidates put off with Not now; groundCand: Claude's last comparison, kept until the rules change; shared: channel rules shared with chosen channels
const platName = () => [...S.plat].map(x => x === 'yt' ? 'YouTube' : 'Instagram').join(' + ');
const CHANNELS = { ...(OWN ? {[OWNK]: OWN.name} : {}), standalone: 'Standalone scripts' };
const NEWCH = {};   // channels added here: {name, yt, ig, csv, curves}
let SAVING = null, WHY_UNSAVED = '';   // null until the page's capabilities resolve
let DOC = null;     // the open script: {id, channel, form, title, stage, created, updated}
let SAMPLE = null;  // the sample scripts, only in a copy opened by ../samples/open_sample.py: {home, open, state, review}
let DEMO = false;   // a sample script is open: never saved
let LIST = [], VERS = [];   // saved scripts (every channel); the open script's versions, newest first
// the script's state: captureState() and applyState() cover all of it
const BRIEF = {}, RES = {long:[], short:[]}, START = {};
const ANGLES = [], pick = []; let sel = 0, thr = 0;
const ASETS = {}, JOBST = {growth:null, reach:null};   // C2: the angles of the tabs not on screen ('long', 'short:growth', 'short:reach'); each Short job's own state
const adis = new Set(), tdel = new Set();   // angles and title options removed with ×
const PARTS = []; let sSel = -1, nextId = 0;
const SALTS = [], SDISC = [];   // other structures offered as options (note 30); the Structure's Discuss thread
const O = []; let oSel = -1;
let wSel = -1; const kept = {}, take = {}, done = {}, undo = {};
const DRAFT = {}, CIDEAS = {}, cOpen = {}, cdel = new Set();
const PLAT = {yt: {name:'YouTube Shorts', short:'YouTube'}, ig: {name:'Instagram reels', short:'Instagram'}};
const HOOKS = {yt:[], ig:[]}, TEXTS = {yt:[], ig:[]}, BASE = {opening:'', body:'', turn:'', close:'', notes:[]};
const hooksShown = {yt:0, ig:0};
const hdis = new Set(), tdis = new Set();   // 'platform:index' of hook and text-hook suggestions removed with ×
const mkPlat = () => ({hooks:[], text:-1, edit:{}, fresh:{}, done:{}});
const SS = {sel:'text', yt:mkPlat(), ig:mkPlat()};
const CHECKS = {yt:[], ig:[]};
const FACTS = []; let nextK = 1, nextF = 1;
const blankVid = () => ({link:'', at:0, d7:null, d28:null});
const VID = blankVid();   // the posted video: its link, when it was linked, and the day 7 / day 28 curve results

function stateJSON(){
  return JSON.stringify({S:{target:S.target, sponsor:S.sponsor, spMode:S.spMode, sTarget:S.sTarget, plat:[...S.plat], lang:S.lang},
    brief:BRIEF, res:RES, start:START, angles:ANGLES, pick, sel, adis:[...adis], tdel:[...tdel],
    parts:PARTS, sSel, oSel, wSel, nextId, O, draft:DRAFT, done, take, kept, cideas:CIDEAS, cdel:[...cdel],
    ss:SS, hooksShown, hdis:[...hdis], tdis:[...tdis], hooks:HOOKS, texts:TEXTS, base:BASE, checks:CHECKS, facts:FACTS, vid:VID, nextK, nextF, asets:ASETS, jobs:JOBST, salts:SALTS, sdisc:SDISC});
}
const captureState = () => JSON.parse(stateJSON());
const refill = (a, src) => a.splice(0, a.length, ...(src || []));
const reset = (o, src) => { Object.keys(o).forEach(k => delete o[k]); Object.assign(o, src || {}); };
const refillSet = (s, src) => { s.clear(); (src || []).forEach(v => s.add(v)); };
function applyState(src){
  const x = {...blankState(), ...JSON.parse(JSON.stringify(src || {}))};
  Object.assign(S, {target:x.S.target, sponsor:x.S.sponsor, spMode:x.S.spMode, sTarget:x.S.sTarget, lang:x.S.lang || 'English'}); S.plat = new Set(x.S.plat && x.S.plat.length ? x.S.plat : ['yt']);
  reset(BRIEF, x.brief); reset(RES, {long:[], short:[], ...x.res}); reset(START, x.start);
  RES.long = RES.long.map(resItem); RES.short = RES.short.map(resItem);   // older scripts kept research items as plain text
  refill(SALTS, x.salts); refill(SDISC, x.sdisc); reset(ASETS, x.asets); JOBST.growth = (x.jobs || {}).growth || null; JOBST.reach = (x.jobs || {}).reach || null;
  refill(ANGLES, x.angles); refill(pick, x.pick); sel = x.sel; refillSet(adis, x.adis); refillSet(tdel, x.tdel);
  refill(PARTS, x.parts); sSel = x.sSel; oSel = x.oSel; wSel = x.wSel; nextId = x.nextId; refill(O, x.O);
  reset(DRAFT, x.draft); reset(done, x.done); reset(take, x.take); reset(kept, x.kept); reset(CIDEAS, x.cideas); refillSet(cdel, x.cdel);
  SS.sel = x.ss.sel; SS.yt = {...mkPlat(), ...x.ss.yt}; SS.ig = {...mkPlat(), ...x.ss.ig};
  reset(hooksShown, x.hooksShown); refillSet(hdis, x.hdis); refillSet(tdis, x.tdis);
  reset(HOOKS, {yt:[], ig:[], ...x.hooks}); reset(TEXTS, {yt:[], ig:[], ...x.texts}); igTexts(); reset(BASE, {notes:[], ...x.base}); reset(CHECKS, {yt:[], ig:[], ...x.checks});
  refill(FACTS, SpineExport.migrateFacts(x.facts)); reset(VID, {...blankVid(), ...x.vid}); nextK = x.nextK; nextF = x.nextF;
  reset(undo); reset(cOpen);
}
// Instagram keeps one set of text hooks per trial reel: TEXTS.ig[hook], SS.ig.text[hook], SS.ig.edit['t' + hook] (note 45)
function igTexts(){
  const P = SS.ig, T = TEXTS.ig;
  if (!Array.isArray(T)){ TEXTS.ig = Object.keys(T || {}).reduce((a, k) => (a[+k] = T[k], a), []); }
  else if (T.some(x => x && !Array.isArray(x))){
    const old = T.filter(x => x && !Array.isArray(x)), pick = typeof P.text === 'number' ? P.text : -1, per = [], txt = {};
    P.hooks.forEach(i => { per[i] = old.map(x => ({...x})); txt[i] = pick; if ('text' in P.edit) P.edit['t' + i] = P.edit.text; });
    delete P.edit.text; delete P.fresh.text; TEXTS.ig = per; P.text = txt;
    [...tdis].filter(k => /^ig:\d+$/.test(k)).forEach(k => tdis.delete(k));
  }
  if (!P.text || typeof P.text !== 'object') P.text = {};
}
function blankState(){
  return {S:{target:SET.target, sponsor:false, spMode:'segue', sTarget:SET.sTarget, plat:['yt'], lang:'English'},
    brief:{title:'', question:'', oneThing:'', stake:'', people:[], notes:[]}, res:{long:[], short:[]},
    start:{input:'', kind:'a topic', kindSet:false, used:false}, angles:[], pick:[], sel:0, adis:[], tdel:[],
    parts:[], sSel:-1, oSel:-1, wSel:-1, nextId:0, O:[], draft:{}, done:{}, take:{}, kept:{}, cideas:{}, cdel:[],
    ss:{sel:'text', yt:mkPlat(), ig:mkPlat()}, hooksShown:{yt:0, ig:0}, hdis:[], tdis:[], hooks:{yt:[], ig:[]}, texts:{yt:[], ig:[]},
    base:{opening:'', body:'', turn:'', close:'', notes:[]}, checks:{yt:[], ig:[]}, facts:[], vid:blankVid(), nextK:1, nextF:1, asets:{}, jobs:{growth:null, reach:null}, salts:[], sdisc:[]};
}
const resItem = x => typeof x === 'string' ? {t:x} : {...x, t:String((x && x.t) || '')};
