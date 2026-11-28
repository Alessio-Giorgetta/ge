/* state.js: the one economy everything on the page reads.

   Data flows one way. A control edits the primitives through store.edit();
   the store recomputes what follows from them (equilibria, the allocation at
   the current price) and tells the views. Views never talk to each other.

   The price is part of the state, not a function of it. With two goods it is
   q = p1/p2; with three it is a point p on the simplex. When the dictator
   changes anything, prices restart from where the economy was, so where it
   ends up depends on where it was: that is the whole mechanism behind jumps
   and hysteresis. Two auctioneers move prices:
   - the continuous one (econ.settle2 / settle3), instant, used after every
     edit and for "glide";
   - the discrete one, p ← p + α z(p), step by step, which is the one you
     watch in the auctioneer panel. */

(function (root) {
'use strict';
var GE = root.GE, E = GE.econ;

/* ---------------------------------------------------------------- helpers */

function T(i, family, prm, share, e) {
  var L = e.length, base = { a: [], sigma: 0.5, num: i % L, k: 8 };
  for (var l = 0; l < L; l++) base.a.push(1 / L);
  for (var key in prm) base[key] = prm[key];
  return { id: 'ABCD'[i], name: 'Type ' + 'ABCD'[i], family: family, prm: base, share: share, e: e };
}
function holdingsA(S) { var A = S.econ.types[0]; return [A.share * A.e[0], A.share * A.e[1]]; }
function dist2(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
var R9 = Math.pow(2, 8 / 9) - Math.pow(2, 1 / 9);
var is2 = function (S) { return S.econ.L === 2; };

/* ---------------------------------------------------------------- scenarios

   Each scenario is a level: an economy, a starting price for the auctioneer,
   and missions. A mission's check(S, track, ev) runs after every event and
   sees the running tracker (what kinds of edits were made, jumps, visits,
   the last auctioneer run). */

var SCENARIOS = [
  {
    id: 'robinson', L: 2, name: 'Robinson and Friday',
    blurb: 'Two Cobb–Douglas types, each owning most of the good the other one likes.',
    q0: 1,
    econ: function () { return { L: 2, N: Infinity, types: [
      T(0, 'cd', { a: [0.4, 0.6] }, 0.5, [1.6, 0.4]),
      T(1, 'cd', { a: [0.6, 0.4] }, 0.5, [0.4, 1.6])] }; },
    intro: 'Cobb–Douglas preferences make the goods gross substitutes, so wherever you put the endowment there is exactly one price that clears the markets.',
    missions: [
      { text: 'Make good 1 at least a quarter dearer than good 2 (p₁/p₂ ≥ 1.25), using transfers only. Hint: whose tastes count for more when they are richer?',
        check: function (S, t) { return is2(S) && S.status.atEq && S.q >= 1.25 && !t.prefs && !t.shares; } },
      { text: 'Make the auctioneer overshoot: raise α, call a price, and watch prices jump past the equilibrium and back before settling.',
        check: function (S, t, ev) { return ev.type === 'converged' && t.run.flips >= 2; } },
      { text: 'Break uniqueness: change preferences (and the endowment, if you need to) until there are three equilibria.',
        check: function (S) { return S.res.eq.length >= 3; } }
    ]
  },
  {
    id: 'mwg', L: 2, name: 'Three worlds (MWG)',
    blurb: 'The quasilinear example of §8.1: same endowments, three equilibria at ½, 1 and 2.',
    q0: 0.8,
    econ: function () { return { L: 2, N: Infinity, types: [
      T(0, 'ql', { num: 0, k: 8 }, 0.5, [2, R9]),
      T(1, 'ql', { num: 1, k: 8 }, 0.5, [R9, 2])] }; },
    intro: 'Three equilibria, alternating stable, unstable, stable. The textbook endowments sit on a knife-edge: move them more than a hair and two equilibria vanish.',
    missions: [
      { text: 'Visit all three equilibria.',
        check: function (S, t) { return Object.keys(t.visited).length >= 3; } },
      { text: 'Park the economy at the unstable E2, then nudge the endowment so that it falls to the high-price equilibrium.',
        check: function (S, t) { return !!(t.fell && t.fell.up); } },
      { text: 'Call a price between E2 and E3 and let the auctioneer take over. Which equilibrium does it reach?',
        check: function (S, t, ev) { return ev.type === 'converged' && ev.from > ev.eqs[1] && ev.from < ev.eqs[2] && ev.eqs.length === 3 && S.status.atEq && S.status.eq.index === 2; } }
    ]
  },
  {
    id: 'tipping', L: 2, name: 'Tipping point',
    blurb: 'MWG’s preferences in a smaller economy, where three equilibria survive across a whole region of endowments.',
    q0: 0.3, showMap: true,
    econ: function () { return { L: 2, N: Infinity, types: [
      T(0, 'ql', { num: 0, k: 8 }, 0.5, [0.9, 0.3]),
      T(1, 'ql', { num: 1, k: 8 }, 0.5, [0.3, 0.9])] }; },
    intro: 'The hatched region is every endowment with three equilibria. Its edge is a fold: cross it and the equilibrium the economy is at collides with the unstable one and both disappear.',
    missions: [
      { text: 'Tip it: make prices jump with a transfer. (Try dragging the endowment up.)',
        check: function (S, t) { return t.jumps >= 1; } },
      { text: 'Hysteresis: after the jump, bring the endowment back to where it started. Do prices come back?',
        check: function (S, t) { return is2(S) && t.jumps >= 1 && dist2(holdingsA(S), t.start.XA) < 0.03 * Math.hypot(S.omega[0], S.omega[1]) && Math.abs(Math.log(S.q / t.start.q)) > 1; } },
      { text: 'Tip it back: return to the low-price equilibrium using transfers only.',
        check: function (S, t) { return is2(S) && t.jumps >= 2 && S.status.atEq && Math.abs(Math.log(S.q / t.start.q)) < 0.35 && !t.prefs; } }
    ]
  },
  {
    id: 'homebias', L: 2, name: 'Home bias',
    blurb: 'Strong complements (σ = 0.2), each type owning all of the good it mostly likes.',
    q0: 0.3,
    econ: function () { return { L: 2, N: Infinity, types: [
      T(0, 'ces', { a: [0.95, 0.05], sigma: 0.2 }, 0.5, [1, 0]),
      T(1, 'ces', { a: [0.05, 0.95], sigma: 0.2 }, 0.5, [0, 1])] }; },
    intro: 'Three equilibria, but only just: each type owns all of what it loves, so a higher price for its good makes it richer and it buys its own good back. Supply bends backward.',
    missions: [
      { text: 'Destroy two of the equilibria with a transfer.',
        check: function (S, t) { return S.res.eq.length <= 1 && t.transfers >= 1 && !t.prefs; } },
      { text: 'Destroy them instead by changing σ alone (reload the scenario first, and keep the endowment where it is).',
        check: function (S, t) { return S.res.eq.length <= 1 && t.transfers === 0 && t.prefs; } }
    ]
  },
  {
    id: 'missing', L: 2, name: 'The missing equilibrium',
    blurb: 'A Cobb–Douglas type and an all-or-nothing type, one agent each.',
    q0: 0.6,
    econ: function () { return { L: 2, N: 2, types: [
      T(0, 'cd', { a: [0.5, 0.5] }, 0.5, [1, 1]),
      T(1, 'max', { a: [0.5, 0.5] }, 0.5, [1, 1])] }; },
    intro: 'At p₁/p₂ = 1 the all-or-nothing agent jumps from wanting only good 1 to wanting only good 2, and the jump skips zero. The demand correspondence is not convex-valued, which is exactly what Arrow–Debreu need (§7.5).',
    missions: [
      { text: 'Watch the auctioneer fail: let it run for 25 steps with no equilibrium to find.',
        check: function (S, t, ev) { return ev.type === 'step' && t.run.steps >= 25 && S.res.eq.length === 0; } },
      { text: 'Restore existence without touching preferences. (How many agents?)',
        check: function (S, t) { return S.res.eq.length >= 1 && !t.prefs; } },
      { text: 'Fill the hole for good: switch to a continuum of agents.',
        check: function (S) { return !isFinite(S.econ.N) && S.res.eq.length >= 1 && S.econ.types[1].family === 'max'; } }
    ]
  },
  {
    id: 'cd3', L: 3, name: 'Three goods, three types',
    blurb: 'Cobb–Douglas types, each owning mostly one good and liking it best.',
    p0: [0.6, 0.25, 0.15],
    econ: function () { return { L: 3, N: Infinity, types: [
      T(0, 'cd', { a: [0.5, 0.3, 0.2] }, 1 / 3, [2, 0.5, 0.5]),
      T(1, 'cd', { a: [0.2, 0.5, 0.3] }, 1 / 3, [0.5, 2, 0.5]),
      T(2, 'cd', { a: [0.3, 0.2, 0.5] }, 1 / 3, [0.5, 0.5, 2])] }; },
    intro: 'With three goods a price is a point in the triangle. Each market clears along its own curve, and an equilibrium is where all three meet. Two meeting is enough: the third follows by Walras’ law.',
    missions: [
      { text: 'Make good 3 the most expensive of the three, using transfers only.',
        check: function (S, t) { return S.econ.L === 3 && S.status.atEq && S.p[2] > S.p[0] && S.p[2] > S.p[1] && !t.prefs; } },
      { text: 'Call a price near a corner of the triangle and let the auctioneer walk back to the equilibrium.',
        check: function (S, t, ev) { return ev.type === 'converged' && S.econ.L === 3 && Math.max.apply(null, t.run.start) >= 0.7; } }
    ]
  },
  {
    id: 'scarf', L: 3, name: 'Scarf’s merry-go-round',
    blurb: 'Scarf (1960): type i owns one unit of good i and wants goods i and i + 1 in equal amounts.',
    p0: [0.42, 0.33, 0.25],
    econ: function () { return { L: 3, N: Infinity, types: [
      T(0, 'leontief', { a: [0.5, 0.5, 0] }, 1 / 3, [1, 0, 0]),
      T(1, 'leontief', { a: [0, 0.5, 0.5] }, 1 / 3, [0, 1, 0]),
      T(2, 'leontief', { a: [0.5, 0, 0.5] }, 1 / 3, [0, 0, 1])] }; },
    intro: 'One equilibrium, at equal prices, and the auctioneer can never reach it. In continuous time prices circle it forever; in discrete steps they spiral outward. Existence and uniqueness are not enough for stability.',
    missions: [
      { text: 'Run the auctioneer for 60 steps. Does it ever arrive?',
        check: function (S, t, ev) { return ev.type === 'step' && S.econ.L === 3 && t.run.steps >= 60; } },
      { text: 'Break the merry-go-round: change one type’s preferences so that the auctioneer converges.',
        check: function (S, t, ev) { return ev.type === 'converged' && t.prefs; } }
    ]
  }
];

/* ------------------------------------------------------------------- store */

var S = {
  scenario: null,
  econ: null,
  q: 1,              // L = 2: relative price p1/p2
  p: null,           // L = 3: price vector on the simplex
  res: null, omega: null, alloc: null, status: null,
  hoverQ: null,      // L = 2: a price the pointer previews on the wave
  hoverP: null,      // L = 3: the same, on the triangle
  moves: 0, loads: 0, log: [],
  yScale: 'fit', showOffer: false, showMap: false,
  mkGood: 0, mkPE: true,   // the one-market panel: which good (0 or 1), and the fixed-income overlay
  auction: { alpha: 0.2, amin: 0.01, amax: 4, running: false, traj: [], steps: 0, status: 'idle', mode: 'steps', speed: 12, cap: 400 },
  missions: [], track: null,
  version: 0
};

var listeners = [];
function notify(what) { listeners.forEach(function (fn) { fn(S, what); }); }

function clone(x) { return JSON.parse(JSON.stringify(x, function (k, v) { return v === Infinity ? '__inf' : v; }), function (k, v) { return v === '__inf' ? Infinity : v; }); }

function pvec() { return is2(S) ? [S.q, 1] : S.p; }
function simplexP() { return is2(S) ? [S.q / (1 + S.q), 1 / (1 + S.q)] : S.p.slice(); }
function setSimplex(p) {
  if (is2(S)) S.q = E.clamp(p[0] / p[1], E.QMIN, E.QMAX);
  else S.p = E.normalize(p.map(function (v) { return Math.max(v, 1e-6); }));
}

function derive() {
  S.res = is2(S) ? E.findEquilibria2(S.econ) : E.findEquilibria3(S.econ);
  S.omega = E.omega(S.econ);
  S.version++;
  deriveAlloc();
}

function deriveAlloc() {
  S.alloc = E.allocation(S.econ, pvec());
  S.status = statusAt();
  if (S.track && S.status.atEq) S.track.visited[S.status.eq.index] = true;
}

function statusAt() {
  var near = null, stuck = null, z = E.excess(S.econ, pvec());
  if (is2(S)) {
    var q = S.q;
    S.res.eq.forEach(function (e) {
      var lo = e.kind === 'segment' ? e.range[0] : e.q, hi = e.kind === 'segment' ? e.range[1] : e.q;
      if (q >= lo * (1 - 1e-7) && q <= hi * (1 + 1e-7)) near = e;
    });
    S.res.gaps.forEach(function (g) { if (Math.abs(q / g.q - 1) < 1e-7) stuck = g; });
  } else {
    S.res.eq.forEach(function (e) { if (dist2(S.p, e.p) < 1e-6) near = e; });
  }
  return { atEq: !!near, eq: near, stuck: stuck, z: z, z1: z[0] };
}

/* Settle with the continuous-time auctioneer, from wherever prices are. */
function settle() {
  if (is2(S)) { var st = E.settle2(S.econ, S.q, S.res); S.q = st.q; return st; }
  var s3 = E.settle3(S.econ, S.p, S.res); S.p = s3.p; return s3;
}

function say(text, kind) {
  var last = S.log[0];
  if (last && last.text === text) return;
  S.log.unshift({ text: text, kind: kind || 'event', move: S.moves });
  if (S.log.length > 40) S.log.pop();
}

/* ---- narration --------------------------------------------------------

   Match the equilibria before and after an edit, in price order, dropping
   whichever ones minimize the total distance moved. With small steps that
   recovers which equilibria vanished (or appeared); judging by how far the
   price moved instead mistakes a fast-moving equilibrium for a jump. */
function unmatched(longer, shorter) {
  var key = function (e) { return e.q !== undefined ? Math.log(e.q) : e.p[0] * 10; };
  var a = longer.map(key), b = shorter.map(key);
  var drop = a.length - b.length, best = null, bestCost = Infinity;
  (function choose(start, picked) {
    if (picked.length === drop) {
      var k = 0, cost = 0;
      for (var i = 0; i < a.length; i++) { if (picked.indexOf(i) >= 0) continue; cost += Math.abs(a[i] - b[k++]); }
      if (cost < bestCost) { bestCost = cost; best = picked.slice(); }
      return;
    }
    for (var j = start; j < a.length; j++) { picked.push(j); choose(j + 1, picked); picked.pop(); }
  })(0, []);
  return best || [];
}

function priceText(e) { return e.q !== undefined ? GE.U.price(e.q) : GE.U.pvec(e.p); }

function narrate(before, prevPrice, prevStatus) {
  var nb = before.eq.length, na = S.res.eq.length, U = GE.U, lost = false;
  if (na > nb && nb > 0) {
    var fresh = unmatched(S.res.eq, before.eq).map(function (i) { return S.res.eq[i]; });
    say((na - nb === 2 ? 'Two new equilibria appeared' : 'New equilibria appeared') +
        ' near ' + fresh.map(priceText).join(' and ') + '. Now there are ' + na + '.');
  } else if (na < nb && na > 0) {
    var gone = unmatched(before.eq, S.res.eq);
    lost = !!(prevStatus && prevStatus.atEq && gone.indexOf(prevStatus.eq.index) >= 0);
    say((nb - na === 2 ? 'Two equilibria collided and vanished' : 'Equilibria vanished') +
        (lost ? ', and one of them was the one the economy was at' : '') + '. Now there ' + (na === 1 ? 'is one' : 'are ' + na) + '.');
  }
  if (na === 0 && nb > 0) {
    say(S.res.gaps.length ? 'No price clears the market now: excess demand jumps over zero at p₁/p₂ = ' + U.price(S.res.gaps[0].q) + ' instead of crossing it.'
                          : 'No price in range clears the market any more.');
  }
  if (na > 0 && nb === 0) say('An equilibrium exists again: 0 is back inside the excess demand correspondence.');

  var st = S.status;
  if (lost && st.atEq) {
    say('Its equilibrium gone, the auctioneer searched again and prices jumped from ' + prevPrice + ' to ' + priceText(st.eq) +
        ' (E' + (st.eq.index + 1) + '). A small transfer, a large change in prices.', 'jump');
  }
  if (st.stuck && !(prevStatus && prevStatus.stuck)) {
    say('The auctioneer is stuck at p₁/p₂ = ' + U.price(S.q) + ': just below it there is excess demand for good 1, just above it excess supply, and at it no split of the agents clears the market. Prices chatter here forever.', 'stuck');
  }
  return lost;
}

/* ---- missions ---------------------------------------------------------- */

function newTrack() {
  return { prefs: false, shares: false, pop: false, transfers: 0, jumps: 0, visited: {}, fell: null,
           start: { XA: S.econ.types.length === 2 && is2(S) ? holdingsA(S) : null, q: S.q, p: S.p && S.p.slice() },
           run: { steps: 0, flips: 0, start: null, from: null } };
}

function checkMissions(ev) {
  ev = ev || { type: 'tick' };
  S.missions.forEach(function (m, i) {
    if (m.done) return;
    var ok = false;
    try { ok = S.scenario.missions[i].check(S, S.track, ev); } catch (e) { ok = false; }
    if (ok) { m.done = true; m.move = S.moves; say('Mission complete: ' + m.text, 'win'); }
  });
}

/* ---- animation (the glide) and the discrete auctioneer ----------------- */

var anim = null, timer = null;
function stopAnim() { if (anim) { cancelAnimationFrame(anim.id); anim = null; } }
function stopAuction(clear) {
  if (timer) { clearTimeout(timer); timer = null; }
  S.auction.running = false;
  if (clear) { S.auction.traj = []; S.auction.steps = 0; S.auction.status = 'idle'; }
}

function errNow() {
  var z = S.status.z, w = S.omega, m = 0;
  for (var l = 0; l < z.length; l++) m = Math.max(m, Math.abs(z[l]) / w[l]);
  return m;
}

/* A sensible default step size: half the overshoot threshold at the
   equilibrium the economy is at (or the first one), so the default
   converges smoothly and the slider has room on both sides. */
function autoAlpha() {
  var e = S.status.eq || S.res.eq.filter(function (x) { return x.stable; })[0] || S.res.eq[0], a = 0.2;
  if (e && is2(S)) {
    var lam = E.rates2(S.econ, e.q);
    if (lam < 0) a = 0.5 / Math.abs(lam);
  } else if (e) {
    var th = E.stepThresholds(e.lin);
    // a centre has no safe α at all; a small one makes the outward spiral slow enough to watch
    a = isFinite(th.diverge) && th.diverge > 0 ? 0.35 * th.diverge : 0.15 / Math.max(e.lin.rate, 1e-6);
  } else if (is2(S)) {
    a = 0.1;
  }
  var mag = Math.pow(10, Math.floor(Math.log10(a)));
  return Math.round(a / mag * 10) / 10 * mag;
}

function onArrive(from) {
  var ev = { type: 'converged', from: from, eqs: S.res.eq.map(function (e) { return e.q; }) };
  checkMissions(ev);
}

var store = {
  get: function () { return S; },
  on: function (fn) { listeners.push(fn); },
  scenarios: SCENARIOS,

  load: function (id) {
    stopAnim(); stopAuction(true);
    var sc = SCENARIOS.filter(function (s) { return s.id === id; })[0] || SCENARIOS[0];
    S.scenario = sc;
    S.econ = sc.econ();
    S.moves = 0;
    S.loads++;
    S.showMap = !!sc.showMap;
    S.log = [];
    S.hoverQ = S.hoverP = null;
    if (is2(S)) { S.q = sc.q0; S.p = null; } else { S.p = sc.p0.slice(); }
    S.track = null;
    derive();
    var st = settle();
    deriveAlloc();
    S.track = newTrack();
    deriveAlloc();
    var a = autoAlpha();
    S.auction.alpha = a; S.auction.amin = a / 25; S.auction.amax = a * 25;
    S.missions = sc.missions.map(function (m) { return { text: m.text, done: false, move: null }; });
    say('Scenario: ' + sc.name + '. ' + sc.blurb + ' ' + summary() + (st && st.cycling ? ' Prices never settle: they cycle.' : ''), 'event');
    say(sc.intro, 'intro');
    checkMissions({ type: 'load' });
    notify('all');
  },

  /* mutate(econ) changes the primitives; opts.kind says what kind of change
     it is ('transfer', 'prefs', 'shares', 'pop'), for the missions.
     opts.live marks a drag in progress: the economy still re-settles every
     frame, but the move counter only ticks when the drag ends (commit). */
  edit: function (mutate, opts) {
    opts = opts || {};
    stopAnim(); stopAuction(true);
    var before = S.res, prevStatus = S.status, prevPrice = is2(S) ? GE.U.price(S.q) : GE.U.pvec(S.p), prevQ = S.q;
    mutate(S.econ);
    derive();
    settle();
    deriveAlloc();
    var lost = narrate(before, prevPrice, prevStatus), t = S.track;
    if (opts.kind === 'transfer') t.transfers++;
    if (opts.kind === 'prefs') t.prefs = true;
    if (opts.kind === 'shares') t.shares = true;
    if (opts.kind === 'pop') t.pop = true;
    if (lost && S.status.atEq) t.jumps++;
    if (prevStatus && prevStatus.atEq && prevStatus.eq.unstable && S.status.atEq && S.status.eq.stable) {
      t.fell = { up: is2(S) ? S.q > prevQ : true };
      say('The economy fell off the unstable equilibrium to ' + priceText(S.status.eq) + '.');
    }
    if (!opts.live) S.moves++;
    checkMissions({ type: 'edit', kind: opts.kind });
    notify('all');
  },

  commit: function () { S.moves++; checkMissions({ type: 'commit' }); notify('log'); },

  /* The dictator calls a price by hand: q (two goods) or p (three). */
  setPrice: function (v) {
    stopAnim(); stopAuction(true);
    if (is2(S)) S.q = E.clamp(v, E.QMIN, E.QMAX); else S.p = E.normalize(v);
    deriveAlloc();
    notify('price');
  },

  /* Hand the price back to the auctioneer: step by step, or a glide along
     the continuous-time path. */
  release: function () {
    S.moves++;
    if (S.auction.mode === 'steps') {
      say('You called ' + (is2(S) ? 'p₁/p₂ = ' + GE.U.price(S.q) : 'p = ' + GE.U.pvec(S.p)) +
          '. The auctioneer takes over, one step at a time: each price moves by α times its excess demand.');
      this.auctionRun();
      return;
    }
    if (!is2(S)) { this.glide3(); return; }
    var from = S.q, st = E.settle2(S.econ, from, S.res), to = st.q, U = GE.U;
    var dir = to > from ? 'rises' : 'falls';
    if (st.stuck) say('From p₁/p₂ = ' + U.price(from) + ' the price ' + dir + ' until it hits the jump at ' + U.price(to) + ', and stays stuck there.', 'stuck');
    else if (st.eq) {
      var k = 'E' + (st.eq.index + 1);
      if (Math.abs(Math.log(to / from)) < 1e-6) say('You called exactly ' + k + '. It clears the market, so the auctioneer stops.');
      else say('You called p₁/p₂ = ' + U.price(from) + '. There is excess ' + (dir === 'rises' ? 'demand' : 'supply') + ' for good 1 there, so the price ' + dir + ' until it reaches ' + k + ' = ' + U.price(to) + '.');
    } else if (st.escaped) {
      say('From p₁/p₂ = ' + U.price(from) + ' the price ' + dir + ' without limit: good ' + (st.escaped > 0 ? '2' : '1') + ' is in excess supply at every price, so it becomes free.');
    }
    this.animateTo(to, function () { onArrive(from); });
  },

  animateTo: function (to, done) {
    stopAnim();
    var from = S.q, l0 = Math.log(from), l1 = Math.log(to);
    var dist = Math.abs(l1 - l0);
    if (dist < 1e-9 || GE.U.reducedMotion()) { S.q = to; deriveAlloc(); notify('price'); if (done) done(); notify('log'); return; }
    var dur = Math.min(1400, 350 + 500 * dist), t0 = null;
    var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
    anim = { id: 0 };
    var step = function (ts) {
      if (!anim) return;
      if (t0 === null) t0 = ts;
      var t = Math.min(1, (ts - t0) / dur);
      S.q = Math.exp(l0 + (l1 - l0) * ease(t));
      if (t >= 1) S.q = to;
      deriveAlloc();
      notify('price');
      if (t < 1) anim.id = requestAnimationFrame(step); else { anim = null; if (done) done(); notify('log'); }
    };
    anim.id = requestAnimationFrame(step);
    notify('log');
  },

  /* Three goods: glide along the continuous path, which either arrives or
     (Scarf) goes round and round; stop after one lap's worth of time. */
  glide3: function () {
    stopAnim();
    var path = E.path3(S.econ, S.p, 900, 0.004), i = 0, from = S.p.slice();
    var st = E.settle3(S.econ, S.p, S.res);
    say(st.eq ? 'Gliding along the continuous-time path to E' + (st.eq.index + 1) + '.' : 'Gliding along the continuous-time path. It never arrives: prices go round the equilibrium in a closed loop.', st.eq ? 'event' : 'stuck');
    if (GE.U.reducedMotion()) { S.p = (st.eq ? st.p : path[path.length - 1]).slice(); deriveAlloc(); notify('price'); notify('log'); return; }
    anim = { id: 0 };
    var step = function () {
      if (!anim) return;
      i = Math.min(path.length - 1, i + 6);
      S.p = path[i].slice();
      if (i >= path.length - 1 && st.eq) S.p = st.p.slice();
      deriveAlloc();
      notify('price');
      if (i < path.length - 1) anim.id = requestAnimationFrame(step);
      else { anim = null; if (st.eq) { S.track.run.start = from; onArrive(null); } notify('log'); }
    };
    anim.id = requestAnimationFrame(step);
    notify('log');
  },

  /* A random price well away from where the economy is, handed straight
     to the auctioneer. */
  shock: function () {
    stopAnim(); stopAuction(true);
    if (is2(S)) {
      var f = 2.5 + 2.5 * Math.random(), up = Math.random() < 0.5, q = S.q;
      var t = up ? q * f : q / f;
      if (t > 16 || t < 1 / 16) t = up ? q / f : q * f;
      S.q = E.clamp(t, 1 / 16, 16);
    } else {
      var p, tries = 0;
      do {
        var r = [Math.random(), Math.random(), Math.random()].map(function (v) { return 0.06 + v; });
        p = E.normalize(r);
        tries++;
      } while (dist2(p, S.p) < 0.2 && tries < 50);
      S.p = p;
    }
    deriveAlloc();
    notify('price');
    say('Shock: prices jump to ' + (is2(S) ? 'p₁/p₂ = ' + GE.U.price(S.q) : 'p = ' + GE.U.pvec(S.p)) + '.');
    this.release();
  },

  goToEq: function (k) {
    var e = S.res.eq[k];
    if (!e) return;
    stopAuction(true);
    S.moves++;
    say('You moved the economy to E' + (k + 1) + ' = ' + priceText(e) + (e.unstable || e.kind === 'saddle' ? '. It clears the market, but it is unstable: any perturbation will push prices away.' : '.'));
    if (is2(S)) this.animateTo(e.q, function () { checkMissions({ type: 'goto' }); });
    else { S.p = e.p.slice(); deriveAlloc(); checkMissions({ type: 'goto' }); notify('price'); notify('log'); }
  },

  /* ---- the discrete auctioneer ---- */

  auctionStep: function (silent) {
    stopAnim();
    var A = S.auction, t = S.track;
    // a finished run is not continued: the next step starts a fresh one
    if (A.status === 'converged' || A.status === 'stalled' || A.status === 'escaped') { A.traj = []; A.steps = 0; A.status = 'idle'; }
    if (!A.traj.length) { A.traj = [simplexP()]; A.steps = 0; t.run = { steps: 0, flips: 0, start: simplexP(), from: S.q }; }
    var z0 = S.status.z1, r = E.tatonnementStep(S.econ, simplexP(), A.alpha);
    setSimplex(r.p);
    A.traj.push(simplexP());
    if (A.traj.length > 600) A.traj.shift();
    A.steps++; t.run.steps = A.steps;
    deriveAlloc();
    if (is2(S) && z0 !== 0 && S.status.z1 !== 0 && (z0 > 0) !== (S.status.z1 > 0)) t.run.flips++;
    var err = errNow(), U = GE.U;
    var edge = is2(S) ? (S.q <= E.QMIN * 1.0001 || S.q >= E.QMAX * 0.9999) : Math.min.apply(null, S.p) < 2e-6;
    if (err < 1e-7 || (S.status.atEq && err < 1e-5)) {
      A.status = 'converged';
      // land exactly on the equilibrium it has reached
      var e = null, best = Infinity;
      S.res.eq.forEach(function (x) {
        var d = is2(S) ? Math.abs(Math.log(x.q / S.q)) : dist2(x.p, S.p);
        if (d < best) { best = d; e = x; }
      });
      if (e && best < 1e-3) { if (is2(S)) S.q = e.q; else S.p = e.p.slice(); deriveAlloc(); }
      stopAuction(false);
      say('The auctioneer converged' + (S.status.eq ? ' to E' + (S.status.eq.index + 1) + ' = ' + priceText(S.status.eq) : '') + ' in ' + A.steps + ' steps' +
          (t.run.flips >= 2 ? ', overshooting ' + t.run.flips + ' times on the way. Each step was too big to stop at the equilibrium, but small enough to come back.' : '.'));
      onArrive(t.run.from);
    } else if (edge) {
      A.status = 'escaped';
      stopAuction(false);
      say('Prices ran into the edge after ' + A.steps + ' steps: one good is in excess supply at every price the auctioneer tried. ' + (A.alpha > A.amin * 5 ? 'Try a smaller α.' : ''), 'stuck');
    } else if (A.steps >= A.cap) {
      A.status = 'stalled';
      stopAuction(false);
      say('After ' + A.steps + ' steps the auctioneer has still not found a price that clears every market.', 'stuck');
    } else if (!silent && !A.running) {
      A.status = 'paused';
    }
    checkMissions({ type: 'step' });
    notify('price');
    notify('auction');
  },

  auctionRun: function (byHand) {
    stopAnim();
    var A = S.auction, self = this;
    if (byHand) S.moves++;
    if (A.status === 'converged' || A.status === 'stalled' || A.status === 'escaped') { A.traj = []; A.steps = 0; A.status = 'idle'; }
    if (timer) clearTimeout(timer);
    A.running = true; A.status = 'running';
    var tick = function () {
      if (!A.running) return;
      self.auctionStep(true);
      if (A.running) timer = setTimeout(tick, 1000 / A.speed);
    };
    tick();
    notify('auction');
  },

  auctionPause: function () { stopAuction(false); S.auction.status = 'paused'; notify('auction'); notify('log'); },
  auctionReset: function () { stopAuction(true); notify('price'); notify('auction'); },
  setAlpha: function (a) { S.auction.alpha = a; notify('auction'); },
  suggestAlpha: function () {
    var a = autoAlpha(), A = S.auction;
    A.amin = Math.min(A.amin, a / 25); A.amax = Math.max(A.amax, a * 25); A.alpha = a;
    say('Suggested step size for this economy: α = ' + GE.U.num(a, 2) + ', about a third of the way to where steps would start to diverge.');
    notify('auction'); notify('log');
  },
  setAuction: function (k, v) { S.auction[k] = v; notify('auction'); },

  setHover: function (v) { if (is2(S)) S.hoverQ = v; else S.hoverP = v; notify('hover'); },
  setView: function (key, val) { S[key] = val; notify('all'); },
  say: function (t, k) { say(t, k); notify('log'); },
  thresholds: function () {
    var e = S.status.eq || S.res.eq.filter(function (x) { return x.stable; })[0] ||
            S.res.eq.filter(function (x) { return x.kind === 'center'; })[0];
    if (!e) return null;
    if (is2(S)) { var lam = E.rates2(S.econ, e.q); return { eq: e, th: E.stepThresholds({ re: [lam], im: [0] }) }; }
    return { eq: e, th: E.stepThresholds(e.lin) };
  }
};

function summary() {
  var n = S.res.eq.length;
  if (!n) return 'There is no equilibrium.';
  var st = S.res.eq.filter(function (e) { return e.stable; }).length;
  return n === 1 ? 'One equilibrium.' : n + ' equilibria, ' + st + ' of them stable.';
}

store.clone = clone;
store.pvec = function () { return pvec(); };
GE.store = store;
})(window);
