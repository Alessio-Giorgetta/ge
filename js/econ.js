/* econ.js: the economics, and nothing else. No DOM, no drawing.

   A pure exchange economy with L goods (2 or 3) and a population that is a
   continuum split into types. Type t has a population share s_t, a preference
   family with parameters, and a per-capita endowment e_t. Everything is per
   capita of the whole population, so aggregate endowment is
       omega = sum_t s_t e_t
   and aggregate excess demand is
       z(p) = sum_t s_t (x_t(p, p.e_t) - e_t).

   Excess demand is a correspondence. Each family's demand returns a set: a
   list of extreme bundles plus a flag saying whether mixtures of them are
   also optimal (convex: perfect substitutes at a tie) or not (non-convex:
   the all-or-nothing family at a tie). With a continuum of agents a type's
   aggregate demand is the convex hull either way (Aumann); with finitely many
   agents a non-convex type can only split into whole numbers of people, and
   that is the one place existence can fail.

   Notation follows Segal & Corrao, General Equilibrium (2026).
   Loaded as a classic script (window.GE.econ) and, for the tests, by jsc. */

(function (root) {
'use strict';

var GE = root.GE || (root.GE = {});

/* ---------------------------------------------------------------- helpers */

function dot(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }
function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
function unit(n, k, v) { var a = zeros(n); a[k] = v; return a; }
function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }

/* Weights a_l come in from the UI as one number per good. They are used
   normalized, so a two-good type can be described by a1 alone. */
function weights(prm, L) {
  var a = (prm.a || []).slice(0, L);
  while (a.length < L) a.push(1 / L);
  var s = sum(a);
  return a.map(function (v) { return Math.max(v, 1e-9) / s; });
}

/* ------------------------------------------------------ preference families

   Each family:
     u(x, prm, L)          utility of bundle x
     demand(p, w, prm, L)  { pts: [bundle, ...], convex: bool }
     ties(prm, L)          for L = 2: relative prices p1/p2 at which demand is
                           set-valued (the sampler evaluates these exactly)
     wealthLinear          true when demand is linear in wealth (homothetic);
                           the contract-curve solver uses it for speed only
*/

var FAMILIES = {};

FAMILIES.cd = {
  id: 'cd', label: 'Cobb–Douglas',
  formula: 'u = x₁^a x₂^(1−a)',
  params: ['a'],
  u: function (x, prm, L) {
    var a = weights(prm, L), v = 1;
    for (var l = 0; l < L; l++) v *= Math.pow(Math.max(x[l], 0), a[l]);
    return v;
  },
  demand: function (p, w, prm, L) {
    var a = weights(prm, L);
    return { pts: [a.map(function (al, l) { return al * w / p[l]; })], convex: true };
  },
  ties: function () { return []; },
  wealthLinear: true
};

FAMILIES.ces = {
  id: 'ces', label: 'CES',
  formula: 'u = (a x₁^ρ + (1−a) x₂^ρ)^(1/ρ), σ = 1/(1−ρ)',
  params: ['a', 'sigma'],
  u: function (x, prm, L) {
    var a = weights(prm, L), s = prm.sigma;
    if (Math.abs(s - 1) < 1e-6) return FAMILIES.cd.u(x, prm, L);
    var r = (s - 1) / s, v = 0;
    for (var l = 0; l < L; l++) {
      var xl = Math.max(x[l], 0);
      if (xl === 0 && r < 0) return 0;          // a complement missing entirely
      v += a[l] * Math.pow(xl, r);
    }
    return Math.pow(v, 1 / r);
  },
  demand: function (p, w, prm, L) {
    var a = weights(prm, L), s = prm.sigma;
    if (Math.abs(s - 1) < 1e-6) return FAMILIES.cd.demand(p, w, prm, L);
    var den = 0, l;
    for (l = 0; l < L; l++) den += Math.pow(a[l], s) * Math.pow(p[l], 1 - s);
    var x = [];
    for (l = 0; l < L; l++) x.push(w * Math.pow(a[l], s) * Math.pow(p[l], -s) / den);
    return { pts: [x], convex: true };
  },
  ties: function () { return []; },
  wealthLinear: true
};

/* Perfect complements: goods are consumed in the proportions a. */
FAMILIES.leontief = {
  id: 'leontief', label: 'Perfect complements',
  formula: 'u = min(x₁/a, x₂/(1−a))',
  params: ['a'],
  u: function (x, prm, L) {
    var a = weights(prm, L), v = Infinity;
    for (var l = 0; l < L; l++) v = Math.min(v, Math.max(x[l], 0) / a[l]);
    return v;
  },
  demand: function (p, w, prm, L) {
    var a = weights(prm, L), k = w / dot(p, a);
    return { pts: [a.map(function (al) { return al * k; })], convex: true };
  },
  ties: function () { return []; },
  wealthLinear: true
};

/* Corner families share their demand logic: spend everything on the good(s)
   with the highest a_l / p_l. */
function cornerDemand(p, w, prm, L, convex) {
  var a = weights(prm, L), best = -Infinity, l, r = [];
  for (l = 0; l < L; l++) r.push(a[l] / p[l]);
  for (l = 0; l < L; l++) best = Math.max(best, r[l]);
  var pts = [];
  for (l = 0; l < L; l++) if (r[l] >= best * (1 - 1e-12)) pts.push(unit(L, l, w / p[l]));
  return { pts: pts, convex: convex };
}

FAMILIES.subs = {
  id: 'subs', label: 'Perfect substitutes',
  formula: 'u = a x₁ + (1−a) x₂',
  params: ['a'],
  u: function (x, prm, L) { return dot(weights(prm, L), x.map(function (v) { return Math.max(v, 0); })); },
  demand: function (p, w, prm, L) { return cornerDemand(p, w, prm, L, true); },
  ties: function (prm, L) { var a = weights(prm, L); return L === 2 ? [a[0] / a[1]] : []; },
  wealthLinear: true
};

/* The non-convex twin of perfect substitutes: same corner demands, but at the
   tie price only the two corners are optimal, never a mix. */
FAMILIES.max = {
  id: 'max', label: 'All-or-nothing',
  formula: 'u = max(a x₁, (1−a) x₂)',
  params: ['a'],
  u: function (x, prm, L) {
    var a = weights(prm, L), v = 0;
    for (var l = 0; l < L; l++) v = Math.max(v, a[l] * Math.max(x[l], 0));
    return v;
  },
  demand: function (p, w, prm, L) { return cornerDemand(p, w, prm, L, false); },
  ties: function (prm, L) { var a = weights(prm, L); return L === 2 ? [a[0] / a[1]] : []; },
  wealthLinear: true
};

/* Quasilinear in good n (prm.num, 0-based), with curvature k on the others:
       u = x_n − sum_{l≠n} x_l^(−k) / k
   MWG's example in §8.1 of the notes is k = 8, with the two types quasilinear
   in different goods. */
FAMILIES.ql = {
  id: 'ql', label: 'Quasilinear',
  formula: 'u = x_n − Σ x_l^(−k)/k',
  params: ['num', 'k'],
  u: function (x, prm, L) {
    var n = prm.num | 0, k = prm.k, v = x[n];
    for (var l = 0; l < L; l++) if (l !== n) v -= Math.pow(Math.max(x[l], 1e-12), -k) / k;
    return v;
  },
  demand: function (p, w, prm, L) {
    var n = prm.num | 0, k = prm.k, e = 1 / (k + 1), x = zeros(L), spent = 0, l;
    // interior: marginal utility of good l equals its price in units of good n
    for (l = 0; l < L; l++) if (l !== n) { x[l] = Math.pow(p[n] / p[l], e); spent += p[l] * x[l]; }
    if (spent <= w) { x[n] = (w - spent) / p[n]; return { pts: [x], convex: true }; }
    // corner: too poor to buy any of good n; x_l proportional to p_l^(−1/(k+1))
    var den = 0;
    for (l = 0; l < L; l++) if (l !== n) den += p[l] * Math.pow(p[l], -e);
    for (l = 0; l < L; l++) x[l] = l === n ? 0 : (w / den) * Math.pow(p[l], -e);
    return { pts: [x], convex: true };
  },
  ties: function () { return []; },
  wealthLinear: false
};

/* ------------------------------------------------------------- the economy

   econ = {
     L: 2 | 3,
     N: Infinity | integer      population size; only non-convex types notice
     types: [{ id, name, family, prm, share, e: [..] }]
   }
*/

function omega(econ) {
  var w = zeros(econ.L);
  econ.types.forEach(function (t) { for (var l = 0; l < econ.L; l++) w[l] += t.share * t.e[l]; });
  return w;
}

/* Number of agents of each type when the population is finite. Largest
   remainder, so the counts always add up to N. */
function counts(econ) {
  if (!isFinite(econ.N)) return econ.types.map(function () { return Infinity; });
  var N = econ.N, raw = econ.types.map(function (t) { return t.share * N; });
  var c = raw.map(Math.floor), left = N - sum(c);
  var order = raw.map(function (r, i) { return [r - Math.floor(r), i]; }).sort(function (a, b) { return b[0] - a[0]; });
  for (var i = 0; i < left; i++) c[order[i % order.length][1]]++;
  return c;
}

function typeDemand(t, p, L) {
  var fam = FAMILIES[t.family];
  return fam.demand(p, dot(p, t.e), t.prm, L);
}

/* Single-valued selection of excess demand, for the smooth parts of the
   curve, for tâtonnement and for three goods. At a tie it takes the midpoint
   of the corners, which is the continuum economy's symmetric split. */
function excess(econ, p) {
  var L = econ.L, z = zeros(L);
  econ.types.forEach(function (t) {
    var d = typeDemand(t, p, L), x = zeros(L);
    d.pts.forEach(function (pt) { for (var l = 0; l < L; l++) x[l] += pt[l] / d.pts.length; });
    for (var l = 0; l < L; l++) z[l] += t.share * (x[l] - t.e[l]);
  });
  return z;
}

/* ---- the two-good correspondence --------------------------------------

   With two goods the price is q = p1/p2 and the price vector is (q, 1).
   z1(q) is returned as a list of disjoint closed intervals: one degenerate
   interval where demand is single-valued; a filled interval where a convex
   type (or a non-convex type in a continuum) is indifferent; a ladder of
   points where a finite number of non-convex agents must each pick a corner. */

function pvec(q) { return [q, 1]; }

function mergeIntervals(list) {
  list.sort(function (a, b) { return a[0] - b[0]; });
  var out = [];
  list.forEach(function (iv) {
    var last = out[out.length - 1];
    if (last && iv[0] <= last[1] + 1e-12) last[1] = Math.max(last[1], iv[1]);
    else out.push([iv[0], iv[1]]);
  });
  return out;
}

function minkowski(A, B) {
  var out = [];
  A.forEach(function (a) { B.forEach(function (b) { out.push([a[0] + b[0], a[1] + b[1]]); }); });
  return mergeIntervals(out);
}

function z1Set(econ, q) {
  var p = pvec(q), cnt = counts(econ), acc = [[0, 0]];
  econ.types.forEach(function (t, i) {
    var d = typeDemand(t, p, 2), c = d.pts.map(function (pt) { return t.share * (pt[0] - t.e[0]); });
    var lo = Math.min.apply(null, c), hi = Math.max.apply(null, c), part;
    if (c.length === 1) part = [[c[0], c[0]]];
    else if (d.convex || !isFinite(cnt[i])) part = [[lo, hi]];
    else {
      // n agents, each at one corner: k of them at lo, n − k at hi
      var n = Math.max(cnt[i], 0);
      part = [];
      if (n === 0) part.push([0, 0]);
      for (var k = 0; k <= n; k++) { var v = lo + (hi - lo) * k / n; part.push([v, v]); }
    }
    acc = minkowski(acc, part);
  });
  return acc;
}

function z1(econ, q) { return excess(econ, pvec(q))[0]; }

function allTies(econ) {
  var out = [];
  econ.types.forEach(function (t) { out = out.concat(FAMILIES[t.family].ties(t.prm, 2)); });
  return out.filter(function (v) { return v > 0 && isFinite(v); }).sort(function (a, b) { return a - b; });
}

function contains0(set) {
  for (var i = 0; i < set.length; i++) if (set[i][0] <= 1e-10 && set[i][1] >= -1e-10) return true;
  return false;
}

/* Sample z1 on a log grid, with every tie price inserted exactly. Returns
   [{ q, set, z }] where z is the single-valued selection. */
function sampleZ1(econ, qmin, qmax, n) {
  var ties = allTies(econ).filter(function (v) { return v >= qmin && v <= qmax; });
  var lo = Math.log(qmin), hi = Math.log(qmax), pts = [], i;
  function onTie(q) { return ties.some(function (v) { return Math.abs(q / v - 1) < 1e-9; }); }
  for (i = 0; i <= n; i++) {
    var q = Math.exp(lo + (hi - lo) * i / n);
    if (!onTie(q)) pts.push({ q: q, tie: false });   // a tie price is sampled as a tie, never as a point
  }
  ties.forEach(function (v) { pts.push({ q: v, tie: true }); });
  pts.sort(function (a, b) { return a.q - b.q; });
  return pts.map(function (s) {
    var set = s.tie ? z1Set(econ, s.q) : null, z = z1(econ, s.q);
    return { q: s.q, tie: s.tie, set: set, z: z };
  });
}

/* ---- equilibria with two goods -----------------------------------------

   Every relative price q with 0 ∈ z1(q). Each one is classified by what z1
   does on either side: + then − is stable under tâtonnement (prices fall
   back toward it from both sides), − then + is unstable.

   Also reported: "gaps", tie prices where z1 changes sign but the set at the
   jump does not contain zero. Those are crossings that existence needed and
   did not get. */

var QMIN = 1 / 64, QMAX = 64;

function findEquilibria2(econ, opts) {
  opts = opts || {};
  var qmin = opts.qmin || QMIN, qmax = opts.qmax || QMAX, n = opts.n || 1600;
  var S = sampleZ1(econ, qmin, qmax, n), eq = [], gaps = [];
  var tol = 1e-11;

  function bisect(a, b) {
    var za = z1(econ, a);
    for (var k = 0; k < 80; k++) {
      var m = Math.sqrt(a * b), zm = z1(econ, m);
      if ((zm > 0) === (za > 0)) { a = m; za = zm; } else b = m;
    }
    return Math.sqrt(a * b);
  }
  function sideSign(q, dir) {
    var h = 1e-6;
    return Math.sign(z1(econ, q * Math.exp(dir * h)));
  }

  var isZero = function (s) { return !s.tie && Math.abs(s.z) < tol; };

  for (var i = 0; i < S.length; i++) {
    var s = S[i];
    if (s.tie) {
      var l = sideSign(s.q, -1), r = sideSign(s.q, +1);
      if (contains0(s.set)) {
        eq.push({ q: s.q, kind: 'tie', stable: l > 0 && r < 0, unstable: l < 0 && r > 0, set: s.set });
      } else if (l !== r && l !== 0 && r !== 0) {
        gaps.push({ q: s.q, set: s.set, from: l, to: r });
      }
      continue;
    }
    if (isZero(s)) {
      // a run of exact zeros: one grid point is a root that happened to land
      // on the grid; two or more is a continuum of equilibria (§8.2)
      var j = i;
      while (j + 1 < S.length && isZero(S[j + 1])) j++;
      var before = S[i - 1], after = S[j + 1];
      var sb = before ? Math.sign(before.tie ? sideSign(s.q, -1) : before.z) : 0;
      var sa = after ? Math.sign(after.tie ? sideSign(S[j].q, +1) : after.z) : 0;
      if (j === i) eq.push({ q: s.q, kind: 'regular', stable: sb > 0 && sa < 0, unstable: sb < 0 && sa > 0 });
      else eq.push({ q: Math.sqrt(s.q * S[j].q), kind: 'segment', range: [s.q, S[j].q], stable: false, unstable: false });
      i = j;
      continue;
    }
    var nx = S[i + 1];
    if (!nx || nx.tie || isZero(nx)) continue;
    if ((s.z > 0) !== (nx.z > 0)) {
      var q = bisect(s.q, nx.q);
      eq.push({ q: q, kind: 'regular', stable: s.z > 0, unstable: s.z < 0 });
    }
  }

  eq.sort(function (a, b) { return a.q - b.q; });
  eq.forEach(function (e, k) { e.index = k; });

  // what happens at the edges of the price range: is a good free?
  var zLo = S[0].z, zHi = S[S.length - 1].z;
  return { eq: eq, gaps: gaps, edge: { low: Math.sign(zLo), high: Math.sign(zHi) }, samples: S };
}

/* A cheap count of equilibria for maps: sign changes of z1 on a log grid,
   plus tie prices whose set contains zero. No bisection, no objects kept. */
function countEquilibria2(econ, n, qmin, qmax) {
  qmin = qmin || QMIN; qmax = qmax || QMAX; n = n || 240;
  var ties = allTies(econ), c = 0, prev = null, prevQ = 0, lo = Math.log(qmin), hi = Math.log(qmax);
  for (var i = 0; i <= n; i++) {
    var q = Math.exp(lo + (hi - lo) * i / n), z = z1(econ, q);
    // a sign change across a tie price is the tie's business, counted below
    if (prev !== null && (z > 0) !== (prev > 0) && !ties.some(function (t) { return t > prevQ && t <= q; })) c++;
    prev = z; prevQ = q;
  }
  ties.forEach(function (q) { if (q >= qmin && q <= qmax && contains0(z1Set(econ, q))) c++; });
  return c;
}

/* ---- one market at a time (two goods) ----------------------------------

   The market for good l alone, with the other good as numeraire and
   r = p_l / p_other the price. At r each type is a net buyer or a net seller
   of good l, and the two sides of the market are
       D(r) = Σ s_t max(x_tl − e_tl, 0)    what net buyers want
       S(r) = Σ s_t max(e_tl − x_tl, 0)    what net sellers offer
   so D − S = z_l. Sellers' income is the value of what they own, so it rises
   with r: a seller who likes good l enough keeps more of it as it gets
   dearer, and supply bends backward. That endowment income effect is where
   multiple equilibria come from.

   With rRef given, the curves are the ones a partial-equilibrium analysis of
   this one market would draw: who buys and who sells is fixed at rRef, and
   so are their incomes, at their value there in units of the numeraire.
   (Frozen incomes alone would let a seller turn buyer at low prices, which
   is an artifact of the freeze, not of the economy.) At r = rRef the two
   versions agree. */
function marketSides(econ, l, r, rRef) {
  var o = 1 - l, p = l === 0 ? [r, 1] : [1, r], D = 0, S = 0, net = [];
  var side = rRef === undefined ? null : marketSides(econ, l, rRef).net;
  econ.types.forEach(function (t, i) {
    var w = (rRef === undefined ? r : rRef) * t.e[l] + t.e[o];
    var d = FAMILIES[t.family].demand(p, w, t.prm, 2), x = 0;
    d.pts.forEach(function (pt) { x += pt[l] / d.pts.length; });
    var n = t.share * (x - t.e[l]);
    net.push(n);
    var s = (side && Math.sign(side[i])) || Math.sign(n);
    if (s > 0) D += Math.max(n, 0); else if (s < 0) S += Math.max(-n, 0);
  });
  return { D: D, S: S, net: net };
}

/* At a tie price demand is a set, and so are D and S: the range each covers
   as indifferent agents switch sides. discrete is true when finitely many
   non-convex agents can only split in whole numbers, so not every point of
   the range can be reached. */
function marketSet(econ, l, r) {
  var p = l === 0 ? [r, 1] : [1, r], cnt = counts(econ), D = [0, 0], S = [0, 0], discrete = false;
  econ.types.forEach(function (t, i) {
    var d = typeDemand(t, p, 2), c = d.pts.map(function (pt) { return t.share * (pt[l] - t.e[l]); });
    var lo = Math.min.apply(null, c), hi = Math.max.apply(null, c);
    if (c.length > 1 && !d.convex && isFinite(cnt[i])) discrete = true;
    D[0] += Math.max(lo, 0); D[1] += Math.max(hi, 0);
    S[0] += Math.max(-hi, 0); S[1] += Math.max(-lo, 0);
  });
  return { D: D, S: S, discrete: discrete };
}

/* ---- tâtonnement --------------------------------------------------------

   The notes' rule, p(t+1) = p(t) + α z(p(t)), on the price simplex: after
   each step prices are floored at a small positive number and renormalized
   to sum to one, which changes no relative price. */

function normalize(p) {
  var s = sum(p);
  return p.map(function (v) { return v / s; });
}

function tatonnementStep(econ, p, alpha) {
  var z = excess(econ, p), next = [];
  for (var l = 0; l < econ.L; l++) next.push(Math.max(p[l] + alpha * z[l], 1e-6));
  return { p: normalize(next), z: z };
}

/* Continuous-time tâtonnement with two goods, solved exactly: from q, prices
   move in the direction of z1 until they reach the first price where z1 can
   be zero. That is where dq/dt = α z1(q) comes to rest. A gap (a jump over
   zero with no zero in it) stops the price at the jump, where it chatters
   forever, and is reported as such. */
function settle2(econ, q, res) {
  res = res || findEquilibria2(econ);
  var z = z1(econ, q);
  if (Math.abs(z) < 1e-10) return { q: q, eq: nearestEq(res.eq, q), stuck: null };
  var dir = z > 0 ? 1 : -1, best = null;
  res.eq.forEach(function (e) {
    var lo = e.kind === 'segment' ? e.range[0] : e.q, hi = e.kind === 'segment' ? e.range[1] : e.q;
    var hit = dir > 0 ? (lo >= q ? lo : (hi >= q ? q : null)) : (hi <= q ? hi : (lo <= q ? q : null));
    if (hit === null) return;
    if (!best || Math.abs(Math.log(hit / q)) < Math.abs(Math.log(best.q / q))) best = { q: hit, eq: e };
  });
  var gap = null;
  res.gaps.forEach(function (g) {
    var ahead = dir > 0 ? g.q >= q : g.q <= q;
    if (ahead && (!gap || Math.abs(Math.log(g.q / q)) < Math.abs(Math.log(gap.q / q)))) gap = g;
  });
  if (gap && (!best || Math.abs(Math.log(gap.q / q)) < Math.abs(Math.log(best.q / q)))) {
    return { q: gap.q, eq: null, stuck: gap };
  }
  if (best) return { q: best.q, eq: best.eq, stuck: null };
  // ran off the price range: a good is (nearly) free
  return { q: dir > 0 ? QMAX : QMIN, eq: null, stuck: null, escaped: dir };
}

function nearestEq(list, q) {
  var best = null;
  list.forEach(function (e) {
    if (!best || Math.abs(Math.log(e.q / q)) < Math.abs(Math.log(best.q / q))) best = e;
  });
  return best;
}

/* ---- three goods --------------------------------------------------------

   Prices live on the simplex p1 + p2 + p3 = 1. Tâtonnement moves them along
   the projected field f(p) = z(p) − p Σ z(p), which is what the normalized
   rule p ← (p + αz)/(1 + αΣz) does for small α, and which keeps the sum at 1.

   Equilibria: a grid on the simplex, then damped Newton on z1 = z2 = 0 from
   each local minimum of ‖z‖ (by Walras' law z3 = 0 follows). Each one is
   classified by the eigenvalues of the Jacobian of f, in coordinates (p1, p2):
   both real parts negative is stable, a negative determinant is a saddle, both
   positive is a source, and purely imaginary is a centre (Scarf's case:
   continuous tâtonnement circles it forever). */

function field3(econ, p) {
  var z = excess(econ, p), s = z[0] + z[1] + z[2];
  return [z[0] - p[0] * s, z[1] - p[1] * s, z[2] - p[2] * s];
}

function scaledErr(econ, p, w) {
  var z = excess(econ, p);
  return Math.hypot(z[0] / w[0], z[1] / w[1], z[2] / w[2]);
}

function jac2(fn, p, h) {
  // derivative of fn's first two components w.r.t. p1 and p2, p3 = 1 − p1 − p2
  h = h || 1e-6;
  var J = [[0, 0], [0, 0]];
  for (var k = 0; k < 2; k++) {
    var a = p.slice(), b = p.slice();
    a[k] += h; a[2] -= h; b[k] -= h; b[2] += h;
    var fa = fn(a), fb = fn(b);
    J[0][k] = (fa[0] - fb[0]) / (2 * h);
    J[1][k] = (fa[1] - fb[1]) / (2 * h);
  }
  return J;
}

function newton3(econ, p0, w) {
  var p = p0.slice(), F = function (q) { var z = excess(econ, q); return [z[0] / w[0], z[1] / w[1]]; };
  var f = F(p), nf = Math.hypot(f[0], f[1]);
  for (var it = 0; it < 80 && nf > 1e-13; it++) {
    var J = jac2(F, p, 1e-7), det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
    if (!isFinite(det) || Math.abs(det) < 1e-18) break;
    var d0 = -(J[1][1] * f[0] - J[0][1] * f[1]) / det, d1 = -(-J[1][0] * f[0] + J[0][0] * f[1]) / det;
    var t = 1, ok = false;
    while (t > 1e-5) {
      var q = [p[0] + t * d0, p[1] + t * d1, 0];
      q[2] = 1 - q[0] - q[1];
      if (q[0] > 1e-9 && q[1] > 1e-9 && q[2] > 1e-9) {
        var fq = F(q), nq = Math.hypot(fq[0], fq[1]);
        if (nq < nf) { p = q; f = fq; nf = nq; ok = true; break; }
      }
      t /= 2;
    }
    if (!ok) break;
  }
  return { p: p, err: scaledErr(econ, p, w) };
}

function classify3(econ, p) {
  var J = jac2(function (q) { return field3(econ, q); }, p, 1e-6);
  var tr = J[0][0] + J[1][1], det = J[0][0] * J[1][1] - J[0][1] * J[1][0], disc = tr * tr - 4 * det;
  var mod = Math.sqrt(Math.abs(det)), kind;
  if (det < 0) kind = 'saddle';
  else if (Math.abs(tr) < 1e-3 * Math.max(mod, 1e-12) && disc < 0) kind = 'center';
  else kind = tr < 0 ? 'stable' : 'source';
  // eigenvalues of J, for the auctioneer's step-size thresholds
  var re, im;
  if (disc >= 0) { var r = Math.sqrt(disc); re = [(tr + r) / 2, (tr - r) / 2]; im = [0, 0]; }
  else { re = [tr / 2, tr / 2]; im = [Math.sqrt(-disc) / 2, -Math.sqrt(-disc) / 2]; }
  return { kind: kind, tr: tr, det: det, re: re, im: im, rate: Math.max(Math.hypot(re[0], im[0]), Math.hypot(re[1], im[1])) };
}

function findEquilibria3(econ, opts) {
  opts = opts || {};
  var n = opts.n || 36, w = omega(econ), grid = {}, i, j;
  for (i = 1; i < n; i++) for (j = 1; i + j < n; j++) {
    grid[i + ',' + j] = scaledErr(econ, [i / n, j / n, (n - i - j) / n], w);
  }
  var starts = [[1 / 3, 1 / 3, 1 / 3]];
  var nb = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
  for (i = 1; i < n; i++) for (j = 1; i + j < n; j++) {
    var v = grid[i + ',' + j], isMin = true;
    for (var k = 0; k < 6; k++) {
      var u = grid[(i + nb[k][0]) + ',' + (j + nb[k][1])];
      if (u !== undefined && u < v) { isMin = false; break; }
    }
    if (isMin) starts.push([i / n, j / n, (n - i - j) / n]);
  }
  var eq = [];
  starts.forEach(function (s) {
    var r = newton3(econ, s, w);
    if (!(r.err < 1e-8)) return;
    if (eq.some(function (e) { return Math.hypot(e.p[0] - r.p[0], e.p[1] - r.p[1]) < 1e-5; })) return;
    var c = classify3(econ, r.p);
    eq.push({ p: r.p, kind: c.kind, stable: c.kind === 'stable', unstable: c.kind === 'source' || c.kind === 'saddle', lin: c });
  });
  eq.sort(function (a, b) { return a.p[0] - b.p[0] || a.p[1] - b.p[1]; });
  eq.forEach(function (e, k) { e.index = k; });
  return { eq: eq, gaps: [], samples: null, edge: null };
}

/* Continuous-time tâtonnement from p: integrate dp/dt = f(p) (RK4, with
   steps sized to the field) and stop at the stable equilibrium it reaches.
   With no stable equilibrium (Scarf) it never arrives, and says so. */
function rk4(econ, p, h) {
  var add = function (a, b, s) { return [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]]; };
  var k1 = field3(econ, p), k2 = field3(econ, add(p, k1, h / 2)), k3 = field3(econ, add(p, k2, h / 2)), k4 = field3(econ, add(p, k3, h));
  var q = [0, 1, 2].map(function (l) { return Math.max(p[l] + h / 6 * (k1[l] + 2 * k2[l] + 2 * k3[l] + k4[l]), 1e-9); });
  return normalize(q);
}

