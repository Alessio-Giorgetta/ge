/* Population panel: who is in the economy.
   - the share bar: one draggable divider per pair of neighbouring types
   - population size: a continuum, or N agents (only non-convex types notice)
   - one card per type: preference family, its parameters, its endowment
   - with three goods, or with more than two types (when there is no
     Edgeworth box to drag in), each card also carries the dictator's
     holdings sliders: what share of each good this type holds */

(function (root) {
'use strict';
var GE = root.GE, U = GE.U, E = GE.econ, store = GE.store;

var host;
var built = null;   // signature of the built DOM, so dragging does not rebuild it

var FAMILY_ORDER = ['cd', 'ces', 'leontief', 'subs', 'max', 'ql'];

/* What each family is for, in one line: the menu is a teaching device. */
var FAMILY_NOTE = {
  cd: 'Gross substitutes: one equilibrium, always.',
  ces: 'σ < 1 makes the goods complements; low enough, and equilibria multiply.',
  leontief: 'Fixed proportions: kinked indifference curves. Scarf’s example is built from these.',
  subs: 'At the tie price demand is a whole segment, and the segment is filled in.',
  max: 'Same corners as substitutes, but a mix of them is worse than either: the segment has a hole.',
  ql: 'No income effect on the other goods. MWG pair two of these to get three equilibria.'
};

function boxAvailable(ec) { return ec.L === 2 && ec.types.length === 2; }

function xs(l) { return '<span class="m">x</span><sub>' + (l + 1) + '</sub>'; }
function n2(v) { return '<span class="mr">' + U.num(v, 2) + '</span>'; }

function formulaHTML(t, L) {
  var a = E.weights(t.prm, L), s = t.prm.sigma, terms = [], l;
  var live = []; for (l = 0; l < L; l++) if (a[l] > 0.005) live.push(l);
  switch (t.family) {
    case 'cd':
      return '<span class="m">u</span> = ' + live.map(function (l) { return xs(l) + '<sup>' + U.num(a[l], 2) + '</sup>'; }).join(' ');
    case 'ces':
      return '<span class="m">u</span> = (' + live.map(function (l) { return n2(a[l]) + ' ' + xs(l) + '<sup><span class="m">ρ</span></sup>'; }).join(' + ') +
        ')<sup>1/<span class="m">ρ</span></sup>, <span class="m">σ</span> = ' + U.num(s, 2);
    case 'leontief':
      return '<span class="m">u</span> = min(' + live.map(function (l) { return xs(l) + '/' + n2(a[l]); }).join(', ') + ')';
    case 'subs':
      return '<span class="m">u</span> = ' + live.map(function (l) { return n2(a[l]) + ' ' + xs(l); }).join(' + ');
    case 'max':
      return '<span class="m">u</span> = max(' + live.map(function (l) { return n2(a[l]) + ' ' + xs(l); }).join(', ') + ')';
    case 'ql':
      var n = t.prm.num | 0;
      for (l = 0; l < L; l++) if (l !== n) terms.push(xs(l) + '<sup>−' + t.prm.k + '</sup>/' + t.prm.k);
      return '<span class="m">u</span> = ' + xs(n) + ' − ' + terms.join(' − ');
  }
  return '';
}

function slider(id, label, key, min, max, step, value, out) {
  return '<div class="field slider"><label class="lab" for="' + id + '">' + label + '</label>' +
    '<output data-o="' + key + '">' + out + '</output>' +
    '<input id="' + id + '" type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '" data-k="' + key + '"></div>';
}

function buildCard(t, i, ec) {
  var L = ec.L, shape = U.SHAPES[i], color = U.TYPE_VARS[i];
  var opts = FAMILY_ORDER.map(function (f) {
    return '<option value="' + f + '"' + (f === t.family ? ' selected' : '') + '>' + E.FAMILIES[f].label + '</option>';
  }).join('');
  var a = E.weights(t.prm, L), rows = '';
  rows += '<div class="field"><span class="lab">Preferences</span><select class="pick" data-k="family" aria-label="Preferences of ' + t.name + '">' + opts + '</select></div>';
  rows += '<p class="formula-line" data-k="formula">' + formulaHTML(t, L) + '</p>';
  if (t.family !== 'ql') {
    if (L === 2) rows += slider('a-' + i, 'Weight on good 1, <span class="m">a</span>', 'a', 0.02, 0.98, 0.01, a[0], U.num(a[0], 2));
    else for (var l = 0; l < L; l++) rows += slider('a' + l + '-' + i, 'Weight on good ' + (l + 1) + ', <span class="m">a</span><sub>' + (l + 1) + '</sub>', 'a' + l, 0, 1, 0.01, (t.prm.a[l] || 0), U.num(a[l], 2));
  }
  if (t.family === 'ces') {
    rows += slider('s-' + i, 'Elasticity of substitution, <span class="m">σ</span>', 'sigma', Math.log(0.05), Math.log(8), 0.01, Math.log(t.prm.sigma), U.num(t.prm.sigma, 2));
  }
  if (t.family === 'ql') {
    var goods = []; for (var g = 0; g < L; g++) goods.push(g);
    rows += '<div class="field"><span class="lab">Linear in</span><div class="seg" role="group" aria-label="Good the utility is linear in">' +
      goods.map(function (n) { return '<button type="button" data-k="num" data-v="' + n + '" aria-pressed="' + ((t.prm.num | 0) === n) + '">Good ' + (n + 1) + '</button>'; }).join('') +
      '</div></div>';
    rows += slider('k-' + i, 'Curvature, <span class="m">k</span>', 'k', 1, 12, 1, t.prm.k, t.prm.k);
  }
  rows += '<p class="hint" data-k="note">' + FAMILY_NOTE[t.family] + '</p>';
  if (!boxAvailable(ec)) {
    rows += '<div class="holdings"><p class="lab" style="margin:0.8rem 0 0.2rem">Holdings (the dictator’s sliders)</p>';
    for (var h = 0; h < L; h++) rows += slider('h' + h + '-' + i, 'Share of all good ' + (h + 1), 'h' + h, 0, 1, 0.01, 0, '');
    rows += '</div>';
  }
  rows += '<p class="endow-line" data-k="endow"></p>';
  // a <details>, so a long card folds to one line; the family shows in the line when folded
  return '<details class="type-card" data-i="' + i + '" style="--c:' + color + '"' + (isOpen(ec, i) ? ' open' : '') + '>' +
    '<summary><span class="type-head"><span class="mark ' + shape + '" aria-hidden="true"></span><span class="name">' + U.esc(t.name) + '</span>' +
    '<span class="fam">' + E.FAMILIES[t.family].label + '</span><span class="share" data-k="share"></span></span></summary>' + rows + '</details>';
}

/* Which type cards are open. With two types both are, by default; with three
   or more they start folded, or the population card would be three screens
   tall. What the visitor opens or folds is kept until the next scenario. */
var opened = {}, openedLoad = -1;
function isOpen(ec, i) {
  var S = store.get();
  if (S.loads !== openedLoad) { opened = {}; openedLoad = S.loads; }
  return opened[i] !== undefined ? opened[i] : ec.types.length <= 2;
}

function build(S) {
  var ec = S.econ, n = ec.types.length;
  var fills = ec.types.map(function (t, i) { return '<div class="fill" data-i="' + i + '" style="--c:' + U.TYPE_VARS[i] + '"></div>'; }).join('');
  var knobs = '';
  for (var i = 0; i < n - 1; i++) knobs += '<div class="knob" role="slider" tabindex="0" data-i="' + i + '" aria-label="Boundary after ' + U.esc(ec.types[i].name) + '"></div>';
  var finite = isFinite(ec.N);
  host.innerHTML =
    '<h2>Population <span class="formula"><span class="m">s</span><sub><span class="m">t</span></sub> = share of type <span class="m">t</span></span></h2>' +
    '<div class="sharebar-wrap"><div class="sharebar">' + fills + knobs + '</div>' +
    '<div class="share-legend">' + ec.types.map(function (t, i) {
      return '<span class="share-item">' + U.swatch(U.SHAPES[i], U.TYPE_VARS[i]) + U.esc(t.name) + ' <b data-share="' + i + '"></b></span>';
    }).join('') + '</div></div>' +
    '<div class="pop-size"><span class="lab">Agents</span>' +
      '<div class="seg" role="group" aria-label="Population size">' +
        '<button type="button" data-n="inf" aria-pressed="' + !finite + '">Continuum</button>' +
        '<button type="button" data-n="fin" aria-pressed="' + finite + '">Finite</button></div>' +
      (finite ? '<span class="stepper"><button type="button" data-step="-1" aria-label="Fewer agents">−</button><output data-o="N">' + ec.N + '</output><button type="button" data-step="1" aria-label="More agents">+</button></span>' : '') +
    '</div>' +
    '<p class="hint">' + (finite ? 'With finitely many agents a type can only split into whole people. Only the all-or-nothing type notices.' : 'A continuum of agents: every type is a mass of identical people.') + '</p>' +
    ec.types.map(function (t, i) { return buildCard(t, i, ec); }).join('');
  built = signature(S);
  wire(S);
}

function signature(S) {
  var ec = S.econ;
  return ec.L + ':' + ec.types.map(function (t) { return t.family + (t.family === 'ql' ? (t.prm.num | 0) : ''); }).join(',') +
    '|' + (isFinite(ec.N) ? 'fin' : 'inf') + '|' + S.scenario.id + '|' + S.loads;
}

/* Values that change while dragging are written in place, so a slider is
   never rebuilt under the pointer. */
function setIn(card, key, v) {
  var inp = U.el('input[data-k="' + key + '"]', card);
  if (inp && document.activeElement !== inp) inp.value = v;
}

function update(S) {
  var ec = S.econ, w = S.omega, L = ec.L, counts = E.counts(ec);
  var bar = U.el('.sharebar', host), acc = 0;
  ec.types.forEach(function (t, i) {
    var f = U.el('.fill[data-i="' + i + '"]', bar);
    f.style.flex = '0 0 calc(' + (t.share * 100) + '% - 2px)';
    acc += t.share;
    var k = U.el('.knob[data-i="' + i + '"]', bar);
    if (k) { k.style.left = (acc * 100) + '%'; k.setAttribute('aria-valuenow', Math.round(acc * 100)); k.setAttribute('aria-valuetext', Math.round(t.share * 100) + '% ' + t.name); }
    var label = isFinite(ec.N) ? counts[i] + ' of ' + ec.N : Math.round(t.share * 100) + '%';
    U.el('[data-share="' + i + '"]', host).textContent = label;
    var card = U.el('.type-card[data-i="' + i + '"]', host);
    U.el('[data-k="share"]', card).textContent = label;
    U.el('[data-k="formula"]', card).innerHTML = formulaHTML(t, L);
    var a = E.weights(t.prm, L), o;
    if (L === 2) { setIn(card, 'a', a[0]); if ((o = U.el('[data-o="a"]', card))) o.textContent = U.num(a[0], 2); }
    else for (var l = 0; l < L; l++) { setIn(card, 'a' + l, t.prm.a[l] || 0); if ((o = U.el('[data-o="a' + l + '"]', card))) o.textContent = U.num(a[l], 2); }
    setIn(card, 'sigma', Math.log(t.prm.sigma));
    if ((o = U.el('[data-o="sigma"]', card))) o.textContent = U.num(t.prm.sigma, 2);
    if ((o = U.el('[data-o="k"]', card))) o.textContent = t.prm.k;
    var held = [];
    for (var g = 0; g < L; g++) {
      held.push(t.share * t.e[g] / w[g]);
      setIn(card, 'h' + g, held[g]);
      if ((o = U.el('[data-o="h' + g + '"]', card))) o.textContent = Math.round(held[g] * 100) + '%';
    }
    U.el('[data-k="endow"]', card).innerHTML =
      'Each owns <span class="m">e</span> = (' + t.e.map(function (v) { return '<b>' + U.num(v, 3) + '</b>'; }).join(', ') + '); together ' +
      held.map(function (v, g) { return Math.round(v * 100) + '% of good ' + (g + 1); }).join(', ').replace(/, ([^,]*)$/, ' and $1') + '.';
  });
  var nOut = U.el('[data-o="N"]', host);
  if (nOut) nOut.textContent = ec.N;
}

/* Changing shares holds each type's per-capita endowment fixed, so more
   people of a type also means more of what that type owns. (Holding the
   aggregate holdings fixed instead would make the share bar do nothing at all
   for homothetic types: their aggregate demand only depends on aggregate
   wealth. Gorman.) */
function setShareAt(i, frac) {
  store.edit(function (ec) {
    var t = ec.types, before = 0, j;
    for (j = 0; j < i; j++) before += t[j].share;
    var pair = t[i].share + t[i + 1].share, minS = 0.02;
    var sI = E.clamp(frac - before, minS, pair - minS);
    if (isFinite(ec.N)) {
      sI = Math.round(sI * ec.N) / ec.N;
      sI = E.clamp(sI, 1 / ec.N, pair - 1 / ec.N);
    }
    t[i].share = sI;
    t[i + 1].share = pair - sI;
    t[i].target = sI; t[i + 1].target = pair - sI;
  }, { live: true, kind: 'shares' });
}

/* With N agents every share is a whole number of people over N. The counts
   are rounded from each type's target share (what the bar was set to), not
   from the last rounded share, so stepping N up and down never drifts the
   mix: 50/50 gives 1+1, 2+1, 2+2, 3+2, 3+3, ... */
function snapShares(ec) {
  var N = ec.N, target = ec.types.map(function (t) { return t.target !== undefined ? t.target : t.share; });
  var raw = target.map(function (s) { return s * N; }), c = raw.map(Math.floor), left = N - E.sum(c);
  var order = raw.map(function (r, i) { return [r - Math.floor(r), i]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; });
  for (var k = 0; k < left; k++) c[order[k % order.length][1]]++;
  c = c.map(function (v) { return Math.max(v, 1); });
  var tot = E.sum(c);
  ec.types.forEach(function (t, i) { t.target = target[i]; t.share = c[i] / tot; });
  ec.N = tot;
}

/* The dictator's holdings slider: type i ends up with share θ of all of good
   g, and the other types split the rest in the proportions they had (or
   equally, if none of them had any). Totals never change. */
function setHolding(ec, i, g, theta) {
  var w = E.omega(ec), others = 0;
  ec.types.forEach(function (t, j) { if (j !== i) others += t.share * t.e[g]; });
  var rest = (1 - theta) * w[g], n = ec.types.length;
  ec.types.forEach(function (t, j) {
    var X = j === i ? theta * w[g] : (others > 1e-12 ? t.share * t.e[g] / others * rest : rest / (n - 1));
    t.e[g] = X / t.share;
  });
}

function wire(S) {
  var bar = U.el('.sharebar', host);
  U.els('.knob', bar).forEach(function (k) {
    var i = +k.dataset.i, dragging = false;
    k.addEventListener('pointerdown', function (e) { dragging = true; try { k.setPointerCapture(e.pointerId); } catch (err) {} e.preventDefault(); });
    k.addEventListener('pointermove', U.raf(function (e) {
      if (!dragging) return;
      var r = bar.getBoundingClientRect();
      setShareAt(i, (e.clientX - r.left) / r.width);
    }));
    var end = function () { if (dragging) { dragging = false; store.commit(); } };
    k.addEventListener('pointerup', end);
    k.addEventListener('pointercancel', end);
    k.addEventListener('keydown', function (e) {
      var ec = store.get().econ, step = isFinite(ec.N) ? 1 / ec.N : 0.01, acc = 0;
      for (var j = 0; j <= i; j++) acc += ec.types[j].share;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setShareAt(i, acc - step); store.commit(); e.preventDefault(); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setShareAt(i, acc + step); store.commit(); e.preventDefault(); }
    });
  });

  U.els('[data-n]', host).forEach(function (b) {
    b.addEventListener('click', function () {
      var fin = b.dataset.n === 'fin';
      store.edit(function (ec) { ec.N = fin ? 2 : Infinity; if (fin) snapShares(ec); }, { kind: 'pop' });
    });
  });
  U.els('[data-step]', host).forEach(function (b) {
    b.addEventListener('click', function () {
      store.edit(function (ec) { ec.N = E.clamp(ec.N + (+b.dataset.step), 2, 60); snapShares(ec); }, { kind: 'pop' });
    });
  });

  function live(card, key, fn, kind) {
    var inp = U.el('input[data-k="' + key + '"]', card);
    if (!inp) return;
    inp.addEventListener('input', function () { var v = +inp.value; store.edit(function (ec) { fn(ec, v); }, { live: true, kind: kind }); });
    inp.addEventListener('change', function () { store.commit(); });
  }

  U.els('.type-card', host).forEach(function (card) {
    card.addEventListener('toggle', function () { opened[+card.dataset.i] = card.open; });
    var i = +card.dataset.i, L = S.econ.L;
    U.el('[data-k="family"]', card).addEventListener('change', function (e) {
      var f = e.target.value;
      store.edit(function (ec) { ec.types[i].family = f; }, { kind: 'prefs' });
    });
    live(card, 'a', function (ec, v) { ec.types[i].prm.a = [v, 1 - v]; }, 'prefs');
    for (var l = 0; l < L; l++) (function (l) {
      live(card, 'a' + l, function (ec, v) {
        var a = ec.types[i].prm.a.slice(0, L);
        while (a.length < L) a.push(0);
        a[l] = v;
        if (E.sum(a) < 1e-6) a[(l + 1) % L] = 0.01;   // never all zero
        ec.types[i].prm.a = a;
      }, 'prefs');
      live(card, 'h' + l, function (ec, v) { setHolding(ec, i, l, v); }, 'transfer');
    })(l);
    live(card, 'sigma', function (ec, v) { ec.types[i].prm.sigma = Math.exp(v); }, 'prefs');
    live(card, 'k', function (ec, v) { ec.types[i].prm.k = v; }, 'prefs');
    U.els('[data-k="num"]', card).forEach(function (b) {
      b.addEventListener('click', function () { var v = +b.dataset.v; store.edit(function (ec) { ec.types[i].prm.num = v; }, { kind: 'prefs' }); });
    });
  });
}

function render(S, what) {
  if (what === 'hover' || what === 'price' || what === 'log' || what === 'auction') return;
  if (built !== signature(S)) build(S);
  update(S);
}

GE.views = GE.views || {};
GE.views.population = {
  mount: function (el) { host = el; store.on(render); },
  rebuild: function () { built = null; }
};
})(window);
