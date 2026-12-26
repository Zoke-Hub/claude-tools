/* RollCall style snapshot: every element's computed style on every page and open panel, hashed per view.
   Run in the page on 127.0.0.1:8787/?mock&dev=<name> (served by Samples/open_sample.py, which opens the sample); compare the returned
   hashes before and after a CSS change. Equal hashes = nothing on screen changed. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const props = ['display', 'position', 'width', 'height', 'margin', 'padding', 'border', 'border-radius', 'background', 'color', 'font', 'gap', 'flex', 'grid-template-columns', 'opacity', 'transform', 'box-shadow', 'overflow', 'z-index', 'top', 'left', 'right', 'bottom', 'text-decoration', 'cursor', 'animation-name', 'transition'];
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  const snap = () => { const out = []; document.querySelectorAll('body *').forEach(e => { if (e.closest('svg') && e.tagName !== 'svg') return; const cs = getComputedStyle(e); out.push(e.tagName + '|' + props.map(p => cs.getPropertyValue(p)).join('|')); }); return { n: out.length, h: hash(out.join('\n')) }; };
  const views = {};
  for (const r of ['projects', 'shots', 'order', 'breakdown', 'day', 'ipad']) { location.hash = '#' + r; await w(400); views[r] = snap(); }
  location.hash = '#shots'; S.ui.shotView = 'list'; render(); await w(300); views.list = snap(); S.ui.shotView = 'cards'; render(); await w(200);
  document.querySelector('[data-open]').click(); await w(600); views.panel = snap(); closeDrawer(); await w(300);
  location.hash = '#breakdown'; await w(300); document.querySelector('[data-act="callsheet"]').click(); await w(300); views.sheet = snap(); document.querySelector('.sheetdlg [data-dlg]').click(); await w(100);
  qrModal(); await w(200); views.qr = snap(); document.querySelector('[data-act="closeqr"]').click();
  location.hash = '#day'; await w(300); document.querySelector('[data-camset]').click(); await w(200); views.camdlg = snap(); document.querySelector('.dlg [data-dlg="no"]').click();
  return JSON.stringify(views);
})();