function settle3(econ, p, res) {
  var stable = res.eq.filter(function (e) { return e.stable; });
  if (!stable.length) return { p: p, eq: null, cycling: true };
  var rate = Math.max.apply(null, res.eq.map(function (e) { return e.lin.rate; }).concat([1e-3]));
  var hmax = 0.8 / rate, q = p.slice();
  for (var it = 0; it < 6000; it++) {
    for (var s = 0; s < stable.length; s++) {
      if (Math.hypot(q[0] - stable[s].p[0], q[1] - stable[s].p[1]) < 2e-4) return { p: stable[s].p.slice(), eq: stable[s] };
    }
    var f = field3(econ, q), nf = Math.hypot(f[0], f[1], f[2]);
    q = rk4(econ, q, Math.min(0.01 / Math.max(nf, 1e-12), hmax));
  }
  var near = null, best = Infinity;
  res.eq.forEach(function (e) { var d = Math.hypot(q[0] - e.p[0], q[1] - e.p[1]); if (d < best) { best = d; near = e; } });
  return best < 0.02 && near.stable ? { p: near.p.slice(), eq: near } : { p: q, eq: null, cycling: true };
}

/* The path continuous tâtonnement would take from p, for drawing. Steps are
   sized by arc length, so a slow spiral and a fast one get equal detail. */
