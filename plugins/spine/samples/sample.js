/* Spine's sample scripts, kept outside the app (Zoke, 2026-12-24): never part of app/, opened only when asked for in the chat.
   open_sample.py lays this file over the newest app/ just before app-boot.js, so the sample always runs in the latest Spine.
   Holds: the long-form and Short samples (sampleState), the showcase scripts (KIT, kitState), their list (SCRIPTS) and two review cards.
   Needs: the app's own names (S, DEMO, DOC, go, applyState, ...). Gives: SAMPLE, the hook app-scripts.js and app-videos.js look for. */
const SAMPLE_EV = 'A sample check, shown only in the sample script.';
const SAMPLE_REVIEW = [
  {id:'r1', set:'house', setName:'Ground rules', rule:'H-WR-02', title:'Make every part\'s first line a hook', from:'Ground', to:'Tested',
   why:'A sample review card: three made-up videos held better where a part opened on a hook.'},
  {id:'r2', set:'house', setName:'Ground rules', rule:'H-SH-02', title:'Write the script first, then draw the hook from it', from:'Ground', to:'Not supported',
   why:'A sample review card: four made-up Shorts did no better with it.'}];
const SAMPLE_CH = OWNK || 'standalone';   // the samples sit under the built-in channel, or under Standalone without one

