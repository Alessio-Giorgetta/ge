/* The economy: where it is, and every price that clears the markets, with
   what each type gets there. The table is also the charts' data view, so
   nothing on the wave or the triangle is readable only from the picture.

   Also here: the missions and the dispatches, the game's two lists. */

(function (root) {
'use strict';
var GE = root.GE, U = GE.U, E = GE.econ, store = GE.store;
var host;

var KIND = { stable: 'stable', source: 'unstable', saddle: 'saddle', center: 'centre' };
function kindOf(e) {
  if (e.kind === 'segment') return 'continuum';
  if (e.q !== undefined) return e.stable ? 'stable' : e.unstable ? 'unstable' : 'tie';
  return KIND[e.kind] || e.kind;
}
function priceOf(e) {
  if (e.kind === 'segment') return U.price(e.range[0]) + '–' + U.price(e.range[1]);
  return e.q !== undefined ? U.price(e.q) : U.pvec(e.p);
}

function verdict(S) {
  var st = S.status, L2 = S.econ.L === 2, big = L2 ? U.price(S.q) : U.pvec(S.p);
  if (st.atEq) {
    var e = st.eq, k = kindOf(e);
    var word = k === 'stable' ? 'a stable equilibrium' : k === 'continuum' ? 'inside a continuum of equilibria' :
      k === 'centre' ? 'a centre: it clears the markets, but prices that start anywhere else circle it forever' :
      (k === 'unstable' || k === 'saddle') ? 'an <b>unstable</b> equilibrium: any push sends prices away' : 'an equilibrium';
    return '<div class="verdict"><span class="badge clear">' + U.swatch('circle', 'var(--bg)', !e.stable) + 'Markets clear</span>' +
      '<span class="big">' + big + '</span><span class="sub">at E' + (e.index + 1) + ', ' + word + '</span></div>';
  }
  if (st.stuck) {
    return '<div class="verdict"><span class="badge none">No equilibrium</span><span class="big">' + big + '</span>' +
      '<span class="sub">The auctioneer is stuck at the jump: <span class="m">z</span><sub>1</sub> is positive just below this price, negative just above, and never zero.</span></div>';
  }
  if (L2) {
    var z = st.z1;
    return '<div class="verdict"><span class="badge off">Out of equilibrium</span><span class="big">' + big + '</span>' +
      '<span class="sub">excess ' + (z > 0 ? 'demand' : 'supply') + ' for good 1 of ' + U.num(Math.abs(z), 2) + ' per person, so the price ' + (z > 0 ? 'rises' : 'falls') + '</span></div>';
  }
  return '<div class="verdict"><span class="badge off">Out of equilibrium</span><span class="big">' + big + '</span>' +
    '<span class="sub">excess demand (' + st.z.map(function (v) { return U.num(v, 2); }).join(', ') + ')</span></div>';
}

function summary(S) {
  var eq = S.res.eq, n = eq.length;
  if (n === 0) {
    if (S.econ.L === 3) return '<p class="hint" style="margin-top:0">No equilibrium found inside the triangle.</p>';
    return '<p class="hint" style="margin-top:0">No price clears the market. ' + (S.res.gaps.length
      ? 'Excess demand jumps over zero instead of crossing it: the correspondence is not convex-valued, which is exactly the assumption Arrow–Debreu need (§7.5).'
      : 'Between 1/64 and 64, excess demand for good 1 is always ' + (S.res.edge.low > 0 ? 'positive' : 'negative') +
        ', so the price that clears the market (if any) is ' + (S.res.edge.low > 0 ? 'above 64' : 'below 1/64') + ': one good is almost free.') + '</p>';
  }
  var count = function (k) { return eq.filter(function (e) { return kindOf(e) === k; }).length; };
  var s;
  if (n === 1) s = 'One equilibrium' + (kindOf(eq[0]) === 'centre' ? ', and it is a centre: continuous tâtonnement goes round it on a closed loop, and discrete steps spiral away (Scarf, 1960).' : '.');
  else {
    s = n + ' equilibria: ' + count('stable') + ' stable, ' + (count('unstable') + count('saddle')) + ' unstable.';
    if (S.econ.L === 2 && n % 2 === 1 && count('stable') === count('unstable') + 1) s += ' An odd number, alternating stable and unstable, as the index theorem says it must when <span class="m">z</span><sub>1</sub> starts positive and ends negative.';
  }
  return '<p class="hint" style="margin-top:0">' + s + '</p>';
}

function table(S) {
  var ec = S.econ, cur = S.status.eq, head = '<tr><th>Equilibrium</th><th class="num">price</th>';
  ec.types.forEach(function (t, i) { head += '<th class="num">' + U.swatch(U.SHAPES[i], U.TYPE_VARS[i]) + ' ' + t.id + '</th>'; });
  head += '<th></th></tr>';
  var rows = S.res.eq.map(function (e) {
    var al = E.allocation(ec, e.p || [e.q, 1]), here = cur && cur.index === e.index;
    var r = '<tr class="' + (here ? 'here' : '') + '"><td><span class="eq-name">' + U.swatch('circle', 'var(--ink)', !e.stable) + 'E' + (e.index + 1) +
      ' <span style="color:var(--ink-faint)">' + kindOf(e) + '</span>' + (here ? '<span class="here-tag">← here</span>' : '') + '</span></td>';
    r += '<td class="num">' + priceOf(e) + '</td>';
    al.forEach(function (a) { r += '<td class="num">' + U.num(a.u, 3) + '</td>'; });
    r += '<td class="num">' + (here ? '' : '<button type="button" class="go" data-go="' + e.index + '">go</button>') + '</td></tr>';
    return r;
  }).join('');
  var auto = '<tr><td><span class="eq-name" style="color:var(--ink-faint)">No trade</span></td><td class="num" style="color:var(--ink-faint)">–</td>';
  ec.types.forEach(function (t) { auto += '<td class="num" style="color:var(--ink-faint)">' + U.num(E.utility(t, t.e, ec.L), 3) + '</td>'; });
  auto += '<td></td></tr>';
  return '<div class="table-wrap"><table class="readout"><thead>' + head + '</thead><tbody>' + rows + auto + '</tbody></table></div>' +
    '<p class="hint">Each type column is that type’s utility, and is only comparable within the column. At every equilibrium each type is at least as well off as with no trade, and every equilibrium is Pareto optimal (first welfare theorem), but different equilibria can favour different types.</p>';
}

function render(S, what) {
  if (what === 'hover' || what === 'auction') return;
  host.querySelector('[data-k="body"]').innerHTML = verdict(S) + summary(S) + (S.res.eq.length ? table(S) : '');
  U.els('[data-go]', host).forEach(function (b) {
    b.addEventListener('click', function () { store.goToEq(+b.dataset.go); });
  });
}

GE.views = GE.views || {};
GE.views.equilibria = {
  mount: function (el) {
    host = el;
    host.innerHTML = '<h2>The economy <span class="formula"><span class="m">z</span>(<span class="m">p</span>) = 0 ?</span></h2><div data-k="body" aria-live="polite"></div>';
    store.on(render);
  }
};

/* Missions on top, the narrated log below. A completed mission keeps its
   place in the list, fills its tick, and says how many moves it took. */
GE.views.dispatches = {
  mount: function (el) {
    el.innerHTML =
      '<h2>Missions <span class="formula" data-k="score"></span></h2><ol class="missions" data-k="missions"></ol>' +
      '<h2 style="margin-top:1.4rem">Dispatches <span class="formula" data-k="moves"></span></h2><ol class="dispatches" data-k="list"></ol>';
    var seen = {}, seenLoad = -1;
    store.on(function (S, what) {
      if (what === 'hover' || what === 'price') return;
      if (S.loads !== seenLoad) { seen = {}; seenLoad = S.loads; }
      var done = S.missions.filter(function (m) { return m.done; }).length;
      U.el('[data-k="score"]', el).textContent = done + ' of ' + S.missions.length + ' done';
      U.el('[data-k="missions"]', el).innerHTML = S.missions.map(function (m, i) {
        var just = m.done && !seen[i];
        if (m.done) seen[i] = true;
        return '<li class="' + (m.done ? 'done' : '') + (just ? ' just' : '') + '"><span class="tick" aria-hidden="true"></span><span>' + U.esc(m.text) +
          (m.done ? ' <span class="when-done">Done in ' + m.move + (m.move === 1 ? ' move' : ' moves') + '</span>' : '') +
          '<span class="sr-only">' + (m.done ? ' (complete)' : ' (open)') + '</span></span></li>';
      }).join('');
      U.el('[data-k="moves"]', el).textContent = S.moves === 1 ? '1 move' : S.moves + ' moves';
      U.el('[data-k="list"]', el).innerHTML = S.log.map(function (m) {
        var tag = m.kind === 'win' ? 'Mission complete' : m.kind === 'intro' ? 'The idea' : 'Move ' + m.move;
        return '<li class="' + m.kind + '"><span class="when">' + tag + '</span>' + U.esc(m.text.replace(/^Mission complete: /, '')) + '</li>';
      }).join('');
    });
  }
};
})(window);