function path3(econ, p, maxSteps, ds) {
  maxSteps = maxSteps || 700; ds = ds || 0.004;
  var out = [p.slice()], q = p.slice(), travelled = 0;
  for (var i = 0; i < maxSteps; i++) {
    var f = field3(econ, q), nf = Math.hypot(f[0], f[1], f[2]);
    if (nf < 1e-9) break;
    q = rk4(econ, q, ds / nf);
    out.push(q);
    travelled += ds;
    if (Math.min(q[0], q[1], q[2]) < 1e-4) break;
  }
  return out;
}

/* ---- the auctioneer's step size ----------------------------------------

   Near a stable equilibrium the discrete rule multiplies the distance to it
   by (1 + αλ) each step, λ an eigenvalue of the continuous dynamics. With a
   real λ < 0 the steps start to overshoot once α > 1/|λ| and diverge once
   α > 2/|λ|. With complex λ = a ± bi, they diverge once α > −2a/|λ|²; in
   Scarf's centre a = 0, so every α > 0 spirals out. */
function rates2(econ, q) {
  // slope of the one-dimensional field on the simplex at q: f1 = z1 − p1 Σz
  var p1 = q / (1 + q), h = 1e-6;
  var f = function (x) { var p = [x, 1 - x], z = excess(econ, p); return z[0] - x * (z[0] + z[1]); };
  return (f(p1 + h) - f(p1 - h)) / (2 * h);
}

