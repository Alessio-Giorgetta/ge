/* One market at a time: the market for good 1 (or good 2) on its own, drawn
   the way a partial-equilibrium diagram draws it, with the price up the side
   and quantities along the bottom.

   The two curves are net buyers' demand and net sellers' supply
   (econ.marketSides); the gap between them is the excess demand on the wave.
   Supply can bend backward: sellers' income is the value of what they own,
   so it rises with the price, and a seller who likes the good keeps more of
   it. The dashed overlay freezes every income at its value at the current
   price, which is what a partial-equilibrium analysis of this one market
   assumes. At the current price the two versions agree; their slopes differ
   by the endowment income effect.

   With two goods each market's buyers are the other's sellers, so the market
   for good 2 is this one seen from the other side (Walras' law). The switch
   shows it.

   The pointer calls a price, as on the wave: press, drag up or down, let go. */

(function (root) {
'use strict';
var GE = root.GE, U = GE.U, E = GE.econ, store = GE.store;

var host, fig, svg, G = null, C = null, drag = false, recheck = function () {};
var RLO = 1 / 16, RHI = 16, PE_SPAN = 3;

function toR(S, q) { return S.mkGood ? 1 / q : q; }
function goods(S) { return S.mkGood ? ['2', '1'] : ['1', '2']; }
function priceName(S) { var g = goods(S); return '<span class="m">p</span><sub>' + g[0] + '</sub>/<span class="m">p</span><sub>' + g[1] + '</sub>'; }

/* ---- data ---------------------------------------------------------------- */

/* Both sides of the market on the wave's own price grid, once per economy. */
function curves(S) {
  var key = S.version + ':' + S.mkGood;
  if (C && C.key === key) return C;
  var l = S.mkGood, pts = [];
  S.res.samples.forEach(function (s) {
    if (s.q < RLO * 0.98 || s.q > RHI * 1.02) return;
    var r = toR(S, s.q);
    if (s.tie) pts.push({ r: r, tie: true, set: E.marketSet(S.econ, l, r) });
    else { var m = E.marketSides(S.econ, l, r); pts.push({ r: r, D: m.D, S: m.S }); }
  });
  pts.sort(function (a, b) { return a.r - b.r; });
  var eqs = S.res.eq.map(function (e) {
    var r = toR(S, e.q), v;
    if (e.kind === 'tie') {
      var st = E.marketSet(S.econ, l, r);
      v = (Math.max(st.D[0], st.S[0]) + Math.min(st.D[1], st.S[1])) / 2;
    } else {
      var m = E.marketSides(S.econ, l, r);
      v = (m.D + m.S) / 2;
    }
    return { r: r, v: v, e: e };
  });
  var gaps = S.res.gaps.map(function (g) { var r = toR(S, g.q); return { r: r, set: E.marketSet(S.econ, l, r) }; });
  C = { key: key, l: l, pts: pts, eqs: eqs, gaps: gaps };
  C.X = fitX(S, C);
  C.bend = bend(pts);
  return C;
}

/* Quantities run from 0 to X: room for every equilibrium's trade nearly
   twice over and for the whole supply curve (which can never exceed the
   stock of the good). X is a whole number of round ticks (1, 2, 2.5 or 5
   times a power of ten), so the axis only moves when the picture really
   changes. Demand runs off the right edge at low prices, as it does in any
   textbook. */
function fitX(S, C) {
  var w = S.omega[C.l], m = 0;
  C.eqs.forEach(function (q) { m = Math.max(m, 1.8 * q.v); });
  C.gaps.forEach(function (g) { m = Math.max(m, 1.8 * g.set.D[1], 1.8 * g.set.S[1]); });
  C.pts.forEach(function (p) { m = Math.max(m, 1.1 * (p.tie ? p.set.S[1] : p.S)); });
  if (!C.eqs.length && !C.gaps.length) m = Math.max(m, 1.3 * E.marketSides(S.econ, C.l, toR(S, S.q)).D);
  m = Math.max(m, w * 1e-4);
  var raw = m / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = 10 * mag;
  [1, 2, 2.5, 5].some(function (f) { if (f * mag >= raw * (1 - 1e-9)) { step = f * mag; return true; } return false; });
  C.step = step;
  return step * Math.ceil(m / step - 1e-9);
}

/* Where supply turns back: the highest price at which it peaks. Only
   reported when it ends well short of that peak at the top of the range.
   A peak at the bottom edge means it slopes backward everywhere in view. */
function bend(pts) {
  var sm = pts.filter(function (p) { return !p.tie; }), mx = 0, top = null;
  if (sm.length < 2) return null;
  sm.forEach(function (p) { mx = Math.max(mx, p.S); });
  if (mx <= 0) return null;
  sm.forEach(function (p) { if (p.S >= mx * (1 - 1e-3)) top = p; });
  if (sm[sm.length - 1].S > 0.8 * mx) return null;
  return { r: top.r, S: top.S, edge: top.r < RLO * 1.3 };
}

/* ---- drawing ------------------------------------------------------------- */

var H_DEFAULT = 330;
function geometry() {
  var W = U.fitW(fig, 320), H = U.elasticH(fig, H_DEFAULT), ml = 56, mr = 18, mt = 14, mb = 50;
  return { W: W, H: H, ml: ml, mr: mr, mt: mt, mb: mb,
           x: U.scaleLin(0, C.X, ml, W - mr), y: U.scaleLog(RLO, RHI, H - mb, mt) };
}

/* x in pixels, held near the plot so huge demands do not make huge numbers. */
function px(v) { return Math.min(G.x(v), G.W + 200); }

function staticLayer(S) {
  var g = G, y = g.y, h = '', X0 = g.ml, X1 = g.W - g.mr, T = g.mt, B = g.H - g.mb, X = C.X, gd = goods(S);

  h += '<defs><clipPath id="mk-clip"><rect x="' + X0 + '" y="' + T + '" width="' + (X1 - X0) + '" height="' + (B - T) + '"/></clipPath></defs>';

  // grid: prices at powers of two, quantities at quarters of the range
  for (var k = -4; k <= 4; k++) {
    var r = Math.pow(2, k), yy = y(r);
    h += '<path d="M' + X0 + ',' + yy + 'H' + X1 + '" stroke="var(--rule-soft)"/>';
    h += '<text class="svg-txt num" x="' + (X0 - 8) + '" y="' + (yy + 4) + '" text-anchor="end">' + U.fracLabel(r) + '</text>';
  }
  for (var v = C.step; v <= X * (1 + 1e-9); v += C.step) {
    var xx = g.x(v), last = v > X * (1 - 1e-9);
    h += '<path d="M' + xx + ',' + T + 'V' + B + '" stroke="var(--rule-soft)"/>';
    h += '<text class="svg-txt num" x="' + xx + '" y="' + (B + 17) + '" text-anchor="' + (last ? 'end' : 'middle') + '">' + U.num(v, 3) + '</text>';
  }
  h += '<text class="svg-txt num" x="' + X0 + '" y="' + (B + 17) + '" text-anchor="middle">0</text>';
  h += '<path d="M' + X0 + ',' + T + 'V' + B + '" stroke="var(--ink)" stroke-width="1"/>';
  h += '<text class="svg-txt soft" x="' + ((X0 + X1) / 2) + '" y="' + (g.H - 8) + '" text-anchor="middle">units of good ' + gd[0] + ' bought or sold, per head</text>';
  h += '<text class="svg-txt soft" transform="translate(14,' + ((T + B) / 2) + ') rotate(-90)" text-anchor="middle">' +
       U.mathSub('p', gd[0]) + '/' + U.mathSub('p', gd[1]) + ' (log scale)</text>';

  // the two sides, broken at every tie price, where they become horizontal segments
  h += '<g clip-path="url(#mk-clip)">';
  var runD = [], runS = [], paths = '', ties = '';
  var flush = function () {
    [runD, runS].forEach(function (run) {
      if (run.length) paths += '<path d="' + U.path(run) + '" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>';
    });
    runD = []; runS = [];
  };
  C.pts.forEach(function (p) {
    if (!p.tie) { runD.push([px(p.D), y(p.r)]); runS.push([px(p.S), y(p.r)]); return; }
    flush();
    var yy = y(p.r), st = p.set;
    [st.D, st.S].forEach(function (iv) {
      if (iv[1] - iv[0] < 1e-12) { ties += '<circle cx="' + px(iv[0]) + '" cy="' + yy + '" r="3.5" fill="var(--ink)"/>'; return; }
      // finitely many all-or-nothing agents reach only some of this range
      ties += st.discrete
        ? '<path d="M' + px(iv[0]) + ',' + yy + 'H' + px(iv[1]) + '" stroke="var(--ink-faint)" stroke-width="1.5" stroke-dasharray="2 3"/>'
        : '<path d="M' + px(iv[0]) + ',' + yy + 'H' + px(iv[1]) + '" stroke="var(--ink)" stroke-width="2.5"/>';
    });
  });
  flush();
  h += paths + ties + '</g>';

  h += curveLabels();

  // where supply turns back
  var b = C.bend;
  if (b && !b.edge) {
    var bx = px(b.S), by = y(b.r);
    var bl = bx + 140 > X1;   // no room on the right: label to the left of the nose
    h += '<path d="M' + (bl ? bx - 4 : bx + 4) + ',' + by + 'H' + (bl ? bx - 16 : bx + 16) + '" stroke="var(--ink-soft)" stroke-width="1.25"/>';
    h += '<text class="svg-txt halo" x="' + (bl ? bx - 20 : bx + 20) + '" y="' + (by + 4) + '"' + (bl ? ' text-anchor="end"' : '') + '>supply bends back</text>';
  }

  // where existence failed: both sides jump at this price, and the curves only
  // seem to meet. The whole jump is boxed, since that is where the eye goes.
  C.gaps.forEach(function (gp) {
    if (gp.r < RLO || gp.r > RHI) return;
    var lo = Math.min(gp.set.D[0], gp.set.S[0]), hi = Math.max(gp.set.D[1], gp.set.S[1]);
    var x0 = px(lo) - 7, x1 = Math.min(px(hi), X1) + 7, yy = y(gp.r);
    h += '<rect x="' + x0 + '" y="' + (yy - 8) + '" width="' + (x1 - x0) + '" height="16" rx="8" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="3 2"/>';
    h += '<text class="svg-txt halo" x="' + Math.max(x0, X0 + 6) + '" y="' + (yy + 25) + '" style="fill:var(--accent)">no split clears: the sides jump past each other</text>';
  });

  // equilibria: filled = stable, hollow = unstable, as on the wave
  var cur = S.status && S.status.eq;
  C.eqs.forEach(function (q) {
    if (q.r < RLO || q.r > RHI) return;
    var e = q.e, xx = px(Math.min(q.v, X * 1.02)), yy = y(q.r), here = cur && cur.index === e.index;
    h += e.stable ? '<circle cx="' + xx + '" cy="' + yy + '" r="6.5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/>'
                  : '<circle cx="' + xx + '" cy="' + yy + '" r="6" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>';
    h += '<text class="svg-txt halo ' + (here ? 'strong' : 'soft') + '" x="' + (xx + 9) + '" y="' + (yy - 8) + '">E' + (e.index + 1) + '</text>';
  });

  h += '<g data-layer="live"></g>';
  h += '<rect class="plot-hit plot-hit--v" x="' + X0 + '" y="' + T + '" width="' + (X1 - X0) + '" height="' + (B - T) + '" fill="transparent"/>';
  return h;
}

/* "demand" at the demand curve's low-price end: under the point where it
   comes in from the right edge, or beside it where it leaves the bottom.
   "supply" at the top of the supply curve. */
function curveLabels() {
  var g = G, X = C.X, h = '', sm = C.pts.filter(function (p) { return !p.tie; }), X1 = g.W - g.mr, B = g.H - g.mb;
  if (!sm.length) return '';
  var d = null, k = 0;
  for (; k < sm.length; k++) if (sm[k].D <= X * 0.97 && sm[k].D > 0) { d = sm[k]; break; }
  if (d) {
    var dx = g.x(d.D), dy = g.y(d.r);
    if (k > 0) h += '<text class="svg-txt strong halo" x="' + (X1 - 4) + '" y="' + Math.min(dy + 18, B - 5) + '" text-anchor="end">demand</text>';
    else if (dx + 64 < X1) h += '<text class="svg-txt strong halo" x="' + (dx + 8) + '" y="' + (dy - 6) + '">demand</text>';
    else h += '<text class="svg-txt strong halo" x="' + (dx - 8) + '" y="' + (dy - 6) + '" text-anchor="end">demand</text>';
  }
  var s = sm[sm.length - 1];
  if (s && s.S <= X) {
    h += '<text class="svg-txt strong halo" x="' + (g.x(s.S) + 8) + '" y="' + (g.y(s.r) + 14) + '">supply</text>';
  }
  return h;
}

/* The current price, the gap between the sides there (excess demand), the
   fixed-income curves through it, and the price under the pointer. */
function liveLayer(S) {
  var g = G, y = g.y, h = '', X0 = g.ml, X1 = g.W - g.mr, T = g.mt, B = g.H - g.mb;
  var r = toR(S, S.q), m = E.marketSides(S.econ, C.l, r);

  /* Frozen incomes are a local approximation, so the dashed curves are only
     drawn within a factor of PE_SPAN of the current price. */
  if (S.mkPE) {
    var D = [], Sp = [], n = 120, a = Math.max(RLO, r / PE_SPAN), b = Math.min(RHI, r * PE_SPAN);
    for (var i = 0; i <= n; i++) {
      var rr = Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * i / n), pe = E.marketSides(S.econ, C.l, rr, r);
      D.push([px(pe.D), y(rr)]); Sp.push([px(pe.S), y(rr)]);
    }
    h += '<g clip-path="url(#mk-clip)">' +
      '<path d="' + U.path(D) + '" fill="none" stroke="var(--ink-soft)" stroke-width="1.5" stroke-dasharray="5 4"/>' +
      '<path d="' + U.path(Sp) + '" fill="none" stroke="var(--ink-soft)" stroke-width="1.5" stroke-dasharray="5 4"/></g>';
  }

  if (r >= RLO && r <= RHI) {
    // the price line runs from the axis out past the farther side, then the label
    var yy = y(r), xd = px(m.D), xs = px(m.S), end = Math.min(Math.max(xd, xs) + 18, X1);
    h += '<path d="M' + X0 + ',' + yy + 'H' + end + '" stroke="var(--accent)" stroke-width="1.5"/>';
    if (Math.abs(xd - xs) > 3) h += '<path d="M' + Math.min(xd, X1) + ',' + yy + 'H' + Math.min(xs, X1) + '" stroke="var(--accent)" stroke-width="3.5" stroke-linecap="round"/>';
    [xd, xs].forEach(function (xx) {
      if (xx <= X1) h += '<circle cx="' + xx + '" cy="' + yy + '" r="4.5" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>';
    });
    var label = 'price ' + U.price(r), fits = end + 8 + 7.2 * label.length < X1;
    if (C.gaps.some(function (gp) { return Math.abs(y(gp.r) - yy) < 12; })) fits = false;
    h += fits ? '<text class="svg-txt strong halo num" x="' + (end + 5) + '" y="' + (yy + 4) + '">' + label + '</text>'
              : '<text class="svg-txt strong halo num" x="' + (X1 - 4) + '" y="' + (yy - T > 24 ? yy - 8 : yy + 18) + '" text-anchor="end">' + label + '</text>';
  }

  if (S.hoverQ && !drag && toR(S, S.hoverQ) >= RLO && toR(S, S.hoverQ) <= RHI) {
    var hr = toR(S, S.hoverQ), hm = E.marketSides(S.econ, C.l, hr), hy = y(hr);
    h += '<path d="M' + X0 + ',' + hy + 'H' + X1 + '" stroke="var(--ink-faint)" stroke-width="1" stroke-dasharray="3 3"/>';
    [hm.D, hm.S].forEach(function (v) { if (px(v) <= X1) h += '<circle cx="' + px(v) + '" cy="' + hy + '" r="3.5" fill="var(--ink)"/>'; });
  }
  return h;
}

/* ---- words --------------------------------------------------------------- */

function sides(S, net) {
  var buy = [], sell = [];
  net.forEach(function (v, i) {
    var t = S.econ.types[i], tag = '<span class="who">' + U.swatch(U.SHAPES[i], U.TYPE_VARS[i]) + t.id + '</span>';
    if (v > 1e-12) buy.push(tag); else if (v < -1e-12) sell.push(tag);
  });
  return ' Buying: ' + (buy.length ? buy.join(' ') : 'nobody') + '. Selling: ' + (sell.length ? sell.join(' ') : 'nobody') + '.';
}

function readline(S) {
  var hover = S.hoverQ && !drag, q = hover ? S.hoverQ : S.q, r = toR(S, q), gd = goods(S);
  var m = E.marketSides(S.econ, C.l, r), z = m.D - m.S, clears = hover ? Math.abs(z) < 1e-10 : S.status.atEq;
  var lead = (hover ? 'At ' : 'At the current price, ') + priceName(S) + ' = <b>' + U.price(r) + '</b>, ';
  var tie = E.allTies(S.econ).some(function (t) { return Math.abs(q / t - 1) < 1e-9; });
  if (tie) {
    // indifferent agents can be on either side, so each side is a range
    var st = E.marketSet(S.econ, C.l, r), rng = function (iv) { return '<b>' + U.num(iv[0], 3) + '</b> to <b>' + U.num(iv[1], 3) + '</b>'; };
    var ok = hover ? E.contains0(E.z1Set(S.econ, q)) : S.status.atEq;
    return lead + 'some agents are indifferent between buying and selling, so buyers want anywhere from ' + rng(st.D) + ' of good ' + gd[0] +
      ' and sellers offer from ' + rng(st.S) + '. ' + (ok ? 'Some split of the indifferent agents makes the two equal, so the market clears.'
        : st.discrete ? 'Whole agents can only split so many ways, and none of them makes the two equal.' : 'No split makes the two equal.');
  }
  var s = lead + 'buyers want <b>' + U.num(m.D, 3) + '</b> of good ' + gd[0] + ' and sellers offer <b>' + U.num(m.S, 3) + '</b>';
  if (clears) s += ': the market clears, with ' + U.num((m.D + m.S) / 2, 3) + ' per head changing hands.';
  else s += ': excess ' + (z > 0 ? 'demand' : 'supply') + ' of ' + U.num(Math.abs(z), 2) + ', so the price ' + (z > 0 ? 'rises' : 'falls') + '.';
  return s + sides(S, m.net);
}

/* Each market's buyers are the other's sellers: whoever sells good 1 spends
   the proceeds on good 2. In units of the other good, at price r. */
function walras(S) {
  var hover = S.hoverQ && !drag, r = toR(S, hover ? S.hoverQ : S.q), m = E.marketSides(S.econ, C.l, r), gd = goods(S), pn = priceName(S);
  return 'Walras’ law: whoever sells good ' + gd[0] + ' spends the proceeds on good ' + gd[1] + ', so demand for good ' + gd[1] + ' is ' +
    pn + ' × ' + U.num(m.S, 3) + ' = <b>' + U.num(r * m.S, 3) + '</b> and its supply is ' + pn + ' × ' + U.num(m.D, 3) + ' = <b>' + U.num(r * m.D, 3) +
    '</b>. One market clears exactly when the other does.';
}

function story(S) {
  var gd = goods(S), b = C.bend, st = S.status, out = [];
  if (b) {
    out.push((b.edge ? 'Supply slopes backward throughout: ' : 'Supply bends back: ') +
      'sellers’ income is the good ' + gd[0] + ' they own, so a higher price makes them richer and they keep more of it. That is how the curves can cross more than once.');
  }
  if (S.mkPE) {
    if (st.atEq && st.eq.unstable) {
      out.push('At E' + (st.eq.index + 1) + ' the dashed curves cross the usual way, so partial equilibrium would call it stable. With incomes moving, prices run away from it on both sides.');
    } else {
      out.push('Dashed: incomes frozen at today’s prices, as partial equilibrium assumes. The solid curves are never flatter, because owners of good ' + gd[0] + ' get richer as its price rises.');
    }
  }
  return out.join(' ');
}

/* ---- wiring -------------------------------------------------------------- */

function draw(S) {
  curves(S);
  G = geometry();
  if (!svg || !fig.contains(svg)) {
    fig.innerHTML = '<svg role="img"></svg>';
    svg = fig.firstChild;
    wire();
  }
  svg.setAttribute('aria-label', 'Demand and supply in the market for good ' + goods(S)[0] + ', against its price');
  svg.setAttribute('viewBox', '0 0 ' + G.W + ' ' + G.H);
  svg.innerHTML = staticLayer(S);
  drawLive(S);
  recheck();
}

function drawLive(S) {
  if (!svg || !C) return;
  var l = svg.querySelector('[data-layer="live"]');
  if (l) l.innerHTML = liveLayer(S);
  U.el('[data-k="readline"]', host).innerHTML = readline(S);
  U.el('[data-k="walras"]', host).innerHTML = walras(S);
}

function qAt(e) {
  var p = U.svgPoint(svg, e), r = G.y.inv(E.clamp(p.y, G.mt, G.H - G.mb));
  r = E.clamp(r, RLO, RHI);
  return store.get().mkGood ? 1 / r : r;
}

function wire() {
  svg.addEventListener('pointerdown', function (e) {
    if (!(e.target.classList && e.target.classList.contains('plot-hit'))) return;
    drag = true;
    try { svg.setPointerCapture(e.pointerId); } catch (err) {}
    store.setHover(null);
    store.setPrice(qAt(e));
    e.preventDefault();
  });
  svg.addEventListener('pointermove', U.raf(function (e) {
    if (drag) { store.setPrice(qAt(e)); return; }
    var inside = e.target.classList && e.target.classList.contains('plot-hit');
    store.setHover(inside ? qAt(e) : null);
  }));
  var end = function () { if (drag) { drag = false; store.release(); } };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('pointerleave', function () { if (!drag) store.setHover(null); });
}

function render(S, what) {
  if (what === 'log' || what === 'auction') return;
  host.hidden = !(S.econ && S.econ.L === 2);
  if (host.hidden) return;
  if ((what === 'price' || what === 'hover') && C && C.key === S.version + ':' + S.mkGood) {
    drawLive(S);
    if (what === 'price') U.el('[data-k="story"]', host).innerHTML = story(S);
    return;
  }
  var gd = goods(S);
  U.el('[data-k="title"]', host).textContent = 'The market for good ' + gd[0];
  U.el('[data-k="formula"]', host).innerHTML = '<span class="m">z</span><sub>' + gd[0] + '</sub> = <span class="m">D</span><sub>' + gd[0] +
    '</sub> − <span class="m">S</span><sub>' + gd[0] + '</sub>';
  U.els('[data-good]', host).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.good === S.mkGood)); });
  U.el('[data-a="pe"]', host).setAttribute('aria-pressed', String(!!S.mkPE));
  U.el('[data-k="pe-key"]', host).hidden = !S.mkPE;
  draw(S);
  U.el('[data-k="story"]', host).innerHTML = story(S);
}

