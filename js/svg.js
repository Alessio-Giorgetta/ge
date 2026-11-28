/* svg.js: small drawing helpers shared by every view. No economics here. */

(function (root) {
'use strict';
var GE = root.GE || (root.GE = {});
var U = {};

U.MINUS = '−';

U.el = function (q, r) { return (r || document).querySelector(q); };
U.els = function (q, r) { return Array.prototype.slice.call((r || document).querySelectorAll(q)); };

U.esc = function (s) {
  return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
};

/* As on the site (fitW in school-bureaucrats.html): a chart's viewBox is as
   many units wide as its box is CSS pixels, so 13px labels render at 13px.
   Below the minimum the drawing scales down rather than getting cramped. */
U.fitW = function (node, min) {
  var w = node ? Math.round(node.getBoundingClientRect().width) : 0;
  return Math.max(min || 320, w);
};

/* Numbers: a real minus sign, and significant figures rather than fixed decimals. */
U.num = function (x, sig) {
  if (x === null || x === undefined || isNaN(x)) return '–';
  if (!isFinite(x)) return x > 0 ? '∞' : U.MINUS + '∞';
  sig = sig || 3;
  var a = Math.abs(x);
  if (a < 1e-12) return '0';
  var d = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
  var s = a.toFixed(Math.min(d, 6));
  if (parseFloat(s) === 0) return '0';
  return (x < 0 ? U.MINUS : '') + s;
};

U.price = function (q) { return U.num(q, 3); };

/* A price vector on the simplex, two decimals each. */
U.pvec = function (p) { return '(' + p.map(function (v) { return v.toFixed(2); }).join(', ') + ')'; };

/* Ticks on a log2 price axis read better as fractions. */
U.fracLabel = function (q) {
  if (q >= 1) return String(Math.round(q));
  return '1/' + Math.round(1 / q);
};

U.scaleLin = function (d0, d1, r0, r1) {
  var f = function (v) { return r0 + (v - d0) / (d1 - d0) * (r1 - r0); };
  f.inv = function (y) { return d0 + (y - r0) / (r1 - r0) * (d1 - d0); };
  return f;
};

U.scaleLog = function (d0, d1, r0, r1) {
  var l0 = Math.log(d0), l1 = Math.log(d1);
  var f = function (v) { return r0 + (Math.log(v) - l0) / (l1 - l0) * (r1 - r0); };
  f.inv = function (x) { return Math.exp(l0 + (x - r0) / (r1 - r0) * (l1 - l0)); };
  return f;
};

/* Path through points already in pixel space; NaNs break the path. */
U.path = function (pts) {
  var d = '', pen = false;
  for (var i = 0; i < pts.length; i++) {
    var p = pts[i];
    if (!p || !isFinite(p[0]) || !isFinite(p[1])) { pen = false; continue; }
    d += (pen ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1);
    pen = true;
  }
  return d;
};

/* Pointer position in the SVG's own user units. */
U.svgPoint = function (svg, evt) {
  var pt = svg.createSVGPoint();
  pt.x = evt.clientX; pt.y = evt.clientY;
  var m = svg.getScreenCTM();
  return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
};

/* Markers. Every type has a shape as well as a colour (the site's rule:
   colour is never the only signal), and the shapes are the same in the
   charts, the legends and the type cards. */
U.SHAPES = ['circle', 'triangle', 'square', 'diamond'];
U.TYPE_VARS = ['var(--type-a)', 'var(--type-b)', 'var(--type-c)', 'var(--type-d)'];

U.marker = function (shape, x, y, r, attrs) {
  attrs = attrs || '';
  switch (shape) {
    case 'triangle':
      var h = r * 1.15;
      return '<path d="M' + x + ',' + (y - h) + 'L' + (x + h) + ',' + (y + h * 0.75) + 'L' + (x - h) + ',' + (y + h * 0.75) + 'Z" ' + attrs + '/>';
    case 'square':
      return '<rect x="' + (x - r * 0.9) + '" y="' + (y - r * 0.9) + '" width="' + (r * 1.8) + '" height="' + (r * 1.8) + '" rx="1" ' + attrs + '/>';
    case 'diamond':
      var k = r * 1.25;
      return '<path d="M' + x + ',' + (y - k) + 'L' + (x + k) + ',' + y + 'L' + x + ',' + (y + k) + 'L' + (x - k) + ',' + y + 'Z" ' + attrs + '/>';
    default:
      return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" ' + attrs + '/>';
  }
};

/* A small inline legend swatch as an SVG string. */
U.swatch = function (shape, color, hollow) {
  var a = hollow ? 'fill="var(--bg)" stroke="' + color + '" stroke-width="2"' : 'fill="' + color + '"';
  return '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">' + U.marker(shape, 7, 7.5, 5, a) + '</svg>';
};

U.lineSwatch = function (color, dash) {
  return '<svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true"><path d="M1,5H21" stroke="' + color +
    '" stroke-width="2" fill="none"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/></svg>';
};

/* Text with a math subscript, for SVG labels: z₁ → <tspan>z</tspan><tspan>1</tspan>.
   The subscript is set at 13px, the site's floor, and lowered by hand. */
U.mathSub = function (v, sub) {
  return '<tspan class="mi-v" font-style="italic" font-family="var(--serif)">' + v + '</tspan>' +
         '<tspan font-size="13" dy="4">' + sub + '</tspan><tspan dy="-4"></tspan>';
};

/* Elastic charts. On the three-column board one chart per column may be
   given more height than it needs, so the columns end level (sim.css,
   .chart--elastic). The figure then has a height of its own, and the chart
   redraws to fill it, still at one SVG unit per CSS pixel. Elsewhere it keeps
   its default height. onResize runs whenever the figure's size changes, and
   on the frame after each draw (the returned recheck), because a view can
   draw mid-update, while a card below it is still empty and its column
   briefly short. onResize compares the size the view last drew at with
   U.elasticH and redraws only if they differ. */
U.elastic = function (fig, def, onResize) {
  fig.classList.add('chart--elastic');
  fig.style.minHeight = def + 'px';
  var run = U.raf(function () { if (fig.getBoundingClientRect().width > 0) onResize(); });
  if (window.ResizeObserver) new ResizeObserver(run).observe(fig);
  return run;
};
U.elasticH = function (fig, def) {
  if (!(window.matchMedia && window.matchMedia('(min-width: 76rem)').matches)) return def;
  return Math.max(def, Math.round(fig.getBoundingClientRect().height));
};

U.raf = function (fn) {
  var pending = false, args;
  return function () {
    args = arguments;
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; fn.apply(null, args); });
  };
};

U.reducedMotion = function () {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

GE.U = U;
})(window);
