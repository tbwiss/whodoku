// node tools/make-pack.js tools/spec-classic.json packs/classic.js
// Generates every case in the spec (in parallel, one worker per CPU) and writes a pack file.
// Each case must have one solution, need no guessing, and be built around an aha
// (see the LEVEL rules in gen.js and the measures in aha.js).
const fs = require('fs'), os = require('os'), {fork} = require('child_process');
const {generate} = require('./gen.js');

if(process.argv[2] === '--worker'){
  process.on('message', ({cs, idx}) => {
    for(let s = 1; s < 400; s++){
      const st = {};
      const r = generate(Object.assign({maxAttempts: 300}, cs), (idx + 1) * 100003 + s * 7919, st);
      if(!r) continue;
      if(cs.maxLevel !== undefined && r.grade.level > cs.maxLevel) continue;
      process.send({idx, C: r.C, aha: r.aha, seed: s});
      return;
    }
    process.send({idx, C: null});
  });
  return;
}

const [,, specFile, outFile] = process.argv;
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
// --only id1,id2 regenerates just those cases and keeps the rest of the existing pack
const onlyArg = process.argv.find(a => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice(7).split(',') : null;
const out = [];
if(only){
  globalThis.window = {}; new Function('window', fs.readFileSync(outFile, 'utf8'))(window);
  const old = window.WHODOKU_PACKS.find(p => p.id === spec.id);
  spec.cases.forEach((cs, idx) => { const o = old.cases.find(c => c.id === cs.id); if(o && !only.includes(cs.id)) out[idx] = o; });
}
const queue = spec.cases.map((cs, idx) => ({cs, idx})).filter(j => !only || only.includes(j.cs.id)).sort((a, b) => ({Hard: 0, Medium: 1, Easy: 2}[a.cs.diff] ?? 3) - ({Hard: 0, Medium: 1, Easy: 2}[b.cs.diff] ?? 3));
const t0 = Date.now();
let running = 0;
function next(){
  if(!queue.length){ if(!running) finish(); return; }
  const job = queue.shift(), w = fork(__filename, ['--worker']);
  running++;
  w.on('message', m => {
    const cs = spec.cases[m.idx];
    if(!m.C){ console.error('could not generate', cs.id); process.exit(1); }
    m.C.people.find(p => p.v).name = cs.victim.en;
    out[m.idx] = Object.assign({id: cs.id, diff: cs.diff, title: cs.title, blurb: cs.blurb, victim: cs.victim}, m.C, cs.rev ? {rev: cs.rev} : {});
    console.log(cs.id, cs.diff, m.C.n + '×' + m.C.n, JSON.stringify(m.aha), m.C.people.map(p => p.clue && p.clue.k).join(','), Math.round((Date.now() - t0) / 1000) + 's');
    w.kill(); running--; next();
  });
  w.send(job);
}
for(let i = 0; i < Math.max(1, os.cpus().length); i++) next();
function finish(){
  const head = `/*\n  Whodoku case pack: "${spec.title.en}".\n  Made by tools/make-pack.js from ${specFile.split('/').pop()} and checked with tools/check-pack.js:\n  every case has exactly one solution, can be solved without guessing, and turns on combining statements.\n*/\n`;
  const body = `(window.WHODOKU_PACKS = window.WHODOKU_PACKS || []).push({\n  id: ${JSON.stringify(spec.id)},\n  order: ${spec.order || 1},\n  title: ${JSON.stringify(spec.title)},\n  blurb: ${JSON.stringify(spec.blurb)},\n  cases: [\n${out.map(c => '    ' + JSON.stringify(c)).join(',\n')}\n  ],\n});\n`;
  fs.writeFileSync(outFile, head + body);
  console.log('wrote', outFile);
}
