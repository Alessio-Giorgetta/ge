/* Tests for js/econ.js. No node on this machine, so they run under the
   JavaScriptCore shell that ships with macOS:

     sh test/run.sh

   Each check prints PASS or FAIL; the run ends with a count. */

var E = GE.econ, fails = 0, passes = 0;
var out = typeof print === 'function' ? print : console.log;

function ok(cond, msg) {
  if (cond) { passes++; out('PASS  ' + msg); } else { fails++; out('FAIL  ' + msg); }
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b)); }
function T(id, family, prm, share, e) { return { id: id, name: id, family: family, prm: prm, share: share, e: e }; }
function econ2(types, N) { return { L: 2, N: N === undefined ? Infinity : N, types: types }; }

/* 1. Cobb–Douglas closed form: q* = Σ s a e2 / Σ s (1−a) e1 */
(function () {
  var ec = econ2([T('A', 'cd', { a: [0.3, 0.7] }, 0.4, [3, 1]), T('B', 'cd', { a: [0.6, 0.4] }, 0.6, [1, 2])]);
  var num = 0.4 * 0.3 * 1 + 0.6 * 0.6 * 2, den = 0.4 * 0.7 * 3 + 0.6 * 0.4 * 1;
  var r = E.findEquilibria2(ec);
  ok(r.eq.length === 1, 'Cobb–Douglas: exactly one equilibrium (got ' + r.eq.length + ')');
  ok(r.eq.length && near(r.eq[0].q, num / den, 1e-8), 'Cobb–Douglas: q* matches closed form ' + (num / den).toFixed(6));
  ok(r.eq.length && r.eq[0].stable, 'Cobb–Douglas: the equilibrium is stable');
})();

/* 2. Walras' law p·z(p) = 0 for every family, at random prices */
(function () {
  var fams = [['cd', { a: [0.4, 0.6] }], ['ces', { a: [0.7, 0.3], sigma: 0.4 }], ['ces', { a: [0.5, 0.5], sigma: 3 }],
              ['leontief', { a: [0.5, 0.5] }], ['subs', { a: [0.3, 0.7] }], ['max', { a: [0.6, 0.4] }],
              ['ql', { num: 0, k: 8 }], ['ql', { num: 1, k: 2 }]];
  var worst = 0;
  fams.forEach(function (f, i) {
    var ec = econ2([T('A', f[0], f[1], 0.5, [1.5, 0.2]), T('B', 'cd', { a: [0.5, 0.5] }, 0.5, [0.3, 2])]);
    for (var k = 0; k < 40; k++) {
      var q = Math.exp(-3 + 6 * ((k * 0.6180339887) % 1)), z = E.excess(ec, [q, 1]);
      worst = Math.max(worst, Math.abs(q * z[0] + z[1]));
    }
  });
  ok(worst < 1e-9, "Walras' law holds for every family (worst |p·z| = " + worst.toExponential(2) + ')');
})();

/* 3. MWG §8.1: three equilibria at 1/2, 1, 2; stable, unstable, stable */
var r9 = Math.pow(2, 8 / 9) - Math.pow(2, 1 / 9);
var MWG = econ2([T('A', 'ql', { num: 0, k: 8 }, 0.5, [2, r9]), T('B', 'ql', { num: 1, k: 8 }, 0.5, [r9, 2])]);
(function () {
  var r = E.findEquilibria2(MWG), q = r.eq.map(function (e) { return e.q; });
  ok(r.eq.length === 3, 'MWG: three equilibria (got ' + r.eq.length + ': ' + q.map(function (v) { return v.toFixed(4); }).join(', ') + ')');
  ok(r.eq.length === 3 && near(q[0], 0.5, 1e-7) && near(q[1], 1, 1e-7) && near(q[2], 2, 1e-7), 'MWG: at exactly 1/2, 1 and 2');
  ok(r.eq.length === 3 && r.eq[0].stable && r.eq[1].unstable && r.eq[2].stable, 'MWG: stable, unstable, stable');
  // the notes' closed form for z1, times the population weight 1/2
  var worst = 0;
  [0.3, 0.7, 1.4, 3].forEach(function (p) {
    var zn = r9 * (1 / p - 1) - Math.pow(1 / p, 8 / 9) + Math.pow(1 / p, 1 / 9);
    worst = Math.max(worst, Math.abs(E.z1(MWG, p) - zn / 2));
  });
  ok(worst < 1e-12, "MWG: z1 matches the notes' closed form (worst error " + worst.toExponential(2) + ')');
  var s1 = E.settle2(MWG, 0.8), s2 = E.settle2(MWG, 1.5);
  ok(near(s1.q, 0.5, 1e-7) && near(s2.q, 2, 1e-7), 'MWG: from 0.8 prices settle at 1/2, from 1.5 at 2');
})();

