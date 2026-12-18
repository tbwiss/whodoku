// node tools/check-pack.js packs/classic.js
// Proves with the game's own rules (engine.js) that every case has exactly one
// solution, that it matches the stored answer, and that it can be solved without guessing.
const fs = require('fs'), E = require('../engine.js'), {aha} = require('./aha.js');
globalThis.window = {};
for(const f of process.argv.slice(2)) new Function('window', fs.readFileSync(f, 'utf8'))(window);
let bad = 0;
for(const pk of window.WHODOKU_PACKS || []) for(const C of pk.cases){
  const truth = C.people.map(p => p.cell);
  const sols = E.solve(C, 3), g = E.propagate(C);
  const errs = [];
  if(C.people.length !== C.n) errs.push('people ≠ n');
  if(C.people.filter(p => p.v).length !== 1 || C.people.filter(p => p.k).length !== 1) errs.push('need one victim and one killer');
  if(sols.length !== 1) errs.push(sols.length + ' solutions');
  else if(sols[0].join() !== truth.join()) errs.push('solution ≠ stored answer');
  if(!g.solved) errs.push('needs guessing');
  const X = E.prep(C), v = C.people.find(p => p.v), k = C.people.find(p => p.k);
  const with_v = C.people.filter(p => !p.v && X.room[p.cell] === X.room[v.cell]);
  if(with_v.length !== 1 || with_v[0] !== k) errs.push('killer rule broken');
  const a = aha(C, g);
  if(a.direct > (C.n >= 7 ? 3 : 2)) errs.push(a.direct + ' people placeable straight from their own statement');
  if(a.ahas < 1) errs.push('no step that combines statements');
  const initials = C.people.map(p => p.name[0]);
  if(new Set(initials).size !== initials.length) errs.push('initials repeat');
  console.log((errs.length ? '✗ ' : '✓ ') + pk.id + '/' + C.id, C.n + '×' + C.n, `direct ${a.direct} · ahas ${a.ahas} · killer clear at ${Math.round(a.killerAt*100)}%`, errs.join('; '));
  bad += errs.length ? 1 : 0;
}
process.exit(bad ? 1 : 0);
