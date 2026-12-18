/*
  Whodoku rule engine. One file, used by the game page AND by the Node tools,
  so the generator, the uniqueness checker and the game all share the same rules.

  A case:
    n        grid size (n×n). There are exactly n people: the suspects plus the victim.
    room     array of n*n room indexes (cells numbered row by row from 0)
    rooms    [{t: 'kitchen', lab: cell}]  room type and the cell that carries its label
    furn     [{t: 'chair', c: cell}]
    people   [{name, cell, v: 0|1, k: 0|1, clue}]  cell is the solution
  Rules:
    1. Exactly one person in every row and every column.
    2. Nobody stands on blocking furniture (tables, pianos, stoves, desks, bookcases, bathtubs).
       People can be on seats: armchairs, sofas, beds and rugs.
    3. Every statement is true. "Next to" means the square directly left, right, above
       or below, in the same room.
    4. The killer is the only other person in the victim's room.
*/
(function(root){
'use strict';
const SEATS = ['chair','sofa','bed','rug'];
const BLOCKS = ['table','piano','stove','desk','books','bath'];
const isSeat = t => SEATS.includes(t);

function prep(C){
  if(C._x) return C._x;
  const n = C.n, NN = n*n, fat = new Array(NN).fill(null);
  (C.furn||[]).forEach(f => fat[f.c] = f.t);
  const blocked = fat.map(t => !!t && !isSeat(t));
  const nb = [];
  for(let c=0;c<NN;c++){ const r=Math.floor(c/n), k=c%n, a=[]; if(r>0)a.push(c-n); if(r<n-1)a.push(c+n); if(k>0)a.push(c-1); if(k<n-1)a.push(c+1); nb.push(a); }
  const rc = []; C.room.forEach((r,c) => (rc[r] = rc[r] || []).push(c));
  const X = {n, NN, room: C.room, fat, blocked, nb, rc, vi: C.people.findIndex(p => p.v), P: C.people.length};
  Object.defineProperty(C, '_x', {value: X, enumerable: false, configurable: true});
  return X;
}
const row = (X,c) => Math.floor(c/X.n), col = (X,c) => c%X.n;

// Kinds that only look at the speaker's own square.
const UNARY = ['room','notRoom','on','floor','beside','edge'];
// Kinds that compare with one other person q.
const PAIR = ['with','notWith','above','below','leftOf','rightOf'];

/* Is clue cl (said by person i) true for the positions pos (cell or -1)?
   Returns true, false, or null when it can't be decided yet. */
function holds(C, cl, i, pos){
  const X = prep(C), p = pos[i];
  if(!cl) return true;
  if(p < 0) return null;
  const R = X.room;
  switch(cl.k){
    case 'room': return R[p] === cl.r;
    case 'notRoom': return R[p] !== cl.r;
    case 'on': return X.fat[p] === cl.t;
    case 'floor': return !X.fat[p];
    case 'beside': return X.nb[p].some(q => R[q] === R[p] && X.fat[q] === cl.t);
    case 'edge': return cl.e==='top' ? row(X,p)===0 : cl.e==='bottom' ? row(X,p)===X.n-1 : cl.e==='left' ? col(X,p)===0 : col(X,p)===X.n-1;
  }
  if(PAIR.includes(cl.k)){
    const q = pos[cl.q]; if(q < 0) return null;
    switch(cl.k){
      case 'with': return R[q] === R[p];
      case 'notWith': return R[q] !== R[p];
      case 'above': return row(X,p) < row(X,q);
      case 'below': return row(X,p) > row(X,q);
      case 'leftOf': return col(X,p) < col(X,q);
      case 'rightOf': return col(X,p) > col(X,q);
    }
  }
  if(cl.k === 'alone' || cl.k === 'count'){
    let k = 1, unk = 0;
    pos.forEach((c,j) => { if(j===i) return; if(c<0) unk++; else if(R[c]===R[p]) k++; });
    const want = cl.k==='alone' ? 1 : cl.n;
    if(k > want) return false;
    if(!unk) return k === want;
    return k + unk < want ? false : null;
  }
  return false;
}

/* Rule checks that are not statements. Returns a list of problems (empty = fine so far). */
function ruleProblems(C, pos){
  const X = prep(C), out = [];
  const rows = {}, cols = {};
  pos.forEach((c,i) => { if(c<0) return;
    if(X.blocked[c]) out.push({k:'blocked', i});
    (rows[row(X,c)] = rows[row(X,c)] || []).push(i);
    (cols[col(X,c)] = cols[col(X,c)] || []).push(i);
    pos.forEach((d,j) => { if(j>i && d===c) out.push({k:'same', i, j}); });
  });
  Object.entries(rows).forEach(([r,a]) => { if(a.length>1) out.push({k:'row', r:+r, who:a}); });
  Object.entries(cols).forEach(([c,a]) => { if(a.length>1) out.push({k:'col', c:+c, who:a}); });
  const v = pos[X.vi];
  if(v >= 0){
    const inV = pos.filter((c,j) => j!==X.vi && c>=0 && X.room[c]===X.room[v]).length;
    const all = pos.every(c => c>=0);
    if(inV > 1 || (all && inV !== 1)) out.push({k:'killer', n: inV});
  }
  return out;
}

function consistent(C, pos){
  if(ruleProblems(C, pos).length) return false;
  return C.people.every((p,i) => holds(C, p.clue, i, pos) !== false);
}

/* All solutions (up to limit). Backtracking over people, most constrained first.
   After each placement only the statements that can change are re-checked; every
   complete placement is then confirmed with the full rule check (consistent). */
function solve(C, limit = 2){
  const X = prep(C), P = X.P, sols = [];
  const pos = new Array(P).fill(-1);
  const dom = C.people.map((p,i) => { const d = []; for(let c=0;c<X.NN;c++){ if(X.blocked[c]) continue; const t = new Array(P).fill(-1); t[i] = c; if(!p.clue || !UNARY.includes(p.clue.k) || holds(C, p.clue, i, t)) d.push(c); } return d; });
  // who must be re-checked when person i is placed
  const group = C.people.map((p,j) => p.clue && (p.clue.k==='alone' || p.clue.k==='count') ? j : -1).filter(j => j >= 0);
  const watch = C.people.map((_,i) => { const w = new Set([i, ...group]); C.people.forEach((p,j) => { if(p.clue && p.clue.q === i) w.add(j); }); return [...w].filter(j => C.people[j].clue); });
  const order = C.people.map((_,i) => i).sort((a,b) => dom[a].length - dom[b].length);
  const usedR = new Array(X.n).fill(false), usedC = new Array(X.n).fill(false), R = X.room, vi = X.vi;
  const ok = i => {
    for(const j of watch[i]) if(holds(C, C.people[j].clue, j, pos) === false) return false;
    const v = pos[vi];
    if(v >= 0){ let k = 0; for(let j=0;j<P;j++) if(j!==vi && pos[j]>=0 && R[pos[j]]===R[v]) k++; if(k > 1) return false; }
    return true;
  };
  (function rec(k){
    if(sols.length >= limit) return;
    if(k === P){ if(consistent(C, pos)) sols.push(pos.slice()); return; }
    const i = order[k];
    for(const c of dom[i]){
      const r = row(X,c), cc = col(X,c);
      if(usedR[r] || usedC[cc]) continue;
      pos[i] = c; usedR[r] = usedC[cc] = true;
      if(ok(i)) rec(k+1);
      pos[i] = -1; usedR[r] = usedC[cc] = false;
      if(sols.length >= limit) return;
    }
  })(0);
  return sols;
}

/* Human-style propagation, used for hints and for grading (no guessing allowed).
   opts.fixed: {person: cell} already placed (and right); opts.gone: Set of cells known empty.
   Returns {dom, events, contra, solved, level, l3}. Each event: a person pinned to one square,
   with the technique level and the reasons used. */
function propagate(C, opts = {}){
  const X = prep(C), P = X.P, fixed = opts.fixed || {}, gone = opts.gone || new Set();
  const why = C.people.map(() => ({s: new Set(), rc: false, kill: false}));
  const pinned = new Set(Object.keys(fixed).map(Number));
  const events = [];
  let level = 0, l3 = 0, contra = false;
  const dom = C.people.map((p,i) => {
    if(fixed[i] !== undefined) return new Set([fixed[i]]);
    const d = new Set();
    for(let c=0;c<X.NN;c++){
      if(X.blocked[c] || gone.has(c)) continue;
      if(p.clue && UNARY.includes(p.clue.k)){ const t = new Array(P).fill(-1); t[i] = c; if(!holds(C, p.clue, i, t)){ why[i].s.add(i); continue; } }
      d.add(c);
    }
    return d;
  });
  const note = (lv, extra) => {
    dom.forEach((d,i) => { if(d.size===0) contra = true; if(d.size===1 && !pinned.has(i)){ pinned.add(i); events.push(Object.assign({i, cell:[...d][0], level: lv, why: why[i]}, extra||{})); } });
  };
  note(0);
  const sameLine = (a,b) => row(X,a)===row(X,b) || col(X,a)===col(X,b);
  const L1 = () => { let ch = false;
    dom.forEach((d,i) => { if(d.size!==1) return; const c = [...d][0];
      dom.forEach((e,j) => { if(j===i) return; for(const x of [...e]) if(sameLine(x,c)){ e.delete(x); why[j].rc = true; ch = true; } }); });
    return ch; };
  const L2 = () => {
    for(const kind of ['row','col']) for(let r=0;r<X.n;r++){
      const f = kind==='row' ? (c => row(X,c)===r) : (c => col(X,c)===r);
      const who = dom.map((d,i) => [...d].some(f) ? i : -1).filter(i => i>=0);
      if(!who.length){ contra = true; return false; }
      if(who.length===1){ const d = dom[who[0]]; if([...d].some(c => !f(c))){ for(const c of [...d]) if(!f(c)) d.delete(c); return {kind, r, i: who[0]}; } }
    }
    return false; };
  // Can person i stand on c, given everyone else's current squares?
  const fits = (i, c) => {
    const R = X.room, rm = R[c], eff = j => [...dom[j]].filter(d => !sameLine(d,c));
    const inRoom = j => { const e = eff(j); return e.length && e.every(d => R[d]===rm); };
    const canRoom = j => eff(j).some(d => R[d]===rm);
    const cl = C.people[i].clue;
    if(cl && PAIR.includes(cl.k)){ const t = new Array(P).fill(-1); t[i] = c;
      if(!eff(cl.q).some(d => { t[cl.q] = d; return holds(C, cl, i, t); })) return {s: i}; }
    if(cl && (cl.k==='alone' || cl.k==='count')){ const want = cl.k==='alone' ? 1 : cl.n;
      const forced = C.people.filter((_,j) => j!==i && inRoom(j)).length, can = C.people.filter((_,j) => j!==i && canRoom(j)).length;
      if(forced+1 > want || can+1 < want) return {s: i}; }
    for(let j=0;j<P;j++){ if(j===i) continue; const cj = C.people[j].clue; if(!cj) continue;
      if(PAIR.includes(cj.k) && cj.q===i){ const t = new Array(P).fill(-1); t[i] = c; if(!eff(j).some(d => { t[j] = d; return holds(C, cj, j, t); })) return {s: j}; }
      if((cj.k==='alone' || cj.k==='count') && inRoom(j)){ const want = cj.k==='alone' ? 1 : cj.n; const forced = 1 + C.people.filter((_,k) => k!==i && inRoom(k)).length; if(forced > want) return {s: j}; }
    }
    const v = X.vi;
    if(i === v){ const forced = C.people.filter((_,j) => j!==v && inRoom(j)).length, can = C.people.filter((_,j) => j!==v && canRoom(j)).length; if(forced > 1 || can < 1) return {kill: true}; }
    else if(inRoom(v)){ const forced = C.people.filter((_,j) => j!==v && j!==i && inRoom(j)).length; if(forced > 0) return {kill: true}; }
    return null;
  };
  const L3 = () => {
    for(let i=0;i<P;i++){ if(dom[i].size<2) continue;
      for(const c of [...dom[i]]){ const r = fits(i,c); if(r){ dom[i].delete(c); if(r.kill) why[i].kill = true; else why[i].s.add(r.s); return true; } } }
    return false; };
  for(let guard=0; guard<2000 && !contra; guard++){
    if(L1()){ level = Math.max(level,1); note(1); continue; }
    const h = L2(); if(h){ level = Math.max(level,2); note(2, {hidden: h}); continue; }
    if(contra) break;
    if(L3()){ level = 3; l3++; note(3); continue; }
    break;
  }
  const solved = !contra && dom.every(d => d.size===1);
  return {dom, events, contra, solved, level, l3};
}

const API = {SEATS, BLOCKS, isSeat, prep, holds, ruleProblems, consistent, solve, propagate, UNARY, PAIR};
if(typeof module !== 'undefined' && module.exports) module.exports = API; else root.WHODOKU = API;
})(typeof window !== 'undefined' ? window : globalThis);