function sampleState(form){
  const L = form !== 'short';
  const MARKET = 'The global mangosteen market was worth $326 million last year.';
  const ASK_YT = 'Share this with someone who loves fruit, and follow for more stories like this.';
  const hooks = [
    {l:'This fruit costs ₹500, and the farmer who grows it gets ₹20.', why:'The two prices from your body, side by side.', tag:'clash', lock:'So where does the other ₹480 go? I followed one mangosteen from a farm in Kerala to a shop in Mumbai.'},
    {l:'You pay ₹500 for this fruit. The man who grew it got ₹20.', why:'The same clash, said to the viewer, and shorter.', tag:'clash', lock:'Where does the rest of your money go? I followed one mangosteen from a Kerala farm to find out.'},
    {l:'Every ₹500 mangosteen has a ₹480 secret.', why:'Teases where the money goes. Needs a quick reveal.', tag:'hidden workings', lock:'The secret is four pairs of hands between the tree and you. I followed one fruit to count them.'},
    {l:'The priciest fruit in a Mumbai shop costs ₹20 on the tree.', why:'One price, then the twist. Plainer than the clash.', tag:'twist', lock:'Between the tree and the shop, it gets 25 times dearer. I followed one fruit to see who adds what.'},
    {l:'I followed one ₹500 fruit from the tree to the shop.', why:'A journey promise. Calm, but less of a pull.', tag:'journey', lock:'It started on a farm in Kerala, and it changed hands four times before it reached Mumbai.'}];
  const texts = [{t:'₹500 fruit. ₹20 farmer.', why:'The gap as numbers, read before the line is heard.'}, {t:'Who takes the ₹480?', why:'The question the Short answers.'}, {t:'Follow the money', why:'Says what kind of Short it is.'}];
  const parts = [
    {id:0, edge:1, name:'Cold open', sum:'Your street floods every year, and it isn\'t nature\'s fault.', est:1.25},
    {id:1, name:'The drain nobody owns', sum:'Three departments own your drain, and none of them clears it.', est:4},
    {id:2, name:'Concrete everywhere', sum:'How the city drained its lakes.', est:3.75},
    {id:3, name:'Sponsor', sum:'', est:1.5, sp:1},
    {id:4, name:'Who pays when it floods', sum:'What one flood costs one family.', est:4},
    {id:5, name:'The city that fixed it', sum:'The fix exists, and it isn\'t expensive.', est:5.25},
    {id:6, edge:1, name:'Close', sum:'So who should you blame?', est:1.5}].map(p => ({...p, m:p.est}));
  const dates = 'In 1976 the first lake was drained for housing. In 1984 two more went for a bus depot. Through the nineties the pace picked up, and by 2005 most of the old network was gone.';
  const draft = {
    0:{t:'<p>Every monsoon, the same street goes under. Cars float, shops close, and the news calls it a natural disaster.</p><p>It isn\'t. Someone signed off on every part of it.</p>', notes:['Opened on the viewer\'s own street, the stake in the brief.'], checks:[]},
    1:{t:'<p>Ask the city who owns the drain outside your house and you get three answers: the municipal corporation, the state public works department and the development authority. Each one says it\'s another\'s.</p><p>So when it blocks, nobody clears it.</p>',
       notes:['Kept the three departments as a list, because the point is that there are too many.'],
       checks:[{k:'1', c:'a', t:'No real example yet', why:'One named drain and its complaint holds better than "your drain".', tag:'Tested', ev:SAMPLE_EV}]},
    2:{t:`<p>Fifty years ago, this city had hundreds of lakes. Every one of them was a sponge. When the rain came, the water had somewhere to go.</p><p>${dates}</p><p>Today, less than a fifth of the city's land can soak up rain. So when it pours, the water does the only thing it can, and it runs, and it collects, and it rises.</p>`,
       notes:['The outline asked for one engineer; this first pass still reads as dates.', 'Left out the size of the construction industry: market totals lose viewers.'],
       checks:[
        {k:'2', c:'a', t:'History told as a list of dates', why:'Nobody to follow; tell it through the engineer in the outline.', tag:'Lead', ev:SAMPLE_EV, quote:dates, now:'In 1976, a young city engineer signed the order to drain the first lake. Thirty years later, he watched the water come back, through his own front door.'},
        {k:'3', c:'r', t:'Figure not in Facts', why:'"Less than a fifth" has no source yet.', fact:1, quote:'less than a fifth of the city\'s land'},
        {k:'4', c:'g', t:'Three "and"s in one sentence', why:'Hard to say and to follow, unless it\'s for rhythm.', tag:'Ground', ev:'Ground rules voice: one idea a sentence.', quote:'So when it pours, the water does the only thing it can, and it runs, and it collects, and it rises.', now:'So when it pours, the water runs, collects and rises.'}]},
    3:{t:'<p>And the lakes are only half of it. The other half is the bill, and to show you who pays it, a quick word from today\'s sponsor.</p>', notes:['The segue leaves the cost question open, so viewers wait through the read.'], checks:[]},
    4:{t:'<p>One flood costs a family more than a month\'s income: a ruined fridge, missed work, a scooter that won\'t start. And then the water goes down, and everyone forgets until next year.</p>',
       notes:['Kept to one family, so the cost is felt rather than totalled.'],
       checks:[{k:'5', c:'a', t:'Part 4 opens plainly', why:'The first line after a chapter card should hook; plain openings lose viewers.', tag:'Tested', ev:SAMPLE_EV, quote:'and everyone forgets until next year.', now:'and everyone forgets until next year. Except one city, which decided not to.'}]}};
  Object.values(draft).forEach(d => d.checked = flatOf(d.t));
  const plat = () => ({hooks:[0], text:0, edit:{}, fresh:{}, done:{}});
  return {S:{target:22, sponsor:true, spMode:'segue', sTarget:75, plat:['yt']},
    brief: L ? {title:'Why every monsoon floods our cities', question:'Who is actually responsible when a city floods?', oneThing:'', stake:'Your street floods every year, and no one is ever blamed.', people:[], notes:[]}
             : {title:'The fruit that sells for ₹500 a piece', question:'', oneThing:'Most of what you pay for a fruit goes to the middlemen, not the farmer.', stake:'', people:[], notes:[], job:'reach'},
    res:{long:['How many lakes the city had in 1970, and how many now','Who signed off the first drained lake','One city that fixed its flooding, and how'], short:['What a farmer is paid per mangosteen','How many hands the fruit passes through']},
    start:{input: L ? 'Why do Indian cities flood every monsoon?' : 'Why a mangosteen costs ₹500 in Mumbai', kind:'a topic', kindSet:false, used:true},
    angles:[
      {q:'The drain that nobody owns', qq:'Who is actually responsible when a city floods?', stake:'Your street floods every year and no one is blamed.', now:'Monsoon season; a new drainage plan in the news.', own:'A made-up video: held above the usual.', t:['Why every monsoon floods our cities','Nobody owns the drain outside your house','I tried to find who\'s to blame for the floods'], thread:[]},
      {q:'We paved over the lakes', qq:'Where did the water used to go?', stake:'The mall you shop in sits on the old lake.', now:'Satellite maps of lost lakes are newly public.', own:'A made-up video: held well in its first half.', t:['We paved over the lakes, and now we drown','The lakes under your city','Where did all the lakes go?'], thread:[]},
      {q:'One city that stopped flooding', qq:'What did it do that the others didn\'t?', stake:'The fix exists, and it isn\'t expensive.', now:'Its plan passed a full monsoon test this year.', own:'None on a fix: a gap in the channel.', t:['The Indian city that stopped flooding','How one city beat the monsoon','This city fixed floods for less than a flyover'], thread:[]}],
    pick:[0, 0, 0], sel:0, adis:[], tdel:[],
    parts, sSel:2, oSel:2, wSel:2, nextId:7,
    O:[
      {id:0, st:'agreed', pts:['The same street goes under every monsoon','The news calls it natural; it isn\'t','Someone signed off on every part of it'], notes:['Opens on the viewer\'s own street: the stake in the brief.']},
      {id:1, st:'agreed', pts:['Three departments own one drain','Each says it belongs to another','So when it blocks, nobody clears it','One real complaint, followed to its dead end'], notes:['A named drain and complaint make the claim concrete.']},
      {id:2, st:'open', pts:['The city once had hundreds of lakes, each a sponge','One engineer signed off the first drained lake, in 1976','The rest went for housing and depots, one by one','Today little of the land can soak up rain'], notes:['History carried by one person, not a list of dates.','Leaves the cost for part 3.']},
      {id:3, st:'agreed', pts:['Leave the cost question open into the sponsor'], notes:['The open question carries viewers through the read.']},
      {id:4, st:'open', pts:['What one flood costs one family','The fridge, the missed work, the scooter','And then everyone forgets, except one city'], notes:['One family, so the cost is felt rather than totalled.','Ends pointing at part 4.']},
      {id:5, st:'open', pts:[], notes:[]},
      {id:6, st:'open', pts:[], notes:[]}],
    draft, done:{}, take:{}, kept:{},
    cideas:{0:['Cold open', 'Every monsoon, the same street'], 1:['The drain nobody owns', 'Three owners, nobody cleaning', 'Who owns your drain?'], 2:['Concrete everywhere', 'Where the lakes went', 'The city that drank its lakes'],
      4:['Who pays when it floods', 'The bill for one flood', 'What a flood costs one family'], 5:['The city that fixed it', 'How one city stopped flooding', 'The cheap fix'], 6:['So who should you blame?', 'Close']}, cdel:[],
    ss:{sel:'h1', yt:plat(), ig:plat()}, hooksShown:{yt:3, ig:3}, hdis:[], tdis:[],
    hooks:{yt:hooks, ig:JSON.parse(JSON.stringify(hooks))}, texts:{yt:texts, ig:JSON.parse(JSON.stringify(texts))},
    base:{opening:'', body:'First stop, the trader at the farm gate. Then a cold truck, two wholesalers and an import label that isn\'t true. ' + MARKET + ' Every hand takes a cut, and the fruit is still picked by the same family that planted the tree.',
      turn:'Here\'s the part no one tells you: the farmer could sell direct tomorrow. One thing stops him.', close:'A cold truck costs more than his whole harvest. ' + ASK_YT,
      notes:['Followed one fruit from farm to shop, so the money has a path to trace.', 'Each lock-in is written for its own hook; the body after it is shared.']},
    checks:{
      yt:[
        {id:'y1', part:'text', find:'₹500 fruit. ₹20 farmer.', t:'Text hook repeats the spoken hook', tag:'Sample', ev:SAMPLE_EV, why:'The voice already gives both numbers. Put the question on screen instead.', now:'Who takes the ₹480?'},
        {id:'y2', part:'h2', t:'A teaser hook needs its reveal fast', tag:'Sample', ev:SAMPLE_EV, why:'Name the secret in the first line of the lock-in.', now:'Every ₹500 mangosteen hides four middlemen.'},
        {id:'y3', part:'body', find:MARKET, t:'Market-size figure', tag:'Tested', ev:SAMPLE_EV, why:'Viewers leave while an industry total is said.', now:'One mangosteen passes through four hands before it reaches you.'},
        {id:'y4', part:'close', find:ASK_YT, t:'Two asks at the end, about 4.5 s', tag:'Tested', ev:SAMPLE_EV, why:'Every second of asking loses viewers. End on the payoff.', now:'So the fruit waits for the middlemen, and you pay ₹500.'}],
      ig:[
        {id:'i1', part:'h0', t:'Say the number first', tag:'Sample', ev:SAMPLE_EV, why:'Reels are often watched muted at first. Lead with the ₹500.', now:'₹500 for this fruit, and the farmer who grows it gets ₹20.'},
        {id:'i2', part:'body', find:MARKET, t:'Market-size figure', tag:'Sample', ev:SAMPLE_EV, why:'The same as on YouTube: an industry total loses viewers.', now:'One mangosteen passes through four hands before it reaches you.'},
        {id:'i3', part:'close', find:ASK_YT, t:'Ask to save, not to share', tag:'Sample', ev:SAMPLE_EV, why:'On Instagram, saves and follows move together. Give a reason to save.', now:'Save this for the next time a fruit costs ₹500.'}]},
    facts:[
      {id:'f1', part:2, quote:'less than a fifth of the city\'s land can soak up rain', need:'The city\'s land-use survey', status:'unchecked'},
      {id:'f2', part:2, quote:'built for a city a third of this size', need:'The drainage plan\'s design population', status:'unchecked'},
      {id:'f3', part:2, quote:'hundreds of lakes', need:'A lake survey from the 1970s', status:'partly', note:'Source says 262'},
      {id:'f4', part:2, quote:'First lake drained for housing in 1976', need:'', status:'true'}],
    nextK:6, nextF:5};
}
const KIT = [{"f": "long", "title": "Why every monsoon floods our cities", "ver": "v07", "len": 12, "parts": [{"name": "Hook", "html": "<p>Every year, the same street goes under. Same week, same knee-deep water, same photos on the news. So why does a city that knows the rain is coming still drown in it?</p>"}, {"name": "The water has nowhere to go", "html": "<p>A city is a giant roof. Concrete, tar and tin don't drink; they pour. In 1970 a third of the city could soak up rain. Today it's barely a tenth.</p><p>[VISUAL: map, green patches shrinking decade by decade]</p>"}, {"name": "The drains were built for a smaller city", "html": "<p>The main drains were sized for 25 mm of rain an hour. A heavy monsoon hour now brings more than double that.</p><p>[VISUAL: pipe cross-section filling past its line]</p>"}, {"name": "We built on the lakes", "html": "<p>Old maps show hundreds of lakes. Many are now bus depots, housing colonies and malls, and the water still remembers where they were.</p><p>[VISUAL: old map dissolving into today's satellite view]</p>"}, {"name": "What actually works", "html": "<p>Sponge parks, open channels, and simply not paving everything. Cities that did it flood for hours, not days.</p>"}, {"name": "Close", "html": "<p>The rain isn't the problem. Where we've asked it to go is.</p>"}]}, {"f": "short", "title": "The fruit that sells for ₹500 a piece", "ver": "v03", "len": 45, "hook": "This mango costs more than your lunch. Here's why.", "body": "It's grown on one hillside, and only 40 trees make the cut. Each fruit is wrapped in paper on the tree, by hand, for weeks. Half of them never make it to the box.", "turn": "So you're not paying for a mango. You're paying for the ones that didn't make it.", "close": "Follow for the next thing that costs too much."}, {"f": "long", "title": "Every app is getting worse, on purpose", "ver": "v04", "len": 18, "parts": [{"name": "Hook", "html": "<p>The app you loved five years ago didn't get worse by accident. It was a plan, and it has a name.</p>"}, {"name": "Good to users", "html": "<p>First, the platform is great to you. Cheap, fast, no ads. It needs you to show up.</p>"}, {"name": "Good to business", "html": "<p>Then it turns to the sellers and advertisers, and you start paying with your attention.</p>"}, {"name": "Good to shareholders", "html": "<p>Finally it squeezes everyone at once. Shrinkflation for software.</p><p>[VISUAL: two packs, same price, one lighter: ₹0.24 a gram]</p>"}, {"name": "Close", "html": "<p>What can you do? Leave early, pay for things that don't need your attention, and notice the pattern.</p>"}]}];   // the showcase's three sample scripts (2026-12-07), shown as written
function kitState(i){   // a showcase script, opened like the others: never saved
  const k = KIT[i], x = sampleState(k.f), note = 'Sample script ' + k.ver + ', shown as written.';
  if (k.f === 'long'){
    const n = k.parts.length, est = Math.round(k.len / n * 4) / 4;
    x.S.target = k.len; x.S.sponsor = false;
    x.brief = {title:k.title, question:'', oneThing:'', stake:'', people:[], notes:[note]};
    x.parts = k.parts.map((p, j) => ({id:j, name:p.name, sum:'', est, m:est, ...(j === 0 || j === n - 1 ? {edge:1} : {})}));
    x.O = k.parts.map((p, j) => ({id:j, st:'agreed', pts:[], notes:[]}));
    x.draft = {}; k.parts.forEach((p, j) => { x.draft[j] = {t:p.html, notes:j ? [] : [note], checks:[]}; x.draft[j].checked = flatOf(p.html); });
    x.sSel = x.oSel = x.wSel = 0; x.nextId = n; x.cideas = {};
  } else {
    const h = [{l:k.hook, why:note, tag:'Sample', lock:''}], plat = () => ({hooks:[0], text:-1, edit:{}, fresh:{}, done:{}});
    x.S.sTarget = k.len;
    x.brief = {title:k.title, question:'', oneThing:k.turn, stake:'', people:[], notes:[note], job:'reach'};
    x.hooks = {yt:h, ig:JSON.parse(JSON.stringify(h))}; x.texts = {yt:[], ig:[]}; x.hooksShown = {yt:1, ig:1};
    x.ss = {sel:'body', yt:plat(), ig:plat()};
    x.base = {opening:'', body:k.body, turn:k.turn, close:k.close, notes:[note]};
  }
  x.checks = {yt:[], ig:[]}; x.facts = []; x.nextK = 1; x.nextF = 1;
  return x;
}
const SCRIPTS = [   // the sample's My scripts list, shown on the start page
  {ch:SAMPLE_CH, t:'Why every monsoon floods our cities', f:'long', go:'write', st:'Sample · v07', when:'Sample', kit:0},
  {ch:SAMPLE_CH, t:'The fruit that sells for ₹500 a piece', f:'short', pl:'yt', go:'s-script', st:'Sample · v03', when:'Sample', kit:1},
  {ch:SAMPLE_CH, t:'Every app is getting worse, on purpose', f:'long', go:'write', st:'Sample · v04', when:'Sample', kit:2},
  {ch:SAMPLE_CH, t:'Why every monsoon floods our cities', f:'long', go:'write', st:'Write', open:4, when:'Today'},
  {ch:SAMPLE_CH, t:'The fruit that sells for ₹500 a piece', f:'short', pl:'yt', go:'s-script', st:'Script', open:1, when:'Today'},
  {ch:SAMPLE_CH, t:'Who really owns India\'s water?', f:'long', go:'outline', st:'Outline', open:2, when:'Yesterday'},
  {ch:SAMPLE_CH, t:'The app that knows when you\'ll quit', f:'short', pl:'yt', go:'s-script', st:'Script', when:'Yesterday'},
  {ch:'standalone', t:'A wedding speech for my brother', f:'long', go:'outline', st:'Outline', when:'Last week'},
  {ch:'standalone', t:'Pitch video for a small bakery', f:'short', pl:'yt', go:'s-script', st:'Script', when:'Last week'},
];