/* 4. CES with strong complements and mirrored home bias: three equilibria */
(function () {
  var ec = econ2([T('A', 'ces', { a: [0.95, 0.05], sigma: 0.2 }, 0.5, [1, 0]), T('B', 'ces', { a: [0.05, 0.95], sigma: 0.2 }, 0.5, [0, 1])]);
  var r = E.findEquilibria2(ec), q = r.eq.map(function (e) { return e.q; });
  ok(r.eq.length === 3, 'CES home bias: three equilibria (' + q.map(function (v) { return v.toFixed(3); }).join(', ') + ')');
  ok(r.eq.length === 3 && near(q[0] * q[2], 1, 1e-6) && near(q[1], 1, 1e-8), 'CES home bias: mirror symmetry q_low · q_high = 1');
})();

/* 5. Existence: perfect substitutes fill the jump, all-or-nothing does not */
(function () {
  function mk(fam, N) {
    return econ2([T('A', 'cd', { a: [0.5, 0.5] }, 0.5, [1, 1]), T('B', fam, { a: [0.5, 0.5] }, 0.5, [1, 1])], N);
  }
  var subs = E.findEquilibria2(mk('subs'));
  ok(subs.eq.length === 1 && subs.eq[0].kind === 'tie' && near(subs.eq[0].q, 1), 'substitutes: one equilibrium, at the tie q = 1');
  var cont = E.findEquilibria2(mk('max', Infinity));
  ok(cont.eq.length === 1 && cont.gaps.length === 0, 'all-or-nothing, continuum: the jump is convexified, equilibrium exists');
  var two = E.findEquilibria2(mk('max', 2));
  ok(two.eq.length === 0 && two.gaps.length === 1, 'all-or-nothing, one agent of each type: no equilibrium, one gap');
  var set = E.z1Set(mk('max', 2), 1);
  ok(set.length === 2 && near(set[0][0], -0.5) && near(set[1][0], 0.5), 'all-or-nothing, N = 2: z1(1) = {−½, ½}');
  var four = E.findEquilibria2(mk('max', 4));
  ok(four.eq.length === 1, 'all-or-nothing, two agents of the type: existence restored (the lucky split)');
  var six = E.findEquilibria2(mk('max', 6));
  ok(six.eq.length === 0 && six.gaps.length === 1, 'all-or-nothing, three agents: gone again');
  var st = E.settle2(mk('max', 2), 0.5);
  ok(st.stuck && near(st.q, 1), 'all-or-nothing, N = 2: tâtonnement gets stuck chattering at q = 1');
})();

/* 6. Discrete tâtonnement converges for Cobb–Douglas */
(function () {
  var ec = econ2([T('A', 'cd', { a: [0.5, 0.5] }, 0.5, [1, 0]), T('B', 'cd', { a: [0.5, 0.5] }, 0.5, [0, 1])]);
  var p = [0.9, 0.1];
  for (var k = 0; k < 400; k++) p = E.tatonnementStep(ec, p, 0.5).p;
  ok(near(p[0] / p[1], 1, 1e-6), 'tâtonnement: Cobb–Douglas converges to q = 1 (got ' + (p[0] / p[1]).toFixed(6) + ')');
})();

