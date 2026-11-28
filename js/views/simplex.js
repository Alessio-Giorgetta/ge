/* The stage with three goods: the price simplex.

   A price vector p = (p1, p2, p3) with p1 + p2 + p3 = 1 is a point in the
   triangle; corner l is where good l carries all the value and the edge
   opposite it is where good l is free. On it:
   - three curves, one per market, where that market clears (z_l = 0). An
     equilibrium is where they meet. Two crossing is enough: by Walras' law,
     p·z = 0, the third clears too. This is the three-good version of the
     wave crossing zero.
   - arrows: the direction continuous tâtonnement pushes prices,
     f = z − p Σz (the field that keeps prices on the simplex)
   - the path continuous tâtonnement would take from the current price
   - the discrete auctioneer's steps, when it has been running
   Press anywhere in the triangle to call a price; let go and the auctioneer
   takes over. */

(function (root) {
'use strict';
var GE = root.GE, U = GE.U, E = GE.econ, store = GE.store;

var host, fig, svg, G = null, drag = false, cache = { v: -1, curves: null, arrows: null };
var EPS = 0.004, NC = 72, NA = 11;

function geometry() {
  var W = U.fitW(fig, 340), m = 40, side = Math.min(W - 2 * m, 560), h = side * Math.sqrt(3) / 2;
  var x0 = (W - side) / 2, yb = 34 + h;
  return { W: W, H: yb + 46, V: [[x0, yb], [x0 + side, yb], [x0 + side / 2, yb - h]], side: side };
}

function toXY(p) {
  var V = G.V;
  return [p[0] * V[0][0] + p[1] * V[1][0] + p[2] * V[2][0], p[0] * V[0][1] + p[1] * V[1][1] + p[2] * V[2][1]];
}

function fromXY(x, y) {
  var V = G.V, a = V[0][0] - V[2][0], b = V[1][0] - V[2][0], c = V[0][1] - V[2][1], d = V[1][1] - V[2][1];
  var det = a * d - b * c, rx = x - V[2][0], ry = y - V[2][1];
  var p1 = (d * rx - b * ry) / det, p2 = (-c * rx + a * ry) / det, p3 = 1 - p1 - p2;
  var p = [p1, p2, p3].map(function (v) { return Math.max(v, 0.003); });
  return E.normalize(p);
}

/* Zero curves by marching triangles on a barycentric lattice, kept a hair
   off the edges, where a free good's demand is infinite. */
function zeroCurves(ec) {
  var n = NC, val = {}, i, j, l;
  var P = function (i, j) { var k = n - i - j; return [EPS + (1 - 3 * EPS) * i / n, EPS + (1 - 3 * EPS) * j / n, EPS + (1 - 3 * EPS) * k / n]; };
  for (i = 0; i <= n; i++) for (j = 0; i + j <= n; j++) {
    var p = P(i, j), z = E.excess(ec, p);
    val[i + ',' + j] = { p: p, z: z };
  }
  var segs = [[], [], []];
  function tri(a, b, c) {
    for (l = 0; l < 3; l++) {
      var pts = [], vs = [a, b, c];
      for (var e = 0; e < 3; e++) {
        var u = vs[e], w = vs[(e + 1) % 3], zu = u.z[l], zw = w.z[l];
        if ((zu > 0) !== (zw > 0)) {
          var t = zu / (zu - zw);
          pts.push([u.p[0] + t * (w.p[0] - u.p[0]), u.p[1] + t * (w.p[1] - u.p[1]), u.p[2] + t * (w.p[2] - u.p[2])]);
        }
      }
      if (pts.length === 2) segs[l].push(pts);
    }
  }
  for (i = 0; i < n; i++) for (j = 0; i + j < n; j++) {
    tri(val[i + ',' + j], val[(i + 1) + ',' + j], val[i + ',' + (j + 1)]);
    if (i + j + 1 < n) tri(val[(i + 1) + ',' + j], val[(i + 1) + ',' + (j + 1)], val[i + ',' + (j + 1)]);
  }
  return segs;
}

function flowArrows(ec) {
  var out = [], n = NA;
  for (var i = 1; i < n; i++) for (var j = 1; i + j < n; j++) {
    var p = [i / n, j / n, (n - i - j) / n], f = E.field3(ec, p);
    out.push({ p: p, f: f, m: Math.hypot(f[0], f[1], f[2]) });
  }
  return out;
}

var DASH = ['', '7 4', '1.5 3.5'];
var MK = function (l) { return '<tspan font-style="italic" font-family="var(--serif)">z</tspan><tspan font-size="13" dy="4">' + (l + 1) + '</tspan><tspan dy="-4"> = 0</tspan>'; };

function staticLayer(S) {
  var ec = S.econ, h = '', V = G.V;
  if (cache.v !== S.version) { cache.v = S.version; cache.curves = zeroCurves(ec); cache.arrows = flowArrows(ec); }

  h += '<defs><clipPath id="sx-clip"><path d="M' + V[0] + 'L' + V[1] + 'L' + V[2] + 'Z"/></clipPath>' +
       '<marker id="sx-arr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1L9,5L0,9z" fill="var(--ink-faint)"/></marker></defs>';
  h += '<path d="M' + V[0] + 'L' + V[1] + 'L' + V[2] + 'Z" fill="var(--bg)" stroke="var(--ink-faint)" stroke-width="1"/>';

  // vertices and the edges where each good is free
  var labels = [['good 1 dear', 'start', -2, 22], ['good 2 dear', 'end', 2, 22], ['good 3 dear', 'middle', 0, -12]];
  labels.forEach(function (lb, l) {
    var v = V[l];
    h += '<text class="svg-txt strong" x="' + (v[0] + lb[2]) + '" y="' + (v[1] + lb[3]) + '" text-anchor="' + lb[1] + '">' +
      '<tspan font-style="italic" font-family="var(--serif)">p</tspan><tspan font-size="13" dy="4">' + (l + 1) + '</tspan><tspan dy="-4"> = 1</tspan></text>';
  });
  h += '<text class="svg-txt" x="' + ((V[0][0] + V[1][0]) / 2) + '" y="' + (V[0][1] + 22) + '" text-anchor="middle">good 3 is free along this edge</text>';

  h += '<g clip-path="url(#sx-clip)">';
  // flow arrows: direction only, length fixed, faint where the push is weak
  var mx = Math.max.apply(null, cache.arrows.map(function (a) { return a.m; }).concat([1e-12]));
  cache.arrows.forEach(function (a) {
    if (a.m < 1e-12) return;
    var P0 = toXY(a.p), q = [a.p[0] + a.f[0] * 1e-3 / a.m, a.p[1] + a.f[1] * 1e-3 / a.m, a.p[2] + a.f[2] * 1e-3 / a.m], P1 = toXY(q);
    var dx = P1[0] - P0[0], dy = P1[1] - P0[1], len = Math.hypot(dx, dy) || 1, L = 13;
    var op = (0.35 + 0.65 * Math.min(1, Math.log1p(a.m / mx * 20) / Math.log(21))).toFixed(2);
    h += '<path d="M' + (P0[0] - dx / len * L / 2).toFixed(1) + ',' + (P0[1] - dy / len * L / 2).toFixed(1) + 'L' + (P0[0] + dx / len * L / 2).toFixed(1) + ',' + (P0[1] + dy / len * L / 2).toFixed(1) +
         '" stroke="var(--ink-faint)" stroke-width="1.25" marker-end="url(#sx-arr)" opacity="' + op + '"/>';
  });
  // where each market clears
  cache.curves.forEach(function (segs, l) {
    var d = '';
    segs.forEach(function (sg) { var a = toXY(sg[0]), b = toXY(sg[1]); d += 'M' + a[0].toFixed(1) + ',' + a[1].toFixed(1) + 'L' + b[0].toFixed(1) + ',' + b[1].toFixed(1); });
    h += '<path d="' + d + '" fill="none" stroke="var(--ink)" stroke-width="' + (l === 0 ? 2 : 1.75) + '"' + (DASH[l] ? ' stroke-dasharray="' + DASH[l] + '"' : '') + ' stroke-linecap="round"/>';
  });
  h += '</g>';

  // label each curve once, near the point of the curve farthest from the centre
  cache.curves.forEach(function (segs, l) {
    if (!segs.length) return;
    var best = null, bd = -1;
    segs.forEach(function (sg) {
      var p = sg[0], d = Math.min(p[0], p[1], p[2]);
      if (d > 0.06 && d < 0.14 && (best === null || Math.abs(d - 0.1) < bd)) { best = p; bd = Math.abs(d - 0.1); }
    });
    if (!best) return;
    var P = toXY(best);
    h += '<text class="svg-txt soft halo" x="' + (P[0] + 6) + '" y="' + (P[1] - 6) + '">' + MK(l) + '</text>';
  });

  // equilibria
  var cur = S.status && S.status.eq;
  S.res.eq.forEach(function (e) {
    var P = toXY(e.p), here = cur && cur.index === e.index;
    if (e.kind === 'stable') h += '<circle cx="' + P[0] + '" cy="' + P[1] + '" r="7" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/>';
    else if (e.kind === 'center') h += '<circle cx="' + P[0] + '" cy="' + P[1] + '" r="7" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/><circle cx="' + P[0] + '" cy="' + P[1] + '" r="2.2" fill="var(--ink)"/>';
    else h += '<circle cx="' + P[0] + '" cy="' + P[1] + '" r="7" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>';
    h += '<text class="svg-txt halo ' + (here ? 'strong' : 'soft') + '" x="' + (P[0] + 11) + '" y="' + (P[1] + 18) + '">E' + (e.index + 1) + ' · ' + kindWord(e.kind) + '</text>';
  });

  h += '<g data-layer="live"></g>';
  h += '<path class="plot-hit" d="M' + V[0] + 'L' + V[1] + 'L' + V[2] + 'Z" fill="transparent" style="cursor:crosshair"/>';
  return h;
}

function kindWord(k) { return { stable: 'stable', source: 'unstable', saddle: 'saddle', center: 'centre' }[k] || k; }

function liveLayer(S) {
  var h = '';
  // the path continuous tâtonnement would take from here
  var path = E.path3(S.econ, S.p, 700, 0.004);
  if (path.length > 2) h += '<path d="' + U.path(path.map(toXY)) + '" fill="none" stroke="var(--ink-soft)" stroke-width="1.25" stroke-dasharray="2 3" clip-path="url(#sx-clip)"/>';
  // the discrete auctioneer's steps
  var tr = S.auction.traj;
  if (tr.length > 1) {
    var pts = tr.map(toXY), n = pts.length, from = Math.max(0, n - 120);
    h += '<path d="' + U.path(pts.slice(from)) + '" fill="none" stroke="var(--accent)" stroke-width="1.25" opacity="0.8"/>';
    for (var j = from; j < n; j += Math.max(1, Math.floor((n - from) / 40))) {
      h += '<circle cx="' + pts[j][0].toFixed(1) + '" cy="' + pts[j][1].toFixed(1) + '" r="2.4" fill="var(--accent)" opacity="' + (0.3 + 0.7 * (j - from) / (n - from)).toFixed(2) + '"/>';
    }
  }
  var P = toXY(S.p);
  h += '<circle cx="' + P[0] + '" cy="' + P[1] + '" r="6" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>';
  var lr = P[0] > G.W / 2, ly = P[1] < 40 ? P[1] + 22 : P[1] - 9;   // keep the label on the side with room
  h += '<text class="svg-txt strong halo num" x="' + (lr ? P[0] - 10 : P[0] + 10) + '" y="' + ly + '"' + (lr ? ' text-anchor="end"' : '') + '>price ' + U.pvec(S.p) + '</text>';
  if (S.hoverP && !drag) {
    var Hp = toXY(S.hoverP);
    h += '<circle cx="' + Hp[0] + '" cy="' + Hp[1] + '" r="4" fill="none" stroke="var(--ink)" stroke-width="1.25"/>';
  }
  return h;
}

function draw(S) {
  G = geometry();
  if (!svg || !fig.contains(svg)) {
    fig.innerHTML = '<svg role="img" aria-label="The price simplex for three goods"></svg>';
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
  var rl = U.el('[data-k="readline"]', host), p = S.hoverP && !drag ? S.hoverP : null;
  if (!p) { rl.innerHTML = '&nbsp;'; return; }
  var z = E.excess(S.econ, p);
  rl.innerHTML = 'At <span class="m">p</span> = <b>' + U.pvec(p) + '</b>, excess demand is (' + z.map(function (v) { return '<b>' + U.num(v, 2) + '</b>'; }).join(', ') + '): ' +
    z.map(function (v, l) { return 'good ' + (l + 1) + (Math.abs(v) < 1e-9 ? ' clears' : v > 0 ? ' would rise' : ' would fall'); }).join(', ') + '.';
}

function wire() {
  var at = function (e) { var pt = U.svgPoint(svg, e); return fromXY(pt.x, pt.y); };
  svg.addEventListener('pointerdown', function (e) {
    if (!(e.target.classList && e.target.classList.contains('plot-hit'))) return;
    drag = true;
    try { svg.setPointerCapture(e.pointerId); } catch (err) {}
    store.setHover(null);
    store.setPrice(at(e));
    e.preventDefault();
  });
  svg.addEventListener('pointermove', U.raf(function (e) {
    if (drag) { store.setPrice(at(e)); return; }
    var inside = e.target.classList && e.target.classList.contains('plot-hit');
    store.setHover(inside ? at(e) : null);
  }));
  var end = function () { if (drag) { drag = false; store.release(); } };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('pointerleave', function () { if (!drag) store.setHover(null); });
}

function applicable(S) { return S.econ && S.econ.L === 3; }

function render(S, what) {
  if (what === 'log' || what === 'auction') return;
  host.hidden = !applicable(S);
  if (host.hidden) return;
  if (what === 'price' || what === 'hover') { drawLive(S); return; }
  draw(S);
}

function legend() {
  var ln = function (dash) { return U.lineSwatch('var(--ink)', dash); };
  return '<div class="legend-row">' +
    '<span>' + ln('') + 'market 1 clears</span><span>' + ln('7 4') + 'market 2 clears</span><span>' + ln('1.5 3.5') + 'market 3 clears</span>' +
    '<span>' + U.swatch('circle', 'var(--ink)') + 'stable</span>' +
    '<span>' + U.swatch('circle', 'var(--ink)', true) + 'unstable or centre</span>' +
    '<span>' + U.lineSwatch('var(--ink-soft)', '2 3') + 'continuous path from here</span>' +
    '<span>' + U.lineSwatch('var(--accent)') + 'price, and the auctioneer’s steps</span>' +
    '</div>';
}

GE.views = GE.views || {};
GE.views.simplex = {
  mount: function (el) {
    host = el;
    host.innerHTML =
      '<h2>The price triangle <span class="formula"><span class="m">p</span><sub>1</sub> + <span class="m">p</span><sub>2</sub> + <span class="m">p</span><sub>3</sub> = 1</span></h2>' +
      '<div class="chart-tools"><span class="hint" style="margin:0">Each curve is where one market clears; equilibria are where they meet. Press anywhere to call a price. The dictator’s holdings sliders are in the type cards.</span></div>' +
      '<figure class="chart" data-fig="tri"></figure>' +
      '<p class="readline" data-k="readline" aria-live="polite">&nbsp;</p>' + legend();
    fig = U.el('[data-fig="tri"]', host);
    store.on(render);
  },
  redraw: function () { svg = null; if (applicable(store.get())) draw(store.get()); }
};
})(window);
