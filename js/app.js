/* app.js: wiring. Mount the views, the scenario picker, the goods switch and
   the theme toggle, then load the first scenario. */

(function (root) {
'use strict';
var GE = root.GE, U = GE.U, store = GE.store, V = GE.views;

V.population.mount(U.el('#pop'));
V.edgeworth.mount(U.el('#stage-box'));
V.simplex.mount(U.el('#stage-tri'));
V.wave.mount(U.el('#wave-curve'));
V.markets.mount(U.el('#market-bars'));
V.market.mount(U.el('#market'));
V.auctioneer.mount(U.el('#auction'));
V.equilibria.mount(U.el('#eqs'));
V.dispatches.mount(U.el('#log'));

/* Scenarios, grouped by the number of goods. */
var pick = U.el('#scenario');
pick.innerHTML = [2, 3].map(function (L) {
  return '<optgroup label="' + (L === 2 ? 'Two goods' : 'Three goods') + '">' +
    store.scenarios.filter(function (s) { return s.L === L; }).map(function (s) {
      return '<option value="' + s.id + '">' + U.esc(s.name) + '</option>';
    }).join('') + '</optgroup>';
}).join('');
pick.addEventListener('change', function () { store.load(pick.value); });

U.els('[data-goods]').forEach(function (b) {
  b.addEventListener('click', function () {
    var L = +b.dataset.goods;
    if (store.get().econ.L === L) return;
    store.load(store.scenarios.filter(function (s) { return s.L === L; })[0].id);
  });
});

store.on(function (S, what) {
  if (what !== 'all' || !S.scenario) return;
  // the wave is a two-good picture; with three goods the bars in the market card take over
  U.el('.card--wave').hidden = S.econ.L !== 2;
  if (pick.value !== S.scenario.id) pick.value = S.scenario.id;
  U.els('[data-goods]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.goods === S.econ.L)); });
});

/* The site's theme toggle, unchanged. */
U.el('.theme-toggle').addEventListener('click', function () {
  var r = document.documentElement, next = r.dataset.theme === 'dark' ? 'light' : 'dark';
  r.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch (e) {}
});
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
  var saved = null;
  try { saved = localStorage.getItem('theme'); } catch (err) {}
  if (!saved) document.documentElement.dataset.theme = e.matches ? 'dark' : 'light';
});

/* Redraw on width changes only (a phone fires resize on every address-bar
   scroll), so the charts stay at one SVG unit per CSS pixel. */
var lastW = window.innerWidth;
window.addEventListener('resize', U.raf(function () {
  if (window.innerWidth === lastW) return;
  lastW = window.innerWidth;
  V.edgeworth.redraw();
  V.simplex.redraw();
  V.wave.redraw();
  V.market.redraw();
  V.auctioneer.redraw();
}));

store.load(pick.value);
})(window);
