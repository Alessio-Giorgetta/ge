/* The stage: the Edgeworth box, for exactly two types and two goods.

   Drawn in aggregate holdings. Type A's origin is bottom-left, type B's is
   top-right, and the box is the aggregate endowment ω. It is always drawn
   square, with each axis in its own good's units, so the picture keeps its
   shape when the shares (and with them ω) change.

   The diamond is the endowment, and it is the dictator's handle: dragging it
   is a lump-sum transfer, with the totals held fixed. Everything else follows
   from it and from the current price:
   - the price line through the endowment, which is both types' budget line
   - each type's demand at that price, and its indifference curve
   - the contract curve (Pareto optima), and the other equilibria
   Off equilibrium the two demands do not meet, and the arrow between them is
   the excess demand vector z. */

(function (root) {
'use strict';
var GE = root.GE, U = GE.U, E = GE.econ, store = GE.store;

var host, svg, fig, ccCache = { key: null, pts: [] }, geom = null, drag = false;
var mapCache = { key: null, G: 0, cells: null, timer: null };
var MAP_G = 30;

/* The multiplicity map: how many equilibria the economy would have at each
   endowment in the box, holding preferences and shares fixed. It does not
   depend on where the endowment is, only on who the people are, so it is
   computed once per preference change, after the controls go quiet. Its
   boundary is the fold: where two equilibria meet and disappear. */
function computeMap(ec) {
  var w = E.omega(ec), G = MAP_G, A = ec.types[0], B = ec.types[1], cells = [];
  var probe = JSON.parse(JSON.stringify(ec, function (k, v) { return v === Infinity ? 1e308 : v; }));
  probe.N = ec.N;
  var pa = probe.types[0], pb = probe.types[1];
  for (var j = 0; j < G; j++) {
    for (var i = 0; i < G; i++) {
      var X1 = w[0] * (i + 0.5) / G, X2 = w[1] * (j + 0.5) / G;
      pa.e = [X1 / A.share, X2 / A.share];
      pb.e = [(w[0] - X1) / B.share, (w[1] - X2) / B.share];
      cells.push(E.countEquilibria2(probe, 200));
    }
  }
  return cells;
}

function scheduleMap(key, ec) {
  if (mapCache.timer) clearTimeout(mapCache.timer);
  mapCache.timer = setTimeout(function () {
    mapCache.timer = null;
    mapCache.cells = computeMap(ec);
    mapCache.key = key;
    draw(store.get());
  }, 160);
}

function prefKey(ec) {
  return JSON.stringify(ec.types.map(function (t) { return [t.family, t.prm, t.share]; })) + E.omega(ec).join(',');
}

function layout(W) {
  var ml = 54, mr = 54, mt = 48, mb = 52;
  var side = Math.min(W - ml - mr, 600);
  var off = Math.max(0, (W - ml - mr - side) / 2);
  return { W: W, H: side + mt + mb, x0: ml + off, y0: mt, side: side };
}

function mk(S) {
  var g = geom, w = S.omega;
  return {
    px: function (X1, X2) { return [g.x0 + (X1 / w[0]) * g.side, g.y0 + (1 - X2 / w[1]) * g.side]; },
    inv: function (x, y) { return [((x - g.x0) / g.side) * w[0], (1 - (y - g.y0) / g.side) * w[1]]; }
  };
}

function aggA(S, x) { var s = S.econ.types[0].share; return [s * x[0], s * x[1]]; }
function aggBinA(S, x) { var s = S.econ.types[1].share; return [S.omega[0] - s * x[0], S.omega[1] - s * x[1]]; }

/* the budget line through the endowment at price q, clipped to the box */
function priceLine(S, q, T) {
  var A = S.econ.types[0], w = S.omega, E1 = A.share * A.e[0], E2 = A.share * A.e[1], M = q * E1 + E2;
  var a = Math.max(0, (M - w[1]) / q), b = Math.min(w[0], M / q);
  if (b < a) return '';
  var p1 = T.px(a, M - q * a), p2 = T.px(b, M - q * b);
  return 'M' + p1[0].toFixed(1) + ',' + p1[1].toFixed(1) + 'L' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
}

function icPath(S, i, x, T) {
  var t = S.econ.types[i], w = S.omega, u = E.utility(t, x, 2);
  if (!isFinite(u)) return '';
  var pts = E.indifference(t, u, w[0] / t.share, w[1] / t.share, 260);
  return U.path(pts.map(function (pt) { var X = i === 0 ? aggA(S, pt) : aggBinA(S, pt); return T.px(X[0], X[1]); }));
}

/* Off equilibrium a demand need not be feasible: a type can want more of a
   good than the whole economy has, and then its demand lies off the box.
   Such a point is pinned to the edge of the box and drawn hollow (with a note
   saying so), never drawn out across the page. */
function inBox(P) {
  var g = geom, e = 0.5;
  return P[0] >= g.x0 - e && P[0] <= g.x0 + g.side + e && P[1] >= g.y0 - e && P[1] <= g.y0 + g.side + e;
}
function pin(P) { var g = geom; return [E.clamp(P[0], g.x0, g.x0 + g.side), E.clamp(P[1], g.y0, g.y0 + g.side)]; }

/* The part of the segment P→Q inside the box (Liang–Barsky), or null. */
function clipSeg(P, Q) {
  var g = geom, dx = Q[0] - P[0], dy = Q[1] - P[1], t0 = 0, t1 = 1;
  var p = [-dx, dx, -dy, dy], q = [P[0] - g.x0, g.x0 + g.side - P[0], P[1] - g.y0, g.y0 + g.side - P[1]];
  for (var k = 0; k < 4; k++) {
    if (p[k] === 0) { if (q[k] < 0) return null; continue; }
    var r = q[k] / p[k];
    if (p[k] < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
    else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [[P[0] + t0 * dx, P[1] + t0 * dy], [P[0] + t1 * dx, P[1] + t1 * dy]];
}

/* opts.at: where to pin the single demand point if it is off the box (the
   point where the excess-demand arrow leaves the box), instead of the nearest
   edge point. */
function demandMarks(S, i, a, T, opts) {
  opts = opts || {};
  var shape = U.SHAPES[i], color = U.TYPE_VARS[i], out = '', hollow = 'fill="var(--bg)" stroke="' + color + '" stroke-width="2"';
  var conv = function (x) { return i === 0 ? aggA(S, x) : aggBinA(S, x); };
  if (a.corners.length > 1) {
    var c0 = T.px.apply(null, conv(a.corners[0])), c1 = T.px.apply(null, conv(a.corners[a.corners.length - 1]));
    if (a.convex) {
      var seg = clipSeg(c0, c1);
      if (seg) out += '<path d="M' + seg[0][0] + ',' + seg[0][1] + 'L' + seg[1][0] + ',' + seg[1][1] + '" stroke="' + color + '" stroke-width="5" stroke-linecap="round" opacity="0.55"/>';
    } else {
      [c0, c1].forEach(function (c) { var q = pin(c); out += U.marker(shape, q[0], q[1], 6, hollow); });
      return out;
    }
  }
  var p = T.px.apply(null, conv(a.x));
  if (!inBox(p)) {
    var at = opts.at || pin(p);
    return out + U.marker(shape, at[0], at[1], opts.ghost ? 5 : 6, opts.ghost ? hollow + ' opacity="0.5"' : hollow);
  }
  var attrs = opts.ghost ? 'fill="' + color + '" opacity="0.4"' : 'fill="' + color + '" stroke="var(--bg)" stroke-width="2"';
  out += U.marker(shape, p[0], p[1], opts.ghost ? 5 : 6.5, attrs);
  return out;
}

/* The words for a demand pinned to the edge: who wants more of what than
   exists. They go in a line under the box rather than in it, where they
   would crowd the endowment and the labels on a narrow screen. */
function offBoxNote(S, i, P) {
  if (inBox(P)) return '';
  var X = mk(S).inv(P[0], P[1]), w = S.omega, t = S.econ.types[i];
  var over1 = i === 0 ? X[0] > w[0] : X[0] < 0, over2 = i === 0 ? X[1] > w[1] : X[1] < 0;
  return '<span class="who">' + U.swatch(U.SHAPES[i], U.TYPE_VARS[i], true) + t.id + '</span> wants ' +
    (over1 && over2 ? 'more of both goods' : 'more good ' + (over1 ? '1' : '2')) + ' than exists';
}

/* "e, endowment" sits below-left of the diamond, or wherever there is room:
   right of it near the left edge, above it near the bottom. */
function endowLabel(EA, x1, y2) {
  var right = EA[0] - x1 < 120, above = y2 - EA[1] < 30;
  return '<text class="svg-txt strong halo" x="' + (right ? EA[0] + 12 : EA[0] - 12) + '" y="' + (above ? EA[1] - 14 : EA[1] + 22) + '"' +
    (right ? '' : ' text-anchor="end"') + '><tspan font-style="italic" font-family="var(--serif)">e</tspan>, endowment</text>';
}

function draw(S) {
  if (!S.econ || S.econ.types.length !== 2 || S.econ.L !== 2) {
    fig.innerHTML = '<p class="hint">The Edgeworth box needs exactly two types and two goods.</p>';
    svg = null;
    return;
  }
  var W = U.fitW(fig, 340);
  geom = layout(W);
  var g = geom, T = mk(S), w = S.omega, ec = S.econ, A = ec.types[0], B = ec.types[1];
  var x1 = g.x0, x2 = g.x0 + g.side, y1 = g.y0, y2 = g.y0 + g.side;
  var h = '';

  h += '<defs><clipPath id="eb-clip"><rect x="' + x1 + '" y="' + y1 + '" width="' + g.side + '" height="' + g.side + '"/></clipPath>' +
       '<marker id="eb-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
       '<path d="M0,0L10,5L0,10z" fill="var(--ink)"/></marker>' +
       '<pattern id="eb-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
       '<rect width="6" height="6" fill="var(--bg-inset)"/><path d="M0,0V6" stroke="var(--rule)" stroke-width="2"/></pattern></defs>';

  // frame and ticks: A along bottom and left, B along top and right
  h += '<rect x="' + x1 + '" y="' + y1 + '" width="' + g.side + '" height="' + g.side + '" fill="none" stroke="var(--ink-faint)" stroke-width="1"/>';
  [0, 0.5, 1].forEach(function (f) {
    var x = x1 + f * g.side, y = y2 - f * g.side;
    h += '<path d="M' + x + ',' + y2 + 'v5M' + x + ',' + y1 + 'v-5M' + x1 + ',' + y + 'h-5M' + x2 + ',' + y + 'h5" stroke="var(--ink-faint)"/>';
    if (f === 0) return;   // the corners are the origins, labelled below
    h += '<text class="svg-txt num" x="' + x + '" y="' + (y2 + 18) + '" text-anchor="middle">' + U.num(f * w[0], 2) + '</text>';
    h += '<text class="svg-txt num" x="' + (x1 - 9) + '" y="' + (y + 4) + '" text-anchor="end">' + U.num(f * w[1], 2) + '</text>';
    var xb = x1 + (1 - f) * g.side, yb = y1 + f * g.side;
    h += '<text class="svg-txt num" x="' + xb + '" y="' + (y1 - 9) + '" text-anchor="middle">' + U.num(f * w[0], 2) + '</text>';
    h += '<text class="svg-txt num" x="' + (x2 + 9) + '" y="' + (yb + 4) + '" text-anchor="start">' + U.num(f * w[1], 2) + '</text>';
  });
  h += '<text class="svg-txt soft" x="' + (x1 + g.side / 2) + '" y="' + (y2 + 40) + '" text-anchor="middle">good 1 held by A →</text>';
  h += '<text class="svg-txt soft" x="' + (x1 + g.side / 2) + '" y="' + (y1 - 30) + '" text-anchor="middle">← good 1 held by B</text>';
  h += '<text class="svg-txt soft" transform="translate(' + (x1 - 40) + ',' + (y1 + g.side / 2) + ') rotate(-90)" text-anchor="middle">good 2 held by A →</text>';
  h += '<text class="svg-txt soft" transform="translate(' + (x2 + 40) + ',' + (y1 + g.side / 2) + ') rotate(90)" text-anchor="middle">good 2 held by B →</text>';
  // the two origins, each with its type's shape
  h += U.marker('circle', x1 - 14, y2 + 14, 5, 'fill="var(--type-a)"') + '<text class="svg-txt strong" x="' + (x1 - 24) + '" y="' + (y2 + 19) + '" text-anchor="end">A</text>';
  h += U.marker('triangle', x2 + 14, y1 - 14, 5, 'fill="var(--type-b)"') + '<text class="svg-txt strong" x="' + (x2 + 24) + '" y="' + (y1 - 9) + '" text-anchor="start">B</text>';

  h += '<g clip-path="url(#eb-clip)">';

  var key = prefKey(ec);
  if (S.showMap) {
    if (mapCache.key !== key) scheduleMap(key, JSON.parse(JSON.stringify(ec, function (k, v) { return v === Infinity ? 'inf' : v; }), function (k, v) { return v === 'inf' ? Infinity : v; }));
    if (mapCache.key === key && mapCache.cells) {
      var cs = g.side / MAP_G, cellsH = '';
      mapCache.cells.forEach(function (n, idx) {
        if (n < 3) return;
        var i = idx % MAP_G, j = Math.floor(idx / MAP_G);
        cellsH += '<rect x="' + (x1 + i * cs).toFixed(1) + '" y="' + (y2 - (j + 1) * cs).toFixed(1) + '" width="' + (cs + 0.6).toFixed(1) + '" height="' + (cs + 0.6).toFixed(1) + '"/>';
      });
      h += '<g fill="url(#eb-hatch)" shape-rendering="crispEdges">' + cellsH + '</g>';
    }
  }

  // contract curve: depends on preferences and shares, not on endowments
  if (ccCache.key !== key) { ccCache.key = key; ccCache.pts = E.contractCurve(ec, 140); }
  if (ccCache.pts.length) {
    h += '<path d="' + U.path([T.px(0, 0)].concat(ccCache.pts.map(function (c) { return T.px(c.XA[0], c.XA[1]); }), [T.px(w[0], w[1])])) +
         '" fill="none" stroke="var(--ink-faint)" stroke-width="1.5" stroke-dasharray="2 4" stroke-linecap="round"/>';
  }

  // offer curves, on request
  if (S.showOffer) {
    [0, 1].forEach(function (i) {
      var t = ec.types[i];
      var pts = E.offerCurve(t, 220).map(function (x) { var X = i === 0 ? aggA(S, x) : aggBinA(S, x); return T.px(X[0], X[1]); });
      h += '<path d="' + U.path(pts) + '" fill="none" stroke="' + U.TYPE_VARS[i] + '" stroke-width="1.25" stroke-dasharray="6 4" opacity="0.8"/>';
    });
  }

  // the other equilibria: their price lines all pass through the endowment
  var cur = S.status && S.status.eq;
  S.res.eq.forEach(function (e) {
    if (cur && e.index === cur.index) return;
    h += '<path d="' + priceLine(S, e.q, T) + '" stroke="var(--rule)" stroke-width="1.25" fill="none"/>';
  });

  // indifference curves through the current demands
  var aA = S.alloc[0], aB = S.alloc[1];
  h += '<path d="' + icPath(S, 0, aA.x, T) + '" fill="none" stroke="var(--type-a)" stroke-width="1.75"/>';
  h += '<path d="' + icPath(S, 1, aB.x, T) + '" fill="none" stroke="var(--type-b)" stroke-width="1.75"/>';

  // the price line
  h += '<path d="' + priceLine(S, S.q, T) + '" stroke="var(--ink)" stroke-width="2" fill="none"/>';
  h += '<g data-layer="ghost"></g>';
  h += '</g>';

  // other equilibrium allocations, labelled
  S.res.eq.forEach(function (e) {
    var al = E.allocation(ec, [e.q, 1])[0], P = T.px.apply(null, aggA(S, al.x));
    var here = cur && e.index === cur.index;
    if (!here) {
      h += '<circle cx="' + P[0] + '" cy="' + P[1] + '" r="4.5" fill="var(--bg)" stroke="var(--ink-faint)" stroke-width="1.5"/>';
      h += '<text class="svg-txt halo" x="' + (P[0] + 8) + '" y="' + (P[1] - 7) + '">E' + (e.index + 1) + '</text>';
    }
  });

  // demands, and the gap between them when the market does not clear. Only
  // the part of the arrow inside the box is drawn; a demand off the box is
  // pinned where the arrow leaves it.
  var PA = T.px.apply(null, aggA(S, aA.x)), PB = T.px.apply(null, aggBinA(S, aB.x));
  var gapLen = Math.hypot(PA[0] - PB[0], PA[1] - PB[1]);
  var seg = gapLen > 4 ? clipSeg(PB, PA) : null;
  var atB = inBox(PB) ? PB : seg ? seg[0] : pin(PB), atA = inBox(PA) ? PA : seg ? seg[1] : pin(PA);
  if (seg && Math.hypot(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]) > 4) {
    h += '<path d="M' + seg[0][0] + ',' + seg[0][1] + 'L' + seg[1][0] + ',' + seg[1][1] + '" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#eb-arrow)" fill="none"/>';
    var mx = (seg[0][0] + seg[1][0]) / 2, my = (seg[0][1] + seg[1][1]) / 2, lright = mx > x2 - 150;
    h += '<text class="svg-txt soft halo" x="' + (lright ? mx - 8 : mx + 8) + '" y="' + (my + 16) + '"' + (lright ? ' text-anchor="end"' : '') +
         '>excess demand <tspan font-style="italic" font-family="var(--serif)">z</tspan></text>';
  }
  h += demandMarks(S, 1, aB, T, { at: atB });
  h += demandMarks(S, 0, aA, T, { at: atA });
  var notes = [offBoxNote(S, 0, PA), offBoxNote(S, 1, PB)].filter(Boolean), nb = U.el('[data-k="offbox"]', host);
  nb.hidden = !notes.length;
  nb.innerHTML = notes.length ? 'Off the box: ' + notes.join('; ') + '. Away from equilibrium, plans need not be feasible, so the hollow marker sits on the edge of the box, where the arrow leaves it.' : '';
  if (cur && gapLen <= 4) {
    h += '<text class="svg-txt strong halo" x="' + (PA[0] + 10) + '" y="' + (PA[1] - 9) + '">E' + (cur.index + 1) + '</text>';
  }

  // the endowment: the dictator's handle
  var EA = T.px(A.share * A.e[0], A.share * A.e[1]);
  h += '<g class="handle" tabindex="0" role="button" aria-label="Endowment. Drag, or use the arrow keys, to redistribute goods between the types." data-handle="endow">' +
       '<circle cx="' + EA[0] + '" cy="' + EA[1] + '" r="18" fill="transparent"/>' +
       U.marker('diamond', EA[0], EA[1], 7, 'class="ring" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.25"') +
       endowLabel(EA, x1, y2) + '</g>';

  if (!svg || !fig.contains(svg)) {
    fig.innerHTML = '<svg role="img" aria-label="Edgeworth box"></svg>';
    svg = fig.firstChild;
    wire();
  }
  svg.setAttribute('viewBox', '0 0 ' + g.W + ' ' + g.H);
  svg.innerHTML = h;
  drawGhost(S);
}

/* A price being previewed on the wave, drawn faintly here: the budget line
   the auctioneer would call, and what each type would demand at it. */
function drawGhost(S) {
  if (!svg) return;
  var layer = svg.querySelector('[data-layer="ghost"]');
  if (!layer) return;
  if (S.hoverQ === null || S.hoverQ === undefined || drag) { layer.innerHTML = ''; return; }
  var T = mk(S), al = E.allocation(S.econ, [S.hoverQ, 1]);
  layer.innerHTML = '<path d="' + priceLine(S, S.hoverQ, T) + '" stroke="var(--ink)" stroke-width="1.25" stroke-dasharray="5 4" opacity="0.55" fill="none"/>' +
    demandMarks(S, 1, al[1], T, { ghost: true }) + demandMarks(S, 0, al[0], T, { ghost: true });
}

function moveEndowment(X1, X2, live) {
  store.edit(function (ec) {
    var A = ec.types[0], B = ec.types[1], w = E.omega(ec);
    var a = [E.clamp(X1, 0, w[0]), E.clamp(X2, 0, w[1])];
    A.e = [a[0] / A.share, a[1] / A.share];
    B.e = [(w[0] - a[0]) / B.share, (w[1] - a[1]) / B.share];
  }, { live: live, kind: 'transfer' });
}

function wire() {
  svg.addEventListener('pointerdown', function (e) {
    var h = e.target.closest && e.target.closest('[data-handle="endow"]');
    if (!h) return;
    drag = true;
    try { svg.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  svg.addEventListener('pointermove', U.raf(function (e) {
    if (!drag) return;
    var S = store.get(), p = U.svgPoint(svg, e), X = mk(S).inv(p.x, p.y);
    moveEndowment(X[0], X[1], true);
  }));
  var end = function () { if (drag) { drag = false; store.commit(); } };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('keydown', function (e) {
    if (!(e.target.closest && e.target.closest('[data-handle="endow"]'))) return;
    var S = store.get(), A = S.econ.types[0], w = S.omega, d = e.shiftKey ? 0.05 : 0.01;
    var X = [A.share * A.e[0], A.share * A.e[1]];
    var k = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
    if (!k) return;
    e.preventDefault();
    moveEndowment(X[0] + k[0] * w[0], X[1] + k[1] * w[1], false);
    var hd = svg.querySelector('[data-handle="endow"]');
    if (hd) hd.focus();
  });
}

function legend() {
  return '<div class="legend-row">' +
    '<span>' + U.swatch('circle', 'var(--type-a)') + 'A’s demand</span>' +
    '<span>' + U.swatch('triangle', 'var(--type-b)') + 'B’s demand</span>' +
    '<span>' + U.swatch('diamond', 'var(--ink)', true) + 'endowment (drag it)</span>' +
    '<span>' + U.lineSwatch('var(--ink)') + 'price line</span>' +
    '<span>' + U.lineSwatch('var(--ink-faint)', '2 4') + 'contract curve</span>' +
    '<span>' + U.lineSwatch('var(--rule)') + 'other equilibria</span>' +
    '<span data-k="maplegend"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect width="14" height="14" fill="url(#lg-hatch)" stroke="var(--rule)"/>' +
    '<defs><pattern id="lg-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="var(--bg-inset)"/><path d="M0,0V5" stroke="var(--rule)" stroke-width="2"/></pattern></defs></svg>' +
    'endowments with 3 or more equilibria</span>' +
    '</div>';
}

function applicable(S) { return S.econ && S.econ.L === 2 && S.econ.types.length === 2; }

function render(S, what) {
  if (what === 'log' || what === 'auction') return;
  host.hidden = !applicable(S);
  if (host.hidden) return;
  if (what === 'hover') { drawGhost(S); return; }
  U.el('[data-tool="offer"]', host).setAttribute('aria-pressed', String(!!S.showOffer));
  U.el('[data-tool="map"]', host).setAttribute('aria-pressed', String(!!S.showMap));
  U.el('[data-k="maplegend"]', host).style.display = S.showMap ? '' : 'none';
  draw(S);
}

GE.views = GE.views || {};
GE.views.edgeworth = {
  mount: function (el) {
    host = el;
    host.innerHTML =
      '<h2>The box <span class="formula">you hold the endowments</span></h2>' +
      '<div class="chart-tools"><span class="hint" style="margin:0">Drag the <b>endowment</b> to transfer goods between A and B. Totals stay fixed.</span>' +
      '<span class="chips"><button type="button" class="chip" data-tool="map" aria-pressed="false">Multiplicity map</button>' +
      '<button type="button" class="chip" data-tool="offer" aria-pressed="false">Offer curves</button></span></div>' +
      '<figure class="chart" data-fig="box"></figure>' +
      '<p class="readline" data-k="offbox" hidden></p>' + legend();
    fig = U.el('[data-fig="box"]', host);
    U.el('[data-tool="offer"]', host).addEventListener('click', function () {
      store.setView('showOffer', !store.get().showOffer);
    });
    U.el('[data-tool="map"]', host).addEventListener('click', function () {
      store.setView('showMap', !store.get().showMap);
    });
    store.on(render);
  },
  redraw: function () { svg = null; if (applicable(store.get())) draw(store.get()); }
};
})(window);
