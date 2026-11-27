# Fonts for the GE dashboard

These are the site's two faces, re-subset with a wider character set so the dashboard can set math. Everything is under the SIL Open Font License 1.1, and the licences are in this folder. Nothing here is fetched from a CDN, so the page makes no external requests.

| file | family | what it adds to the site's subset |
|---|---|---|
| `serif-roman.woff2` | Source Serif 4, `wght` 400–600, `opsz` 8–60 | Greek, math operators, arrows, super- and subscript digits |
| `serif-italic.woff2` | Source Serif 4 Italic, static 400 at opsz 20 | new: math variables (*p*, *z*, *x*, *σ*) |
| `sans-roman.woff2` | Source Sans 3, `wght` 400–600 | Greek, math operators, arrows, geometric shapes |
| `sans-italic.woff2` | Source Sans 3 Italic, static 400 | Greek |
| `math-symbols.woff2` | STIX Two Math, 34 glyphs | the operators Source does not draw: ∈ ∉ ≫ ≪ ≽ ≼ ≻ ≺ ⊥ ℝ ⊂ ⊆ ∅ ∇ ∝ ⟨ ⟩ ⇔ ↦ … |

The STIX file is declared in `sim.css` as `"GE Math"`, with a `unicode-range`. It sits second in each font stack, so the browser only ever uses it, glyph by glyph, for characters the Source faces lack.

The filenames match the site's own subsets on purpose. The verbatim copy of `style.css` therefore picks these files up unchanged. The site's originals, in `website/site/assets/fonts`, are untouched.

To rebuild, run `sh tools/build_fonts.sh <dir>`. `<dir>` must hold the upstream files:

- adobe-fonts/source-serif 4.005R: `VAR/SourceSerif4Variable-{Roman,Italic}.ttf`
- adobe-fonts/source-sans 3.052R: `VF/SourceSans3VF-{Upright,Italic}.ttf`
- google/fonts: `ofl/stixtwomath/STIXTwoMath-Regular.ttf`
