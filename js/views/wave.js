/* The wave: aggregate excess demand for good 1 against the relative price.

   z1(p) is positive at low prices and negative at high ones (§7.1), so it
   must cross zero; the crossings are the equilibria. Where demand is
   set-valued the curve becomes a vertical segment, and where that segment
   has holes (finitely many non-convex agents) it can jump over zero, which
   is how existence fails.

   The vertical scale zooms to fit the equilibria by default, because the
   interesting wiggles can be tiny: in MWG's example z1 never exceeds 0.003
   between its equilibria while running off to +∞ as p → 0. "Whole range"
   shows the global shape on a symmetric-log scale instead (linear near zero,
   so crossings keep their true slope; logarithmic further out). Tick labels
   are in true units either way. The zoom moves in powers of two, so it only
   steps when the curve really changes size.

   The pointer calls a price: press anywhere on the plot and drag. Releasing
   hands the price back to the auctioneer, who follows the arrows. */

(function (root) {
'use strict';
var GE = root.GE, U = GE.U, E = GE.econ, store = GE.store;

var host, fig, svg, G = null, drag = false;
var QLO = 1 / 16, QHI = 16;

/* Vertical scale. 'fit' is linear in [−Z, Z], with Z the smallest power of
   two (times ω1) that holds the curve over the span of the equilibria plus a
   margin. 'full' is asinh(z/ε) normalized so that ±ω1 lands on the edges. */
function fitZ(S) {
  var eq = S.res.eq, w1 = S.omega[0], lo, hi;
  var qs = eq.map(function (e) { return e.q; }).concat(S.res.gaps.map(function (g) { return g.q; }));
  if (!qs.length) qs = [S.q];
  lo = Math.min.apply(null, qs); hi = Math.max.apply(null, qs);
  var pad = qs.length > 1 && hi / lo > 1.05 ? 1.3 : 3;
  lo = Math.max(QLO, lo / pad); hi = Math.min(QHI, hi * pad);
  var m = 0;
  S.res.samples.forEach(function (s) {
    if (s.q < lo || s.q > hi) return;
    m = Math.max(m, Math.abs(s.z));
    if (s.set) s.set.forEach(function (iv) { m = Math.max(m, Math.abs(iv[0]), Math.abs(iv[1])); });
  });
  var r = Math.max(m * 1.25 / w1, Math.pow(2, -14));
  return w1 * Math.pow(2, Math.ceil(Math.log2(r)));
}

var EPS = 1 / 20;
function makeY(S) {
  var w1 = S.omega[0];
  if (S.yScale === 'full') {
    var e = EPS * w1, k = Math.asinh(w1 / e);
    return { t: function (z) { return Math.asinh(z / e) / k; }, ticks: [-w1, -w1 / 10, w1 / 10, w1], zoom: null };
  }
  var Z = fitZ(S);
  return { t: function (z) { return z / Z; }, ticks: [-Z, -Z / 2, Z / 2, Z], zoom: Z };
}

function geometry(S) {
  var W = U.fitW(fig, 340), H = 300, ml = 62, mr = 16, mt = 30, mb = 50;
  var x = U.scaleLog(QLO, QHI, ml, W - mr);
  var y = U.scaleLin(-1.12, 1.12, H - mb, mt);
  var ys = makeY(S);
  return { W: W, H: H, ml: ml, mr: mr, mt: mt, mb: mb, x: x, y: y, ys: ys,
           Y: function (z) { return y(E.clamp(ys.t(z), -1.4, 1.4)); } };
}

function staticLayer(S) {
  var g = G, x = g.x, Y = g.Y, h = '', w1 = S.omega[0];
  var X0 = g.ml, X1 = g.W - g.mr, T = g.mt, B = g.H - g.mb, y0 = Y(0);

  h += '<defs><clipPath id="wv-clip"><rect x="' + X0 + '" y="' + T + '" width="' + (X1 - X0) + '" height="' + (B - T) + '"/></clipPath></defs>';

  // grid and ticks
  for (var k = -4; k <= 4; k++) {
    var q = Math.pow(2, k), xx = x(q);
    h += '<path d="M' + xx + ',' + T + 'V' + B + '" stroke="var(--rule-soft)"/>';
    h += '<text class="svg-txt num" x="' + xx + '" y="' + (B + 17) + '" text-anchor="middle">' + U.fracLabel(q) + '</text>';
  }
  g.ys.ticks.forEach(function (v) {
    var yy = Y(v);
    h += '<path d="M' + X0 + ',' + yy + 'H' + X1 + '" stroke="var(--rule-soft)"/>';
    h += '<text class="svg-txt num" x="' + (X0 - 8) + '" y="' + (yy + 4) + '" text-anchor="end">' + U.num(v, 2) + '</text>';
  });
  h += '<text class="svg-txt num" x="' + (X0 - 8) + '" y="' + (y0 + 4) + '" text-anchor="end">0</text>';
  h += '<text class="svg-txt soft" x="' + ((X0 + X1) / 2) + '" y="' + (g.H - 13) + '" text-anchor="middle">' +
       U.mathSub('p', '1') + '/' + U.mathSub('p', '2') + ', the price of good 1 in units of good 2 (log scale)</text>';
  h += '<text class="svg-txt soft" transform="translate(16,' + ((T + B) / 2) + ') rotate(-90)" text-anchor="middle">' +
       U.mathSub('z', '1') + (S.yScale === 'full' ? ' (symmetric log)' : '') + '</text>';

  // the two half-planes, named once, in the corners
  h += '<text class="svg-txt halo" x="' + (X0 + 6) + '" y="' + (T + 16) + '">excess demand: price rises</text>';
  h += '<text class="svg-txt halo" x="' + (X0 + 6) + '" y="' + (B - 8) + '">excess supply: price falls</text>';

  h += '<path d="M' + X0 + ',' + y0 + 'H' + X1 + '" stroke="var(--ink)" stroke-width="1"/>';

  // the curve, broken at every tie price
  h += '<g clip-path="url(#wv-clip)">';
  var run = [], paths = '', ties = '';
  var flush = function () { if (run.length) paths += '<path d="' + U.path(run) + '" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>'; run = []; };
  S.res.samples.forEach(function (s) {
    if (s.q < QLO * 0.98 || s.q > QHI * 1.02) return;
    if (!s.tie) { run.push([x(s.q), Y(s.z)]); return; }
    flush();
    var xx = x(s.q), sets = s.set, lo = sets[0][0], hi = sets[sets.length - 1][1];
    var discrete = sets.length > 1 || (sets.length === 1 && sets[0][1] - sets[0][0] < 1e-12);
    if (discrete && sets.length > 1) {
      // what a continuum of these agents would fill in
      ties += '<path d="M' + xx + ',' + Y(lo) + 'V' + Y(hi) + '" stroke="var(--ink-faint)" stroke-width="1.25" stroke-dasharray="2 3"/>';
    }
    sets.forEach(function (iv) {
      if (iv[1] - iv[0] > 1e-12) ties += '<path d="M' + xx + ',' + Y(iv[0]) + 'V' + Y(iv[1]) + '" stroke="var(--ink)" stroke-width="2.5"/>';
      else ties += '<circle cx="' + xx + '" cy="' + Y(iv[0]) + '" r="3.5" fill="var(--ink)"/>';
    });
  });
  flush();
  h += paths + ties + '</g>';

  // where existence failed: the curve jumped over zero
  S.res.gaps.forEach(function (gp) {
    if (gp.q < QLO || gp.q > QHI) return;
    var xx = x(gp.q);
    h += '<circle cx="' + xx + '" cy="' + y0 + '" r="8" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="3 2"/>';
    h += '<text class="svg-txt halo" x="' + (xx + 12) + '" y="' + (y0 - 10) + '" style="fill:var(--accent)">no zero here</text>';
  });

  // flow arrows: which way the auctioneer moves the price, between rest points
  var stops = [QLO];
  S.res.eq.forEach(function (e) { if (e.kind === 'segment') stops.push(e.range[0], e.range[1]); else stops.push(e.q); });
  S.res.gaps.forEach(function (gp) { stops.push(gp.q); });
  stops.push(QHI);
  stops = stops.filter(function (q) { return q >= QLO && q <= QHI; }).sort(function (a, b) { return a - b; });
  for (var i = 0; i < stops.length - 1; i++) {
    var a = stops[i], b = stops[i + 1];
    if (x(b) - x(a) < 26) continue;
    var m = Math.sqrt(a * b), z = E.z1(S.econ, m);
    if (Math.abs(z) < 1e-12) continue;
    var xm = x(m), d = z > 0 ? 1 : -1;
    h += '<path d="M' + (xm - 5 * d) + ',' + (y0 - 5) + 'L' + (xm + 4 * d) + ',' + y0 + 'L' + (xm - 5 * d) + ',' + (y0 + 5) + '" fill="none" stroke="var(--ink-soft)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  // equilibria: filled = stable, hollow = unstable
  var cur = S.status && S.status.eq;
  S.res.eq.forEach(function (e) {
    if (e.q < QLO || e.q > QHI) return;
    var xx = x(e.q), here = cur && cur.index === e.index;
    if (e.kind === 'segment') {
      h += '<path d="M' + x(e.range[0]) + ',' + y0 + 'H' + x(e.range[1]) + '" stroke="var(--ink)" stroke-width="6" stroke-linecap="round"/>';
    } else if (e.stable) {
      h += '<circle cx="' + xx + '" cy="' + y0 + '" r="6.5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/>';
    } else {
      h += '<circle cx="' + xx + '" cy="' + y0 + '" r="6" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>';
    }
    h += '<text class="svg-txt halo ' + (here ? 'strong' : 'soft') + '" x="' + xx + '" y="' + (y0 + 23) + '" text-anchor="middle">E' + (e.index + 1) + '</text>';
  });

  h += '<g data-layer="live"></g>';
  h += '<rect class="plot-hit" x="' + X0 + '" y="' + T + '" width="' + (X1 - X0) + '" height="' + (B - T) + '" fill="transparent"/>';
  return h;
}

/* The price the economy is at, and the price under the pointer. */
function liveLayer(S) {
  var g = G, x = g.x, h = '', T = g.mt, B = g.H - g.mb, y0 = g.Y(0);
  var q = S.q, z = E.z1(S.econ, q);
  // live marks stay inside the plot: a value off the chart sits on its edge
  var Y = function (v) { return g.y(E.clamp(g.ys.t(v), -1.12, 1.12)); };
  var off = function (v) { return Math.abs(g.ys.t(v)) > 1.12; };

  // the discrete auctioneer's path: each called price, on the curve, joined
  // by the jump the auctioneer made from it
  var tr = S.auction.traj;
  if (tr.length > 1) {
    var pts = tr.map(function (p) { var qq = E.clamp(p[0] / p[1], QLO, QHI); return [x(qq), Y(E.z1(S.econ, qq))]; });
    var n = pts.length, from = Math.max(0, n - 40);
    for (var i = from + 1; i < n; i++) {
      var op = (0.25 + 0.75 * (i - from) / (n - from)).toFixed(2);
      h += '<path d="M' + pts[i - 1][0] + ',' + pts[i - 1][1] + 'L' + pts[i - 1][0] + ',' + y0 + 'L' + pts[i][0] + ',' + y0 + '" fill="none" stroke="var(--accent)" stroke-width="1" opacity="' + op + '"/>';
    }
    for (var j = from; j < n; j++) {
      h += '<circle cx="' + pts[j][0] + '" cy="' + pts[j][1] + '" r="3" fill="var(--accent)" opacity="' + (0.3 + 0.7 * (j - from) / (n - from)).toFixed(2) + '"/>';
      if (j === 0) {
        var sr = pts[j][0] > (g.ml + g.W - g.mr) / 2, sy = pts[j][1] - T < 16 ? pts[j][1] + 18 : pts[j][1] - 7;
        h += '<text class="svg-txt halo" x="' + (sr ? pts[j][0] - 6 : pts[j][0] + 6) + '" y="' + sy + '"' + (sr ? ' text-anchor="end"' : '') + '>start</text>';
      }
    }
  }

  if (q >= QLO && q <= QHI) {
    var xx = x(q), yz = Y(z);
    h += '<path d="M' + xx + ',' + T + 'V' + B + '" stroke="var(--accent)" stroke-width="1.5"/>';
    if (Math.abs(yz - y0) > 3) h += '<path d="M' + xx + ',' + y0 + 'V' + yz + '" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>';
    if (off(z)) {
      // off the chart: an arrowhead just inside the edge, pointing the way it went
      var d = z > 0 ? -1 : 1;
      h += '<path d="M' + (xx - 6) + ',' + (yz - 10 * d) + 'L' + xx + ',' + (yz - d) + 'L' + (xx + 6) + ',' + (yz - 10 * d) + 'Z" fill="var(--accent)" stroke="var(--bg)" stroke-width="1.5"/>';
    } else {
      h += '<circle cx="' + xx + '" cy="' + yz + '" r="5" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>';
    }
    h += '<path d="M' + (xx - 6) + ',' + (T - 9) + 'H' + (xx + 6) + 'L' + xx + ',' + (T - 1) + 'Z" fill="var(--accent)"/>';
    var anchor = xx > (g.ml + g.W - g.mr) / 2 ? 'end' : 'start', dx = anchor === 'end' ? -8 : 8;
    h += '<text class="svg-txt strong halo num" x="' + (xx + dx) + '" y="' + (T - 12) + '" text-anchor="' + anchor + '">price ' + U.price(q) + '</text>';
  }
  if (S.hoverQ && !drag && S.hoverQ >= QLO && S.hoverQ <= QHI) {
    var hx = x(S.hoverQ), hz = E.z1(S.econ, S.hoverQ);
    h += '<path d="M' + hx + ',' + T + 'V' + B + '" stroke="var(--ink-faint)" stroke-width="1" stroke-dasharray="3 3"/>';
    h += '<circle cx="' + hx + '" cy="' + Y(hz) + '" r="3.5" fill="var(--ink)"/>';
  }
  return h;
}

function draw(S) {
  G = geometry(S);
  if (!svg || !fig.contains(svg)) {
    fig.innerHTML = '<svg role="img" aria-label="Excess demand for good 1 against the relative price"></svg>';
    svg = fig.firstChild;
    wire();
  }
  svg.setAttribute('viewBox', '0 0 ' + G.W + ' ' + G.H);
  svg.innerHTML = staticLayer(S);
  drawLive(S);
}

function drawLive(S) {
  if (!svg) return;
  var l = svg.querySelector('[data-layer="live"]');
  if (l) l.innerHTML = liveLayer(S);
  var rl = U.el('[data-k="readline"]', host), q = S.hoverQ && !drag ? S.hoverQ : null;
  if (!q) { rl.innerHTML = '&nbsp;'; return; }
  var z = E.z1(S.econ, q);
  rl.innerHTML = 'At <span class="m">p</span><sub>1</sub>/<span class="m">p</span><sub>2</sub> = <b>' + U.price(q) + '</b>, ' +
    '<span class="m">z</span><sub>1</sub> = <b>' + U.num(z, 2) + '</b>: ' +
    (Math.abs(z) < 1e-10 ? 'the market clears.' : z > 0 ? 'excess demand, so the price would rise.' : 'excess supply, so the price would fall.');
}

function qAt(e) {
  var p = U.svgPoint(svg, e);
  return E.clamp(G.x.inv(E.clamp(p.x, G.ml, G.W - G.mr)), QLO, QHI);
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
  if (what === 'price' || what === 'hover') { drawLive(S); return; }
  U.els('[data-scale]', host).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.scale === S.yScale)); });
  draw(S);
}