GE.views = GE.views || {};
GE.views.market = {
  mount: function (el) {
    host = el;
    host.innerHTML =
      '<h2><span data-k="title">The market for good 1</span> <span class="formula" data-k="formula"></span></h2>' +
      '<div class="chart-tools"><span class="hint" style="margin:0">Net buyers against net sellers. Press on the plot to call a price.</span>' +
      '<span class="group"><span class="seg" role="group" aria-label="Which market">' +
      '<button type="button" data-good="0">Good 1</button><button type="button" data-good="1">Good 2</button></span>' +
      '<button type="button" class="chip" data-a="pe" aria-pressed="true">Hold incomes fixed</button></span></div>' +
      '<figure class="chart" data-fig="market"></figure>' +
      '<p class="readline" data-k="readline"></p>' +
      '<div class="legend-row">' +
      '<span>' + U.lineSwatch('var(--ink)') + 'demand and supply, incomes moving with prices</span>' +
      '<span data-k="pe-key">' + U.lineSwatch('var(--ink-soft)', '5 4') + 'incomes held fixed (partial equilibrium)</span>' +
      '<span>' + U.lineSwatch('var(--accent)') + 'current price; the gap is excess demand</span>' +
      '</div>' +
      '<p class="hint" data-k="story"></p>' +
      '<p class="hint" data-k="walras"></p>';
    fig = U.el('[data-fig="market"]', host);
    recheck = U.elastic(fig, H_DEFAULT, function () {
      var S = store.get();
      if (!(S.econ && S.econ.L === 2 && svg && G)) return;
      if (U.fitW(fig, 320) !== G.W || U.elasticH(fig, H_DEFAULT) !== G.H) draw(S);
    });
    U.els('[data-good]', host).forEach(function (b) {
      b.addEventListener('click', function () { store.setView('mkGood', +b.dataset.good); });
    });
    U.el('[data-a="pe"]', host).addEventListener('click', function () { store.setView('mkPE', !store.get().mkPE); });
    store.on(render);
  },
  redraw: function () { svg = null; var S = store.get(); if (S.econ.L === 2) draw(S); }
};
})(window);
