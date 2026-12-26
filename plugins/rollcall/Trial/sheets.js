/* RollCall · by Zoke.
   Holds: the take sheet, call sheet and shot list: their rows, the spreadsheet file, the PDF, the dialog that picks one.
   Needs: core.js, cameras.js, projects.js (saveFile); vendor/jspdf*.js on the first PDF.
   Gives: the sheet dialog, csv, fileBase. */
'use strict';
/* ---------- take sheet and call sheet: rows, spreadsheet (.csv) and PDF ---------- */
function takeSheetRows(d = sh()) {
  const cs = cams(d);
  const head = ['Order', 'Scene', 'Shot', 'Shot name', 'Take', ...cs.map(c => camLabel(c) + ' file'), 'Note', 'Time'];
  const rows = [];
  inOrder().forEach((s, i) => [...d.takes.filter(t => t.shotId === s.id)].sort((a, b) => a.n - b.n)
    .forEach(t => rows.push([i + 1, sceneOf(s).no, s.no, s.title, t.n, ...cs.map(c => takeFiles(t)[c.id] || ''), t.note, t.time])));
  return { head, rows };
}
function callSheetParts(d = sh()) {
  const used = (list, id) => inOrder().filter(s => list === 'locations' ? s.location === id : s[list].includes(id)).map(label).join(' ');
  const camShots = id => inOrder().filter(s => liveShotCams(s, d).some(e => e.cam === id)).map(label).join(' ');
  return [
    { title: 'Actors', head: ['Name', 'Role', 'Call', 'Shots'], rows: d.actors.map(a => [a.name, a.role || '', a.call || '', used('actors', a.id)]) },
    { title: 'Locations', head: ['Name', 'Detail', 'Shots'], rows: d.locations.map(l => [l.name, l.sub || '', used('locations', l.id)]) },
    { title: 'Gear', head: ['Item', 'Packed', 'Shots'], rows: [
      ...cams(d).map(c => { const b = c.body && findIn('gear', c.body); return [[camLabel(c), b?.name, `files ${c.prefix || ''}####, next ${camFile(c)}`].filter(Boolean).join(' · '), b ? (b.packed ? 'Packed' : 'Not packed') : '', camShots(c.id)]; }),
      ...d.gear.filter(g => !cams(d).some(c => c.body === g.id)).map(g => [g.name, g.packed ? 'Packed' : 'Not packed', used('gear', g.id)])] },
    { title: 'Props', head: ['Prop', 'Status', 'Shots'], rows: d.props.map(pr => [pr.name, (pr.status === 'need' ? 'To get' : 'Got') + (pr.link ? ' · ' + pr.link : ''), used('props', pr.id)]) },
  ].filter(x => x.rows.length);
}
/* The shot list: in script order (scene by scene), or in shooting order. */
function shotListRows(d = sh(), inShootOrder) {
  const head = [inShootOrder ? 'Order' : 'Scene', 'Shot', 'Shot name', 'Line', 'Description', 'Cameras', 'Movement', 'Location', 'Actors', 'Props', 'Gear'];
  const list = inShootOrder ? inOrder() : byScript(), names = (k, ids) => ids.map(id => findIn(k, id)?.name).filter(Boolean).join(', ');
  return { head, rows: list.map((s, i) => [inShootOrder ? i + 1 : sceneOf(s).no, label(s), s.title, s.line, s.desc, camsText(s, d).join('\n'), s.move, findIn('locations', s.location)?.name || '', names('actors', s.actors), names('props', s.props), names('gear', s.gear)]) };
}
const fileBase = (d, what) => `${(d.name || 'Project').replace(/[\\/:*?"<>|]+/g, '').trim() || 'Project'} · ${what}`;
let pdfLib = null;
function loadPdf() {
  if (pdfLib) return pdfLib;
  const add = src => new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = () => rej(new Error('could not load ' + src)); document.head.append(el); });
  pdfLib = add('vendor/jspdf.umd.min.js').then(() => add('vendor/jspdf.plugin.autotable.min.js')).then(() => window.jspdf.jsPDF);
  pdfLib.catch(() => { pdfLib = null; });
  return pdfLib;
}
// the PDF's built-in font covers Western European text; anything else is shown as "?"
let pdfLost = false;
const pdfText = v => String(v ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\n\x20-\x7E\xA0-\xFF–—•…€]/g, () => { pdfLost = true; return '?'; });
async function sheetPdf(d, title, parts, landscape) {
  const JsPDF = await loadPdf();
  const doc = new JsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), M = 36;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(pdfText(`${d.name} · ${title}`), M, M + 6);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(110);
  doc.text(pdfText(`Shoot date ${d.date || '-'} · printed ${new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`), M, M + 22);
  doc.setTextColor(0);
  let y = M + 36;
  for (const part of parts) {
    if (part.title) { if (y > doc.internal.pageSize.getHeight() - Math.min(200, 70 + 22 * part.rows.length)) { doc.addPage(); y = M; } doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(pdfText(part.title), M, y + 8); y += 14; }
    doc.autoTable({ startY: y, head: [part.head.map(pdfText)], body: part.rows.map(r => r.map(pdfText)), margin: { left: M, right: M }, tableWidth: W - 2 * M,
      styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 4, overflow: 'linebreak', lineColor: 220, lineWidth: 0.5 },
      headStyles: { fillColor: [238, 106, 53], textColor: [26, 13, 6], fontStyle: 'bold' }, alternateRowStyles: { fillColor: [247, 245, 241] } });
    y = doc.lastAutoTable.finalY + 18;
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140); doc.text(`${i} / ${n}`, W - M, doc.internal.pageSize.getHeight() - 18, { align: 'right' }); }
  return doc.output('blob');
}
async function sheetDownload(kind, as, only, inShootOrder) {
  const d = sh(), take = kind === 'take', shots = kind === 'shots';
  const what = take ? 'Take sheet' : shots ? (inShootOrder ? 'Shooting order' : 'Shot list') : 'Call sheet';
  const parts = take ? [{ title: '', ...takeSheetRows(d) }] : shots ? [{ title: '', ...shotListRows(d, inShootOrder) }] : callSheetParts(d).filter(x => !only || only.includes(x.title));
  if (!parts.length) { toast('Tick at least one section'); return; }
  if (as === 'copy') { ask({ title: what, text: 'Copy it, then paste into Google Sheets or Excel.', copy: parts.map(x => (x.title ? x.title + '\n' : '') + csv([x.head, ...x.rows])).join('\n\n'), cancel: 'Close' }); return; }
  if (as === 'csv') { if (await saveFile(fileBase(d, what) + '.csv', '﻿' + parts.map(x => (x.title ? csv([[x.title]]) + '\n' : '') + csv([x.head, ...x.rows])).join('\n\n'))) toast(`${what} saved`); return; }
  toast(`Making the ${what.toLowerCase()} PDF…`);
  try { pdfLost = false; const blob = await sheetPdf(d, what, parts, take || shots); if (await saveFile(fileBase(d, what) + '.pdf', blob)) toast(pdfLost ? `${what} saved, but the PDF can’t show some letters and has “?” for them. Spreadsheet and Copy keep them.` : `${what} saved as a PDF`); }
  catch (e) { toast('Could not make the PDF: ' + (e?.message || e)); }
}
function sheetDialog(kind, orderOn) {
  const take = kind === 'take', shots = kind === 'shots', what = take ? 'Take sheet' : shots ? 'Shot list' : 'Call sheet', d = sh();
  const secs = take || shots ? [] : callSheetParts(d).map(x => x.title);
  const opt = (k, icon, name, hint) => `<button class="fmt" data-sheet="${k}">${ic(icon, 'i')}<span class="nm">${name}</span><span class="ht">${hint}</span></button>`;
  const { dlg, close } = openDlg(`
    <h3>${what}</h3>
    <p>${take ? 'Every take in shooting order, with each camera’s file.' : shots ? 'Every shot with its line, cameras, movement, location, actors, props and gear.' : 'Actors and call times, locations, gear and props for the day.'}</p>
    ${shots ? `<label class="sec ordtog"><input type="checkbox" ${orderOn ? 'checked' : ''}><span class="cb">${ic('check')}</span><span><b>Shooting order</b><span class="ht">On: in the order you'll film. Off: scene by scene, as in the script.</span></span></label>` : ''}
    ${secs.length ? `<div class="secs"><div class="lbl">Include</div><div class="secgrid">${secs.map(t => `<label class="sec"><input type="checkbox" checked value="${esc(t)}"><span class="cb">${ic('check')}</span>${esc(t)}</label>`).join('')}</div></div>` : ''}
    <div class="lbl">Save as</div>
    <div class="fmts">${opt('pdf', 'download', 'PDF', 'To print or send')}${opt('csv', 'table', 'Spreadsheet', 'Excel or Sheets (.csv)')}${opt('copy', 'list', 'Copy', 'Paste anywhere')}</div>
    <div class="dlg-b"><div class="btn ml" data-dlg="no">Close</div></div>`, 'sheetdlg', what);
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-sheet]');
    if (b) { const only = secs.length ? $$('.secs input:checked', dlg).map(i => i.value) : null; if (only && !only.length) { toast('Tick at least one section'); return; } const ord = !!$('.ordtog input', dlg)?.checked; close(); sheetDownload(kind, b.dataset.sheet, only, ord); }
    else if (e.target.closest('[data-dlg]')) close();
  });
  $('.dlg-scrim').onclick = close;
  $('.fmt', dlg).focus();
}

/* ---------- export ---------- */
const csv = rows => rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