/* 7. Contract curve: identical homothetic preferences give the diagonal */
(function () {
  var ec = econ2([T('A', 'cd', { a: [0.4, 0.6] }, 0.5, [2, 0.5]), T('B', 'cd', { a: [0.4, 0.6] }, 0.5, [0.5, 3])]);
  var w = E.omega(ec), cc = E.contractCurve(ec), worst = 0;
  cc.forEach(function (c) { worst = Math.max(worst, Math.abs(c.XA[0] / w[0] - c.XA[1] / w[1])); });
  ok(cc.length > 20 && worst < 1e-6, 'contract curve: identical Cobb–Douglas types give the diagonal (' + cc.length + ' points)');
  // every point is Pareto optimal: MRS_A = MRS_B = q
  var c = cc[Math.floor(cc.length / 2)], XA = c.XA, XB = [w[0] - XA[0], w[1] - XA[1]];
  var mrs = function (x) { return (0.4 / 0.6) * (x[1] / x[0]); };
  ok(near(mrs(XA), mrs(XB), 1e-6) && near(mrs(XA), c.q, 1e-6), 'contract curve: MRS equal across types and to the price');
})();

/* 8. Finite counts always add up to N */
(function () {
  var ec = econ2([T('A', 'cd', { a: [0.5, 0.5] }, 0.37, [1, 1]), T('B', 'cd', { a: [0.5, 0.5] }, 0.63, [1, 1])], 7);
  var c = E.counts(ec);
  ok(c[0] + c[1] === 7, 'counts: 0.37 and 0.63 of 7 agents gives ' + c.join(' + '));
})();

/* 9. Quasilinear demand is continuous at the corner */
(function () {
  var t = T('A', 'ql', { num: 0, k: 2 }, 1, [0.1, 0.1]), p = [1, 1], gap = 0;
  var spent = Math.pow(1, 1 / 3); // interior demand of good 2 at p = (1, 1)
  [0.999, 1.001].forEach(function (f) { gap += E.typeDemand({ family: 'ql', prm: t.prm, e: t.e }, p, 2).pts[0][1]; });
  var below = E.FAMILIES.ql.demand(p, spent * 0.9999, t.prm, 2).pts[0], above = E.FAMILIES.ql.demand(p, spent * 1.0001, t.prm, 2).pts[0];
  ok(Math.abs(below[1] - above[1]) < 1e-3 && below[0] === 0, 'quasilinear: demand continuous across the corner');
})();

/* 10. Three goods: a Cobb–Douglas economy has one stable equilibrium */
function econ3(types) { return { L: 3, N: Infinity, types: types }; }
var CD3 = econ3([T('A', 'cd', { a: [0.5, 0.3, 0.2] }, 1 / 3, [2, 0.5, 0.5]),
                 T('B', 'cd', { a: [0.2, 0.5, 0.3] }, 1 / 3, [0.5, 2, 0.5]),
                 T('C', 'cd', { a: [0.3, 0.2, 0.5] }, 1 / 3, [0.5, 0.5, 2])]);
(function () {
  var r = E.findEquilibria3(CD3), w = E.omega(CD3);
  ok(r.eq.length === 1 && r.eq[0].kind === 'stable', 'three goods, Cobb–Douglas: one stable equilibrium (got ' + r.eq.map(function (e) { return e.kind; }).join(', ') + ')');
  var z = E.excess(CD3, r.eq[0].p);
  ok(Math.hypot(z[0], z[1], z[2]) < 1e-9, 'three goods, Cobb–Douglas: every market clears there');
  // the closed form: p_l ω_l = Σ_t s_t a_tl (p·e_t)
  var p = r.eq[0].p, worst = 0;
  for (var l = 0; l < 3; l++) {
    var rhs = 0;
    CD3.types.forEach(function (t) { rhs += t.share * E.weights(t.prm, 3)[l] * E.dot(p, t.e); });
    worst = Math.max(worst, Math.abs(p[l] * w[l] - rhs));
  }
  ok(worst < 1e-9, 'three goods, Cobb–Douglas: matches p_l ω_l = Σ s_t a_tl p·e_t');
  var s = E.settle3(CD3, [0.9, 0.05, 0.05], r);
  ok(s.eq && Math.hypot(s.p[0] - p[0], s.p[1] - p[1]) < 1e-3, 'three goods, Cobb–Douglas: continuous tâtonnement from a corner arrives');
  var q = [0.9, 0.05, 0.05];
  for (var k = 0; k < 600; k++) q = E.tatonnementStep(CD3, q, 0.3).p;
  ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6, 'three goods, Cobb–Douglas: discrete tâtonnement converges too');
})();