GE.views = GE.views || {};
GE.views.wave = {
  mount: function (el) {
    host = el;
    host.innerHTML =
      '<h2>Excess demand for good 1 <span class="formula"><span class="m">z</span><sub>1</sub>(<span class="m">p</span>) = Σ<sub><span class="m">t</span></sub> <span class="m">s</span><sub><span class="m">t</span></sub> (<span class="m">x</span><sub><span class="m">t</span>1</sub>(<span class="m">p</span>) − <span class="m">e</span><sub><span class="m">t</span>1</sub>)</span></h2>' +
      '<div class="chart-tools"><span class="hint" style="margin:0">Press anywhere on the plot to call a price; let go and the auctioneer takes over.</span>' +
      '<span class="group"><span class="lab">Vertical</span><span class="seg" role="group" aria-label="Vertical scale">' +
      '<button type="button" data-scale="fit">Fit equilibria</button><button type="button" data-scale="full">Whole range</button></span></span></div>' +
      '<figure class="chart" data-fig="wave"></figure>' +
      '<p class="readline" data-k="readline" aria-live="polite">&nbsp;</p>' +
      '<div class="legend-row">' +
      '<span>' + U.swatch('circle', 'var(--ink)') + 'stable equilibrium</span>' +
      '<span>' + U.swatch('circle', 'var(--ink)', true) + 'unstable equilibrium</span>' +
      '<span>' + U.lineSwatch('var(--accent)') + 'current price</span>' +
      '<span><svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true"><path d="M3,1L10,6L3,11" fill="none" stroke="var(--ink-soft)" stroke-width="1.5"/></svg>direction prices move</span>' +
      '</div>';
    fig = U.el('[data-fig="wave"]', host);
    U.els('[data-scale]', host).forEach(function (b) {
      b.addEventListener('click', function () { store.setView('yScale', b.dataset.scale); });
    });
    store.on(render);
  },
  redraw: function () { svg = null; if (store.get().econ.L === 2) draw(store.get()); }
};
})(window);