function openSample(form, hash, kit){
  saveNow(); stopJobs(); DEMO = true; S.form = form === 'short' ? 'short' : 'long';
  DOC = {id:null, channel:S.channel, form:S.form, title:'', stage:'start', created:0, updated:0};
  applyState(kit != null && kit !== '' ? kitState(+kit) : sampleState(S.form)); VERS = []; SAVE = 'new'; store.set('ss-open', '');
  afterOpen(); go(hash || (S.form === 'short' ? 's-script' : 'write'));
}

SAMPLE = {
  review: SAMPLE_REVIEW, state: sampleState, open: openSample,
  home(note){   // the sample's own My scripts list
    note.hidden = false; note.textContent = 'These are sample scripts. Nothing you change here is saved.';
    const rows = SCRIPTS.filter(s => s.ch === S.channel);
    $('#homeList').innerHTML = !rows.length ? emptyHome('No scripts for ' + esc(CHANNELS[S.channel]) + ' yet') :
      '<div class="row head"><span>Title</span><span>Form</span><span>Stage</span><span>Edited</span></div>' +
      rows.map(s => `<button class="row" data-sample="${s.f}:${s.go}${s.kit != null ? ':' + s.kit : ''}"><span class="t">${esc(s.t)}</span><span class="m">${FORMN[s.f]}${s.pl ? s.pl.split(' ').map(x => ico(x === 'yt' ? 'yt' : 'ig')).join('') : ''}</span><span class="m">${esc(s.st)}${s.open ? ` <span style="color:var(--amber)">· ${s.open} open</span>` : ''}</span><span class="m">${esc(s.when)}</span></button>`).join('');
  },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-sample]'); if (b){ const [f, g, k] = b.dataset.sample.split(':'); openSample(f, g, k); } });
