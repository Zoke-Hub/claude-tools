// For whoever answers real_run.mjs: waits for the next unanswered question in the given bridge folders and prints its path. Run: node tools/real_run_next.mjs <bridge/id> [<bridge/id> ...]
import fs from 'node:fs';
import path from 'node:path';
const dirs = process.argv.slice(2), end = Date.now() + 100000;
for (;;){
  let open = 0;
  for (const d of dirs){
    if (!fs.existsSync(path.join(d, 'DONE'))) open++;
    const all = fs.existsSync(d) ? fs.readdirSync(d) : [];
    const next = all.filter(f => /\.ask\.txt$/.test(f) && !all.includes(f.replace('.ask.', '.answer.'))).sort();
    if (next.length){ console.log(next.map(f => path.join(d, f).replace(/\\/g, '/')).join('\n')); process.exit(0); }
  }
  if (!open){ console.log('ALL DONE'); process.exit(0); }
  if (Date.now() > end){ console.log('NOTHING YET, run me again'); process.exit(0); }
  await new Promise(r => setTimeout(r, 400));
}
