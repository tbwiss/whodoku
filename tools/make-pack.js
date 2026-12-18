// node tools/make-pack.js tools/spec-classic.json packs/classic.js
// Generates every case in the spec and writes a pack file the game loads.
const fs = require('fs');
const {generate} = require('./gen.js');
const [,, specFile, outFile] = process.argv;
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
const out = [];
spec.cases.forEach((cs, idx) => {
  let best = null;
  for(let s = 1; s < 60 && !best; s++){
    const r = generate(cs, (idx + 1) * 100003 + s * 7919);
    if(!r) continue;
    if(cs.maxLevel !== undefined && r.grade.level > cs.maxLevel) continue;
    if(cs.diff === 'Hard' && r.grade.l3 > 70) continue;
    best = r;
  }
  if(!best) throw new Error('could not generate ' + cs.id);
  const C = best.C;
  C.people.find(p => p.v).name = cs.victim.en;
  out.push(Object.assign({id: cs.id, diff: cs.diff, title: cs.title, blurb: cs.blurb, victim: cs.victim}, C));
  console.log(cs.id, cs.diff, C.n + '×' + C.n, 'level', best.grade.level, 'steps', best.grade.l3, C.people.map(p => p.clue && p.clue.k).join(','));
});
const head = `/*\n  Whodoku case pack: "${spec.title.en}".\n  Made by tools/make-pack.js from ${specFile.split('/').pop()} and checked with tools/check-pack.js:\n  every case has exactly one solution and can be solved without guessing.\n*/\n`;
const body = `(window.WHODOKU_PACKS = window.WHODOKU_PACKS || []).push({\n  id: ${JSON.stringify(spec.id)},\n  order: ${spec.order || 1},\n  title: ${JSON.stringify(spec.title)},\n  blurb: ${JSON.stringify(spec.blurb)},\n  cases: [\n${out.map(c => '    ' + JSON.stringify(c)).join(',\n')}\n  ],\n});\n`;
fs.writeFileSync(outFile, head + body);
console.log('wrote', outFile);