function stepThresholds(lin) {
  // lin: { re: [..], im: [..] } eigenvalues of the continuous dynamics
  var over = Infinity, div = Infinity;
  for (var k = 0; k < lin.re.length; k++) {
    var a = lin.re[k], b = lin.im[k], m2 = a * a + b * b;
    if (a >= 0) { div = 0; continue; }
    div = Math.min(div, -2 * a / m2);
    over = Math.min(over, b === 0 ? 1 / Math.abs(a) : 0);
  }
  return { overshoot: over, diverge: div };
}

/* ---- allocations, welfare, Edgeworth geometry ------------------------- */

function utility(t, x, L) { return FAMILIES[t.family].u(x, t.prm, L); }

/* Each type's demanded bundle (per capita of that type) at price vector p.
   At a tie, the midpoint selection, plus the corners for drawing. */
function allocation(econ, p) {
  return econ.types.map(function (t) {
    var d = typeDemand(t, p, econ.L), x = zeros(econ.L);
    d.pts.forEach(function (pt) { for (var l = 0; l < econ.L; l++) x[l] += pt[l] / d.pts.length; });
    return { x: x, corners: d.pts, convex: d.convex, u: utility(t, x, econ.L), u0: utility(t, t.e, econ.L) };
  });
}

/* The indifference curve of type t through utility level ubar, in t's own
   per-capita coordinates (two goods). Traced along rays from the origin, since
   every family on the menu is increasing along rays; that also catches the
   kinks of perfect complements and the reversed kink of all-or-nothing. */
