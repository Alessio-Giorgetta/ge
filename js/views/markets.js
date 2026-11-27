/* Three goods: excess demand market by market, at the current price (or the
   price under the pointer). One diverging bar per good, in units of that
   good's total supply, and the check that ties them together, Walras' law:
   p·z = 0 at every price, in or out of equilibrium. */

(function (root) {
'use strict';
var GE = root.GE, U = GE.U, E = GE.econ, store = GE.store;
var host;

function render(S, what) {
  if (what === 'log' || what === 'auction') return;
  host.hidden = !(S.econ && S.econ.L === 3);
  if (host.hidden) return;
  var hover = S.hoverP, p = hover || S.p, z = E.excess(S.econ, p), w = S.omega;
  var rel = z.map(function (v, l) { return v / w[l]; });
  var scale = Math.max(0.1, Math.pow(2, Math.ceil(Math.log2(Math.max.apply(null, rel.map(Math.abs)) * 1.15 || 0.1))));
  var rows = z.map(function (v, l) {
    var r = rel[l], f = E.clamp(r / scale, -1, 1) * 50;
    var bar = Math.abs(f) < 0.3 ? '' : '<span class="mbar-fill" style="left:' + (f < 0 ? 50 + f : 50) + '%;width:' + Math.abs(f) + '%"></span>';
    var word = Math.abs(r) < 1e-7 ? 'clears' : r > 0 ? 'excess demand: price rises' : 'excess supply: price falls';
    return '<div class="mrow"><span class="mlab">Good ' + (l + 1) + '</span>' +
      '<span class="mbar" aria-hidden="true"><span class="mzero"></span>' + bar + '</span>' +
      '<span class="mval">' + U.num(v, 2) + '</span><span class="mword">' + word + '</span></div>';
  }).join('');
  var walras = E.dot(p, z);
  host.querySelector('[data-k="body"]').innerHTML =
    '<p class="hint" style="margin-top:0">' + (hover ? 'At the price under the pointer, ' : 'At the current price, ') +
    '<span class="m">p</span> = ' + U.pvec(p) + '. Bars are in units of each good’s total supply; the scale runs to ±' + Math.round(scale * 100) + '%.</p>' +
    '<div class="mgrid">' + rows + '</div>' +
    '<p class="readline">Walras’ law: <span class="m">p</span> · <span class="m">z</span>(<span class="m">p</span>) = <b>' + U.num(Math.abs(walras) < 1e-12 ? 0 : walras, 2) +
    '</b>, at this price and at every other. The value of what is demanded in excess somewhere is exactly what is supplied in excess elsewhere, so if two markets clear the third must too.</p>';
}

GE.views = GE.views || {};
GE.views.markets = {
  mount: function (el) {
    host = el;
    host.innerHTML = '<h2>Excess demand, market by market <span class="formula"><span class="m">z</span><sub><span class="m">l</span></sub>(<span class="m">p</span>) = Σ<sub><span class="m">t</span></sub> <span class="m">s</span><sub><span class="m">t</span></sub> (<span class="m">x</span><sub><span class="m">tl</span></sub> − <span class="m">e</span><sub><span class="m">tl</span></sub>)</span></h2><div data-k="body"></div>';
    store.on(render);
  }
};
})(window);