/* 11. Scarf (1960): unique equilibrium at the centre, a centre for the
   continuous dynamics, and the discrete auctioneer spirals out */
var SCARF = econ3([T('A', 'leontief', { a: [0.5, 0.5, 0] }, 1 / 3, [1, 0, 0]),
                   T('B', 'leontief', { a: [0, 0.5, 0.5] }, 1 / 3, [0, 1, 0]),
                   T('C', 'leontief', { a: [0.5, 0, 0.5] }, 1 / 3, [0, 0, 1])]);
(function () {
  var r = E.findEquilibria3(SCARF);
  ok(r.eq.length === 1 && near(r.eq[0].p[0], 1 / 3, 1e-6) && near(r.eq[0].p[1], 1 / 3, 1e-6), 'Scarf: unique equilibrium at (⅓, ⅓, ⅓)');
  ok(r.eq.length === 1 && r.eq[0].kind === 'center', 'Scarf: it is a centre (got ' + (r.eq[0] && r.eq[0].kind) + ')');
  var c = [1 / 3, 1 / 3, 1 / 3], q = [0.36, 0.33, 0.31], d0 = Math.hypot(q[0] - c[0], q[1] - c[1]);
  for (var k = 0; k < 300; k++) q = E.tatonnementStep(SCARF, q, 0.5).p;
  var d1 = Math.hypot(q[0] - c[0], q[1] - c[1]);
  ok(d1 > 1.5 * d0, 'Scarf: discrete tâtonnement spirals outward (' + d0.toFixed(3) + ' → ' + d1.toFixed(3) + ')');
  var path = E.path3(SCARF, [0.36, 0.33, 0.31], 3000, 0.002), back = Infinity;
  for (var i = 200; i < path.length; i++) back = Math.min(back, Math.hypot(path[i][0] - 0.36, path[i][1] - 0.33));
  ok(back < 0.005, 'Scarf: the continuous path comes back around to where it started (closest return ' + back.toFixed(4) + ')');
  ok(E.settle3(SCARF, [0.36, 0.33, 0.31], r).cycling, 'Scarf: settle3 reports cycling rather than arriving');
})();

/* 12. Step-size thresholds, two goods: below 1/|λ| monotone, above 2/|λ| divergent */
(function () {
  var ec = econ2([T('A', 'cd', { a: [0.4, 0.6] }, 0.5, [1.6, 0.4]), T('B', 'cd', { a: [0.6, 0.4] }, 0.5, [0.4, 1.6])]);
  var lam = E.rates2(ec, 1), th = E.stepThresholds({ re: [lam], im: [0] });
  ok(lam < 0 && isFinite(th.overshoot) && near(th.diverge, 2 * th.overshoot, 1e-9), 'thresholds: λ = ' + lam.toFixed(3) + ', overshoot above α = ' + th.overshoot.toFixed(3));
  function run(alpha) {
    var p = [0.55, 0.45], qs = [];
    for (var k = 0; k < 60; k++) { p = E.tatonnementStep(ec, p, alpha).p; qs.push(p[0] / p[1] - 1); }
    return qs;
  }
  var slow = run(0.8 * th.overshoot), fast = run(1.5 * th.overshoot), wild = run(2.3 * th.overshoot);
  ok(slow.every(function (v) { return v > -1e-12; }), 'thresholds: just below the overshoot α, prices approach from one side');
  ok(fast.some(function (v) { return v < 0; }) && Math.abs(fast[59]) < 1e-4, 'thresholds: between the two, prices overshoot but still converge');
  ok(Math.abs(wild[59]) > Math.abs(wild[0]), 'thresholds: past 2/|λ|, they diverge');
})();

/* 13. One market: buyers' demand minus sellers' supply is excess demand; the
   two markets mirror each other (Walras); frozen incomes agree at the anchor;
   MWG's supply bends back; and existence fails at the all-or-nothing tie. */