function indifference(t, ubar, xmax, ymax, n) {
  n = n || 240;
  var fam = FAMILIES[t.family], out = [];
  for (var i = 0; i <= n; i++) {
    var th = (Math.PI / 2) * (0.0005 + 0.999 * i / n), c = Math.cos(th), s = Math.sin(th);
    var R = 4 * Math.hypot(xmax, ymax), lo = 0, hi = R;
    if (fam.u([c * hi, s * hi], t.prm, 2) < ubar) continue;
    for (var k = 0; k < 60; k++) {
      var m = (lo + hi) / 2;
      if (fam.u([c * m, s * m], t.prm, 2) >= ubar) hi = m; else lo = m;
    }
    out.push([c * hi, s * hi]);
  }
  return out;
}

/* Offer curve of type t: its demanded bundle as the price sweeps, per capita. */
function offerCurve(t, n) {
  n = n || 200;
  var out = [];
  for (var i = 0; i <= n; i++) {
    var q = Math.exp(Math.log(1 / 40) + (Math.log(40) - Math.log(1 / 40)) * i / n);
    var d = typeDemand(t, [q, 1], 2);
    if (d.pts.length === 1) out.push(d.pts[0]);
  }
  return out;
}

/* Marginal rate of substitution u1/u2 (units of good 2 per unit of good 1),
   by central differences. Only meaningful for the smooth families. */
