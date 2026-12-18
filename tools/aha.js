// Measures how a case plays, using the same step-by-step solver as the hints.
//   direct  : people you can place straight from their own statement (no combining)
//   ahas    : steps that need two or more statements together (or the killer rule)
//   killerAt: how far into the solve (0..1) the killer and victim are both pinned
const E = require('../engine.js');
function aha(C, g){
  g = g || E.propagate(C);
  const ev = g.events, P = C.people.length;
  const vi = C.people.findIndex(p => p.v), ki = C.people.findIndex(p => p.k);
  const direct = ev.filter(e => e.level <= 1 && !e.why.kill && [...e.why.s].every(j => j === e.i)).length;
  const ahas = ev.filter(e => e.level === 3 && (e.why.kill || new Set(e.why.s).size >= 2)).length;
  const at = Math.max(ev.findIndex(e => e.i === vi), ev.findIndex(e => e.i === ki));
  return {direct, ahas, killerAt: P > 1 ? at / (P - 1) : 1, solved: g.solved, l3: g.l3};
}
module.exports = {aha};
