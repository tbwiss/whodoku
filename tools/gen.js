// Whodoku case generator. Uses the game's own rule engine (../engine.js).
// generate(spec, seed) -> a case with exactly one solution that a person can reach
// without guessing (checked with the same propagation the hints use).
const E = require('../engine.js');
const {aha} = require('./aha.js');

function rng(seed){ let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const pick = (R, a) => a[Math.floor(R() * a.length)];
const shuffle = (R, a) => { a = a.slice(); for(let i=a.length-1;i>0;i--){ const j = Math.floor(R()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; } return a; };
const wpick = (R, items, w) => { const tot = items.reduce((s,x) => s + w(x), 0); let r = R()*tot; for(const x of items){ r -= w(x); if(r <= 0) return x; } return items[items.length-1]; };

const THEME = {
  kitchen: ['stove','table','chair'], dining: ['table','chair','rug'], lounge: ['sofa','rug','piano','chair'],
  study: ['desk','chair','books'], library: ['books','chair','rug'], bedroom: ['bed','rug','chair'],
  bath: ['bath','rug'], hall: ['rug','chair','books'], music: ['piano','chair','rug'],
};
// What each level must look like when played (see tools/aha.js):
// few people placeable straight from their own statement, at least one step that needs
// statements combined, and the killer only clear late in the solve.
const LEVEL = {
  Practice: {n:3, rooms:[3,3], need: (r) => r.level <= 2},
  Easy:   {n:5, rooms:[4,5], need: (r,a) => a.direct <= 2 && a.ahas >= 1 && a.killerAt >= .5 && r.l3 <= 15},
  Medium: {n:6, rooms:[5,6], need: (r,a) => a.direct <= 2 && a.ahas >= 1 && a.killerAt >= .6 && r.l3 <= 30},
  Hard:   {n:7, rooms:[6,7], need: (r,a) => a.direct <= 3 && a.ahas >= 1 && a.killerAt >= .66 && r.l3 >= 15 && r.l3 <= 70},
};
const WEIGHT = {
  Practice: {room:5, on:4, beside:3, floor:1, edge:1, notRoom:0, with:1, notWith:0, above:0, below:0, leftOf:0, rightOf:0, alone:1, count:0},
  Easy:   {room:2, on:2, beside:4, floor:1, edge:2, notRoom:2, with:3, notWith:2, above:2, below:2, leftOf:2, rightOf:2, alone:3, count:2},
  Medium: {room:1, on:1, beside:4, floor:1, edge:2, notRoom:3, with:3, notWith:3, above:3, below:3, leftOf:3, rightOf:3, alone:3, count:3},
  Hard:   {room:1, on:1, beside:3, floor:1, edge:2, notRoom:3, with:3, notWith:3, above:3, below:3, leftOf:3, rightOf:3, alone:3, count:3},
};

function layout(R, n, nr){
  for(let t=0;t<500;t++){
    const room = new Array(n*n).fill(-1), seeds = shuffle(R, [...Array(n*n).keys()]).slice(0, nr);
    seeds.forEach((c,i) => room[c] = i);
    const size = seeds.map(() => 1);
    let left = n*n - nr, stuck = 0;
    while(left && stuck < 5000){
      const order = [...Array(nr).keys()].sort((a,b) => size[a] - size[b] + (R()-.5)*1.5);
      let grew = false;
      for(const r of order){
        const fr = [];
        room.forEach((x,c) => { if(x!==r) return; const rr = Math.floor(c/n), k = c%n; [[rr-1,k],[rr+1,k],[rr,k-1],[rr,k+1]].forEach(([a,b]) => { if(a>=0&&a<n&&b>=0&&b<n&&room[a*n+b]<0) fr.push(a*n+b); }); });
        if(fr.length){ room[pick(R, fr)] = r; size[r]++; left--; grew = true; break; }
      }
      if(!grew) stuck++;
    }
    if(left) continue;
    const min = n <= 3 ? 2 : 3;
    if(size.some(s => s < min) || Math.max(...size) > (n*n/nr)*2.2) continue;
    return room;
  }
  throw new Error('no layout');
}

function build(spec, R){
  const L = LEVEL[spec.diff], n = L.n;
  const nr = L.rooms[0] + Math.floor(R()*(L.rooms[1]-L.rooms[0]+1));
  const room = layout(R, n, nr);
  const types = shuffle(R, Object.keys(THEME)).slice(0, nr);
  // every room gets a label on two free squares side by side, so all labels fit at one size
  const rooms = [];
  for(let r=0;r<nr;r++){
    const lab = room.findIndex((x,c) => x===r && c%n < n-1 && room[c+1]===r);
    if(lab < 0) return null;
    rooms.push({t: types[r], lab});
  }
  const furn = [];
  const reserved = new Set();
  rooms.forEach(rm => { reserved.add(rm.lab); reserved.add(rm.lab+1); });
  rooms.forEach((rm,r) => {
    const cells = shuffle(R, room.map((x,c) => x===r ? c : -1).filter(c => c>=0 && !reserved.has(c)));
    const k = Math.max(1, Math.min(3, Math.round((cells.length + 1) / 3.2)));
    const th = THEME[rm.t];
    for(let i=0;i<k && i<cells.length;i++) furn.push({t: i===0 ? th[0] : pick(R, th), c: cells[i]});
  });
  furn.sort((a,b) => a.c - b.c);
  // solution: one person per row and column, victim + killer alone together
  const blocked = new Set(furn.filter(f => !E.isSeat(f.t)).map(f => f.c));
  const names = spec.suspects, P = n;
  if(names.length !== P-1) throw new Error(spec.id + ': need ' + (P-1) + ' suspects for ' + n + '×' + n);
  for(let t=0;t<2000;t++){
    const perm = shuffle(R, [...Array(n).keys()]), cells = perm.map((c,r) => r*n + c);
    if(cells.some(c => blocked.has(c))) continue;
    const byRoom = {}; cells.forEach(c => (byRoom[room[c]] = byRoom[room[c]] || []).push(c));
    const pairs = Object.values(byRoom).filter(a => a.length===2);
    if(!pairs.length) continue;
    const pr = pick(R, pairs), vc = pick(R, pr), kc = pr[0]===vc ? pr[1] : pr[0];
    const rest = shuffle(R, cells.filter(c => c!==vc && c!==kc));
    const ki = Math.floor(R()*(P-1));
    const people = [];
    let ri = 0;
    names.forEach((nm,i) => people.push({name: nm, cell: i===ki ? kc : rest[ri++], v:0, k: i===ki ? 1 : 0, clue: null}));
    people.push({name: spec.victim.en, cell: vc, v:1, k:0, clue: null});
    return {n, room, rooms, furn, people};
  }
  return null;
}

function trueClues(C, i){
  const X = E.prep(C), pos = C.people.map(p => p.cell), out = [], p = C.people[i], c = p.cell, n = C.n;
  const add = cl => { if(E.holds(C, cl, i, pos)) out.push(cl); };
  add({k:'room', r: C.room[c]});
  C.rooms.forEach((_,r) => { if(r!==C.room[c]) add({k:'notRoom', r}); });
  if(X.fat[c]) add({k:'on', t: X.fat[c]}); else add({k:'floor'});
  new Set(X.nb[c].map(q => X.fat[q]).filter(Boolean)).forEach(t => add({k:'beside', t}));
  ['top','bottom','left','right'].forEach(e => add({k:'edge', e}));
  if(p.v) return out.filter(cl => ['room','on','beside'].includes(cl.k));
  C.people.forEach((q,j) => { if(j===i) return; if(q.v && p.k) return; ['with','notWith','above','below','leftOf','rightOf'].forEach(k => add({k, q:j})); });
  add({k:'alone'});
  for(let m=2;m<=4;m++) add({k:'count', n:m});
  return out;
}

function generate(spec, seed, stats){
  const st = stats || {};
  const bump = k => st[k] = (st[k]||0) + 1;
  const R = rng(seed);
  const W = WEIGHT[spec.diff], L = LEVEL[spec.diff];
  for(let attempt=0; attempt<(spec.maxAttempts||400); attempt++){
    const C = build(spec, R); if(!C) continue;
    const opts = C.people.map((_,i) => trueClues(C, i));
    const w = cl => (W[cl.k] || 0) / (cl.k==='notRoom' ? 3 : 1) / (['with','notWith','above','below','leftOf','rightOf'].includes(cl.k) ? 2 : 1);
    C.people.forEach((p,i) => { if(!p.v) p.clue = wpick(R, opts[i], w); });
    // no two suspects with the very same statement, and keep 'alone' rare
    let ok = false;
    for(let it=0; it<80; it++){
      delete C._x;
      const sols = E.solve(C, 2);
      if(sols.length === 0) break;
      if(sols.length === 1){ ok = true; break; }
      const alt = sols.find(s => s.some((c,i) => c !== C.people[i].cell));
      let diff = C.people.map((p,i) => alt[i] !== p.cell ? i : -1).filter(i => i >= 0);
      const sus = diff.filter(i => !C.people[i].v);
      if(sus.length && (R() < .85 || diff.length === sus.length)) diff = sus;
      const i = pick(R, diff);
      const kill = opts[i].filter(cl => E.holds(C, cl, i, alt) === false);
      if(!kill.length) continue;
      C.people[i].clue = wpick(R, kill, x => w(x) + .2);
    }
    if(!ok){ bump('notUnique'); continue; }
    bump('unique');
    const g = E.propagate(C);
    if(!g.solved){ bump('needsGuess'); continue; }
    const a = aha(C, g);
    if(!L.need(g, a)){ bump(a.direct>2?'tooDirect':a.ahas<(spec.diff==='Hard'?2:1)?'noAha':a.killerAt<.6?'killerEarly':'other'); continue; }
    if(spec.diff === 'Practice' && C.people.some(p => p.v && p.clue)) continue;
    const kinds = C.people.filter(p => p.clue).map(p => p.clue.k);
    // variety: no statement kind more than twice; harder cases need people-to-people statements
    const cnt = {}; kinds.forEach(k => cnt[k] = (cnt[k]||0) + 1);
    if(Object.values(cnt).some(x => x > 2)) continue;
    const rel = kinds.filter(k => E.PAIR.includes(k) || k==='alone' || k==='count').length;
    if(rel < (spec.diff==='Hard' ? 3 : spec.diff==='Medium' ? 2 : 0)) continue;
    delete C._x;
    return {C, grade: g, aha: a, attempt};
  }
  return null;
}

module.exports = {generate, rng, THEME};