function mrs(t, x) {
  var fam = FAMILIES[t.family], h1 = 1e-6 * Math.max(1, x[0]), h2 = 1e-6 * Math.max(1, x[1]);
  var u1 = (fam.u([x[0] + h1, x[1]], t.prm, 2) - fam.u([Math.max(x[0] - h1, 0), x[1]], t.prm, 2)) / (x[0] + h1 - Math.max(x[0] - h1, 0));
  var u2 = (fam.u([x[0], x[1] + h2], t.prm, 2) - fam.u([x[0], Math.max(x[1] - h2, 0)], t.prm, 2)) / (x[1] + h2 - Math.max(x[1] - h2, 0));
  return u1 / u2;
}

var SMOOTH = { cd: true, ces: true, ql: true };

/* Contract curve for two types, in type A's aggregate holdings X_A. For each
   X_A1 on a grid, the X_A2 where MRS_A = MRS_B. With convex preferences
   MRS_A − MRS_B rises in X_A2, so bisection finds it. Where it has no root
   in the box the curve runs along an edge. That is the right answer when
   preferences are identical too, where a price sweep fails because every
   split clears at the same price.
   Returns [] for the kinked families, whose Pareto sets are not curves. */
function contractCurve(econ, n) {
  if (econ.types.length !== 2) return [];
  var A = econ.types[0], B = econ.types[1];
  if (!SMOOTH[A.family] || !SMOOTH[B.family]) return [];
  n = n || 120;
  var w = omega(econ), out = [];
  function h(X1, X2) {
    var xa = [X1 / A.share, X2 / A.share], xb = [(w[0] - X1) / B.share, (w[1] - X2) / B.share];
    return mrs(A, xa) - mrs(B, xb);
  }
  for (var i = 1; i < n; i++) {
    var X1 = w[0] * i / n, lo = w[1] * 1e-6, hi = w[1] * (1 - 1e-6), flo = h(X1, lo), fhi = h(X1, hi), X2;
    if (!isFinite(flo) || !isFinite(fhi)) continue;
    if (flo >= 0) X2 = 0;
    else if (fhi <= 0) X2 = w[1];
    else {
      for (var k = 0; k < 60; k++) { var m = (lo + hi) / 2; if (h(X1, m) > 0) hi = m; else lo = m; }
      X2 = (lo + hi) / 2;
    }
    var xa = [X1 / A.share, Math.max(X2, 1e-9) / A.share];
    out.push({ XA: [X1, X2], q: mrs(A, xa) });
  }
  return out;
}