(function () {
  var fams = [['cd', { a: [0.4, 0.6] }], ['ces', { a: [0.7, 0.3], sigma: 0.4 }], ['leontief', { a: [0.5, 0.5] }],
              ['ql', { num: 0, k: 8 }], ['ql', { num: 1, k: 2 }]];
  var worstZ = 0, worstW = 0, worstPE = 0;
  fams.forEach(function (f) {
    var ec = econ2([T('A', f[0], f[1], 0.4, [1.5, 0.2]), T('B', 'cd', { a: [0.5, 0.5] }, 0.6, [0.3, 2])]);
    for (var k = 0; k < 30; k++) {
      var q = Math.exp(-2.5 + 5 * ((k * 0.6180339887) % 1)), z = E.excess(ec, [q, 1]);
      var m1 = E.marketSides(ec, 0, q), m2 = E.marketSides(ec, 1, 1 / q);
      worstZ = Math.max(worstZ, Math.abs(m1.D - m1.S - z[0]), Math.abs(m2.D - m2.S - z[1]));
      worstW = Math.max(worstW, Math.abs(m2.D - q * m1.S), Math.abs(m2.S - q * m1.D));
      var pe = E.marketSides(ec, 0, q, q);
      worstPE = Math.max(worstPE, Math.abs(pe.D - m1.D), Math.abs(pe.S - m1.S));
    }
  });
  ok(worstZ < 1e-12, 'one market: D − S equals excess demand in both markets (worst ' + worstZ.toExponential(2) + ')');
  ok(worstW < 1e-12, 'one market: good 2’s buyers are good 1’s sellers, D₂ = q·S₁ and S₂ = q·D₁ (worst ' + worstW.toExponential(2) + ')');
  ok(worstPE < 1e-12, 'one market: incomes frozen at the current price give the same point there');

  var S1 = E.marketSides(MWG, 0, 0.28).S, S2 = E.marketSides(MWG, 0, 1).S, S3 = E.marketSides(MWG, 0, 2).S;
  ok(S1 > S2 && S2 > S3, 'one market, MWG: supply bends back, falling from ' + S1.toFixed(3) + ' to ' + S3.toFixed(3) + ' as p₁/p₂ rises from 0.28 to 2');
  var pe1 = E.marketSides(MWG, 0, 1.4, 1).S, pe0 = E.marketSides(MWG, 0, 0.8, 1).S;
  ok(pe1 > S2 && S2 > pe0, 'one market, MWG: holding incomes fixed at p = 1, supply slopes up');
  var HB = econ2([T('A', 'ces', { a: [0.95, 0.05], sigma: 0.2 }, 0.5, [1, 0]), T('B', 'ces', { a: [0.05, 0.95], sigma: 0.2 }, 0.5, [0, 1])]);
  var worstHB = 0;
  [0.2, 0.35, 0.6, 1.5, 3].forEach(function (q) { worstHB = Math.max(worstHB, Math.abs(E.marketSides(HB, 0, q, 1).D - E.marketSides(HB, 0, q).D)); });
  ok(worstHB < 1e-12, 'one market, home bias: buyers own no good 1, so freezing incomes leaves demand unchanged');
  var V = [0.5, 1, 2].map(function (q) { var m = E.marketSides(MWG, 0, q); return Math.abs(m.D - m.S); });
  ok(Math.max.apply(null, V) < 1e-9, 'one market, MWG: demand meets supply at ½, 1 and 2');

  var miss = econ2([T('A', 'cd', { a: [0.5, 0.5] }, 0.5, [1, 1]), T('B', 'max', { a: [0.5, 0.5] }, 0.5, [1, 1])], 2);
  var st = E.marketSet(miss, 0, 1);
  ok(st.discrete && near(st.D[1], 0.5, 1e-9) && near(st.S[1], 0.5, 1e-9) && st.D[0] === 0 && st.S[0] === 0,
     'one market, missing equilibrium: at the tie both sides jump over [0, ½], and only whole agents can split');
})();

out('');
out(passes + ' passed, ' + fails + ' failed');
