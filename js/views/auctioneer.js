/* The auctioneer: discrete tâtonnement, p(t+1) = p(t) + α z(p(t)), as in
   §8.3, step by step.

   With a small α the steps creep toward a stable equilibrium; past 1/|λ| they
   overshoot it (λ the slope of the continuous dynamics there) and past 2/|λ|
   they fly away from it. The panel says where those thresholds are for the
   equilibrium at hand, so the slider has landmarks. With no equilibrium the
   auctioneer bounces forever; in Scarf's economy every α spirals outward. */

(function (root) {
'use strict';
var GE = root.GE, U = GE.U, E = GE.econ, store = GE.store;
var host, fig, recheck = function () {};

function aToSlider(S, a) { return Math.log(a / S.auction.amin) / Math.log(S.auction.amax / S.auction.amin); }
function sliderToA(S, v) { return S.auction.amin * Math.pow(S.auction.amax / S.auction.amin, v); }

function thresholdsText(S) {
  var t = store.thresholds();
  if (!t) {
    return S.res.eq.length ? 'No stable equilibrium to aim at: whatever α you pick, the auctioneer cannot settle.'
                           : 'There is no equilibrium to aim at. Watch what the auctioneer does instead.';
  }
  var name = 'E' + (t.eq.index + 1), th = t.th, a = S.auction.alpha;
  if (th.diverge === 0) return 'Near ' + name + ' every step size spirals outward: it is a centre, and discrete steps always overshoot the circle.';
  var parts = [];
  if (isFinite(th.overshoot) && th.overshoot > 0) parts.push('overshoot above α ≈ ' + U.num(th.overshoot, 2));
  else parts.push('always circle in (the equilibrium is a spiral)');
  parts.push('diverge above α ≈ ' + U.num(th.diverge, 2));
  var now = a > th.diverge ? 'Right now they diverge.' : (isFinite(th.overshoot) && a > th.overshoot) ? 'Right now they overshoot, then settle.' : 'Right now they creep in from one side.';
  return 'Near ' + name + ' the steps ' + parts.join(' and ') + '. ' + now;
}

function statusText(S) {
  var A = S.auction, st = S.status;
  var word = { idle: 'Waiting for a price.', running: 'Running.', paused: 'Paused.', converged: 'Converged.', stalled: 'Gave up.', escaped: 'Ran into the edge.' }[A.status] || '';
  var z = st.z.map(function (v) { return U.num(v, 2); }).join(', ');
  return '<b>Step ' + A.steps + '</b> · ' + word + ' Excess demand <span class="m">z</span> = (' + z + ').';
}

/* Prices over time. Two goods: p₁/p₂ on a log scale, with the equilibria as
   reference lines. Three goods: each price on the simplex, one line style per
   good, labelled at its end. */
var H_DEFAULT = 170, drawn = '';
function chart(S) {
  var W = U.fitW(fig, 300), H = U.elasticH(fig, H_DEFAULT);
  drawn = W + 'x' + H;
  var ml = 50, mr = 34, mt = 12, mb = 30, A = S.auction, tr = A.traj;
  var n = Math.max(20, tr.length - 1), h = '';
  var x = U.scaleLin(0, n, ml, W - mr);
  if (S.econ.L === 2) {
    var qs = tr.map(function (p) { return p[0] / p[1]; }).concat(S.res.eq.map(function (e) { return e.q; }), [S.q]);
    var lo = Math.min.apply(null, qs) / 1.25, hi = Math.max.apply(null, qs) * 1.25;
    var y = U.scaleLog(lo, hi, H - mb, mt);
    [lo * 1.25, Math.sqrt(lo * hi), hi / 1.25].forEach(function (v) {
      h += '<text class="svg-txt num" x="' + (ml - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + U.num(v, 2) + '</text>';
    });
    S.res.eq.forEach(function (e) {
      h += '<path d="M' + ml + ',' + y(e.q) + 'H' + (W - mr) + '" stroke="var(--rule)" stroke-dasharray="4 3"/>';
      h += '<text class="svg-txt" x="' + (W - mr + 4) + '" y="' + (y(e.q) + 4) + '">E' + (e.index + 1) + '</text>';
    });
    if (tr.length) h += '<path d="' + U.path(tr.map(function (p, i) { return [x(i), y(p[0] / p[1])]; })) + '" fill="none" stroke="var(--accent)" stroke-width="2"/>';
    tr.forEach(function (p, i) { if (tr.length < 60) h += '<circle cx="' + x(i) + '" cy="' + y(p[0] / p[1]) + '" r="2.6" fill="var(--accent)"/>'; });
    h += '<text class="svg-txt soft" transform="translate(12,' + ((mt + H - mb) / 2) + ') rotate(-90)" text-anchor="middle">' + U.mathSub('p', '1') + '/' + U.mathSub('p', '2') + '</text>';
  } else {
    var ys = U.scaleLin(0, 1, H - mb, mt), dash = ['', '7 4', '1.5 3.5'];
    [0, 0.5, 1].forEach(function (v) {
      h += '<path d="M' + ml + ',' + ys(v) + 'H' + (W - mr) + '" stroke="var(--rule-soft)"/>';
      h += '<text class="svg-txt num" x="' + (ml - 6) + '" y="' + (ys(v) + 4) + '" text-anchor="end">' + v + '</text>';
    });
    S.res.eq.forEach(function (e) {
      e.p.forEach(function (v) { h += '<path d="M' + ml + ',' + ys(v) + 'H' + (W - mr) + '" stroke="var(--rule)" stroke-dasharray="4 3"/>'; });
    });
    if (tr.length) {
      [0, 1, 2].forEach(function (l) {
        h += '<path d="' + U.path(tr.map(function (p, i) { return [x(i), ys(p[l])]; })) + '" fill="none" stroke="var(--accent)" stroke-width="1.75"' + (dash[l] ? ' stroke-dasharray="' + dash[l] + '"' : '') + '/>';
        var last = tr[tr.length - 1];
        h += '<text class="svg-txt halo" x="' + (x(tr.length - 1) + 5) + '" y="' + (ys(last[l]) + 4) + '">' + U.mathSub('p', String(l + 1)) + '</text>';
      });
    }
  }
  h += '<path d="M' + ml + ',' + (H - mb) + 'H' + (W - mr) + '" stroke="var(--ink-faint)"/>';
  [0, Math.round(n / 2), n].forEach(function (v) {
    h += '<text class="svg-txt num" x="' + x(v) + '" y="' + (H - mb + 17) + '" text-anchor="middle">' + v + '</text>';
  });
  h += '<text class="svg-txt soft" x="' + ((ml + W - mr) / 2) + '" y="' + (H - 2) + '" text-anchor="middle">step</text>';
  if (!tr.length) {
    var cx = (ml + W - mr) / 2, cy = (mt + H - mb) / 2;
    h += W - ml - mr < 370   // narrow: two lines
      ? '<text class="svg-txt" x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle">Call a price (or press Run)<tspan x="' + cx + '" dy="17">to watch the auctioneer work.</tspan></text>'
      : '<text class="svg-txt" x="' + cx + '" y="' + cy + '" text-anchor="middle">Call a price (or press Run) to watch the auctioneer work.</text>';
  }
  fig.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Prices over the auctioneer’s steps">' + h + '</svg>';
  recheck();
}

function render(S, what) {
  if (what === 'hover' || what === 'log') return;
  var A = S.auction;
  var run = U.el('[data-a="run"]', host);
  run.textContent = A.running ? 'Pause' : 'Run';
  run.setAttribute('aria-pressed', String(A.running));
  U.el('[data-o="alpha"]', host).textContent = U.num(A.alpha, 2);
  var sl = U.el('[data-k="alpha"]', host);
  if (document.activeElement !== sl) sl.value = aToSlider(S, A.alpha);
  U.els('[data-mode]', host).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.mode === A.mode)); });
  U.els('[data-speed]', host).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.speed === A.speed)); });
  var two = S.econ.L === 2, callIn = U.el('[data-k="callq-in"]', host);
  U.el('[data-k="callq"]', host).hidden = !two;
  if (two) {
    if (document.activeElement !== callIn) callIn.value = Math.log(E.clamp(S.q, 1 / 16, 16));
    U.el('[data-o="callq"]', host).textContent = U.price(S.q);
  }
  U.el('[data-k="callhint"]', host).innerHTML = two
    ? 'Or press anywhere on the excess-demand chart and drag. When you let go, the auctioneer takes over.'
    : 'Or press anywhere in the price triangle. When you let go, the auctioneer takes over.';
  U.el('[data-k="thresh"]', host).innerHTML = thresholdsText(S);
  U.el('[data-k="status"]', host).innerHTML = statusText(S);
  chart(S);
}