/* Second welfare theorem, two types: at price vector p, the wealth split
   (A's aggregate wealth W_A) under which demands clear the market. */
function supportingSplit(econ, p, w) {
  var A = econ.types[0], B = econ.types[1], W = dot(p, w);
  function f(WA) {
    var xa = FAMILIES[A.family].demand(p, WA / A.share, A.prm, 2).pts[0];
    var xb = FAMILIES[B.family].demand(p, (W - WA) / B.share, B.prm, 2).pts[0];
    return { g: A.share * xa[0] + B.share * xb[0] - w[0], xa: xa };
  }
  var lo = 0, hi = W, flo = f(lo).g, fhi = f(hi).g;
  if ((flo > 0) === (fhi > 0)) return null;
  for (var k = 0; k < 60; k++) {
    var m = (lo + hi) / 2, fm = f(m).g;
    if ((fm > 0) === (flo > 0)) { lo = m; flo = fm; } else hi = m;
  }
  var WA = (lo + hi) / 2, xa = f(WA).xa;
  var XA = [A.share * xa[0], A.share * xa[1]];
  if (XA[0] < -1e-9 || XA[1] < -1e-9 || XA[0] > w[0] + 1e-9 || XA[1] > w[1] + 1e-9) return null;
  return { XA: XA, WA: WA };
}

/* ------------------------------------------------------------------ export */

GE.econ = {
  FAMILIES: FAMILIES, QMIN: QMIN, QMAX: QMAX,
  dot: dot, sum: sum, clamp: clamp, weights: weights,
  omega: omega, counts: counts, typeDemand: typeDemand,
  excess: excess, z1: z1, z1Set: z1Set, sampleZ1: sampleZ1, allTies: allTies, contains0: contains0,
  findEquilibria2: findEquilibria2, settle2: settle2, countEquilibria2: countEquilibria2,
  marketSides: marketSides, marketSet: marketSet,
  normalize: normalize, tatonnementStep: tatonnementStep,
  field3: field3, findEquilibria3: findEquilibria3, classify3: classify3, settle3: settle3, path3: path3,
  rates2: rates2, stepThresholds: stepThresholds,
  utility: utility, allocation: allocation,
  indifference: indifference, offerCurve: offerCurve, mrs: mrs, SMOOTH: SMOOTH,
  contractCurve: contractCurve, supportingSplit: supportingSplit
};

})(typeof window !== 'undefined' ? window : this);
