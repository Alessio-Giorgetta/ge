# General equilibrium, hands on

An exchange economy you can run. The plan and its decisions are in `../PLAN.md`.

The page is plain HTML, CSS and JavaScript, with no build step and no external requests. Its `style.css` is a verbatim copy of the website's; `sim.css` holds everything specific to the dashboard.

```sh
# preview (fonts need http://, not file://)
python3 -m http.server 8000      # then open http://localhost:8000

# tests for the economics (JavaScriptCore ships with macOS; node also works)
sh test/run.sh
```

| file | what it is |
|---|---|
| `js/econ.js` | the economics only, with no DOM: preference families, demand as a set, excess demand as a correspondence, equilibria, tâtonnement, Edgeworth geometry |
| `js/state.js` | the one shared economy, the scenarios and their missions, the discrete auctioneer, and the narration of what changed |
| `js/svg.js` | drawing helpers |
| `js/views/*.js` | one file per panel, each subscribing to the state and redrawing itself: population, edgeworth (box), simplex (triangle), wave, market (one market at a time, two goods), markets (three-good bars), auctioneer, equilibria (with missions and dispatches) |
| `js/app.js` | wiring |
| `test/econ.test.js` | 45 checks: Cobb–Douglas closed form in two and three goods; MWG roots at ½, 1, 2 and the notes' formula; CES multiplicity; Walras' law; existence with substitutes against all-or-nothing; tâtonnement; contract curve; Scarf's centre, closed orbit and outward spiral; step-size thresholds; one market (D − S = z, the two markets mirror each other, frozen incomes, MWG's backward-bending supply) |