GE.views = GE.views || {};
GE.views.auctioneer = {
  mount: function (el) {
    host = el;
    host.innerHTML =
      '<h2>The auctioneer <span class="formula"><span class="m">p</span>(<span class="m">t</span>+1) = <span class="m">p</span>(<span class="m">t</span>) + <span class="m">α</span> <span class="m">z</span>(<span class="m">p</span>(<span class="m">t</span>))</span></h2>' +
      '<div class="call-row">' +
        '<div class="field slider" data-k="callq"><label class="lab" for="callq">Call a price, <span class="m">p</span><sub>1</sub>/<span class="m">p</span><sub>2</sub></label>' +
          '<output data-o="callq"></output>' +
          '<input id="callq" type="range" min="' + Math.log(1 / 16) + '" max="' + Math.log(16) + '" step="0.001" data-k="callq-in"></div>' +
        '<button type="button" class="button" data-a="shock">Shock the price</button>' +
      '</div>' +
      '<p class="hint" data-k="callhint" style="margin:0 0 0.9rem"></p>' +
      '<div class="auction-controls">' +
        '<button type="button" class="button button--primary" data-a="run">Run</button>' +
        '<button type="button" class="button" data-a="step">Step</button>' +
        '<button type="button" class="button" data-a="reset">Reset</button>' +
        '<span class="group"><span class="lab">Speed</span><span class="seg" role="group" aria-label="Steps per second">' +
          '<button type="button" data-speed="3">Slow</button><button type="button" data-speed="12">Fast</button></span></span>' +
      '</div>' +
      '<div class="field slider alpha-field"><label class="lab" for="alpha">Step size, <span class="m">α</span></label>' +
        '<span class="alpha-out"><button type="button" class="go" data-a="suggest">suggest</button><output data-o="alpha"></output></span>' +
        '<input id="alpha" type="range" min="0" max="1" step="0.001" data-k="alpha"></div>' +
      '<p class="hint" data-k="thresh" style="margin-top:0.2rem"></p>' +
      '<div class="auction-controls" style="margin-top:0.6rem"><span class="lab">When you let go of a price</span><span class="seg" role="group" aria-label="What happens when you release a price">' +
        '<button type="button" data-mode="steps">Auctioneer steps</button><button type="button" data-mode="glide">Glide (continuous time)</button></span></div>' +
      '<figure class="chart" data-fig="ts" style="margin-top:0.7rem"></figure>' +
      '<p class="readline" data-k="status" aria-live="polite"></p>';
    fig = U.el('[data-fig="ts"]', host);
    recheck = U.elastic(fig, H_DEFAULT, function () {
      if (store.get().econ && U.fitW(fig, 300) + 'x' + U.elasticH(fig, H_DEFAULT) !== drawn) chart(store.get());
    });
    var callIn = U.el('[data-k="callq-in"]', host);
    callIn.addEventListener('input', function () { store.setPrice(Math.exp(+callIn.value)); });
    callIn.addEventListener('change', function () { store.release(); });
    U.el('[data-a="shock"]', host).addEventListener('click', function () { store.shock(); });
    U.el('[data-a="run"]', host).addEventListener('click', function () {
      var S = store.get();
      if (!S.auction.running && S.status.atEq && !S.auction.traj.length) {
        store.say('Prices already clear every market, so the auctioneer has nothing to do. Call a price first: the slider, "Shock the price", or press on the chart.');
        return;
      }
      if (S.auction.running) store.auctionPause();
      else { store.say('The auctioneer starts from ' + (S.econ.L === 2 ? 'p₁/p₂ = ' + U.price(S.q) : 'p = ' + U.pvec(S.p)) + ' with α = ' + U.num(S.auction.alpha, 2) + '.'); store.auctionRun(true); }
    });
    U.el('[data-a="step"]', host).addEventListener('click', function () { var S = store.get(); if (S.auction.running) store.auctionPause(); store.auctionStep(false); });
    U.el('[data-a="reset"]', host).addEventListener('click', function () { store.auctionReset(); });
    U.el('[data-a="suggest"]', host).addEventListener('click', function () { store.suggestAlpha(); });
    U.el('[data-k="alpha"]', host).addEventListener('input', function (e) { store.setAlpha(sliderToA(store.get(), +e.target.value)); });
    U.els('[data-mode]', host).forEach(function (b) { b.addEventListener('click', function () { store.setAuction('mode', b.dataset.mode); }); });
    U.els('[data-speed]', host).forEach(function (b) { b.addEventListener('click', function () { store.setAuction('speed', +b.dataset.speed); }); });
    store.on(render);
  },
  redraw: function () { chart(store.get()); }
};
})(window);
