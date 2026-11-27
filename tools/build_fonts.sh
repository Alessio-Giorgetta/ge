#!/bin/sh
# Rebuild the page's font subsets from the upstream files.
#
# Usage: sh tools/build_fonts.sh <dir-with-upstream-ttfs>
#
# Upstream, all SIL OFL 1.1:
#   adobe-fonts/source-serif 4.005R  VAR/SourceSerif4Variable-{Roman,Italic}.ttf
#   adobe-fonts/source-sans  3.052R  VF/SourceSans3VF-{Upright,Italic}.ttf
#   google/fonts ofl/stixtwomath     STIXTwoMath-Regular.ttf
#
# These are a superset of the site's subsets (website/site/assets/fonts): the
# same Latin ranges, plus Greek, math operators, super/subscript digits and
# a serif italic for math variables. The site's own files are never touched.
#
# Requires fonttools + brotli (+ zopfli for --with-zopfli).
set -e
SRC="$1"
OUT="$(dirname "$0")/../assets/fonts"
TMP="$(mktemp -d)"

LATIN="U+0020-007E,U+00A0-00FF,U+0100-017F,U+2013-2014,U+2018-201A,U+201C-201E,U+2020-2022,U+2026,U+20AC,U+00B7,U+00A9"
GREEK="U+0391-03A1,U+03A3-03A9,U+03B1-03C9,U+03D1,U+03D5"
# Whatever of this the Source faces actually carry is kept; the rest is
# silently skipped by the subsetter and supplied by the STIX file below.
MATH="U+2009-200A,U+202F,U+2016,U+2032-2033,U+2044,U+2070-209F,U+2113,U+2153-2154,U+2190-21FF,U+2200-22FF,U+25A0-25FF,U+2713,U+2715"
FEAT="kern,liga,clig,calt,tnum,lnum,ccmp,locl,mark,mkmk,sups,subs"

sub() { # in out unicodes
  python3 -m fontTools.subset "$1" --unicodes="$3" --layout-features="$FEAT" \
    --flavor=woff2 --with-zopfli --desubroutinize --no-hinting --output-file="$2"
}

python3 -m fontTools.varLib.instancer "$SRC/SourceSerif4Variable-Roman.ttf" wght=400:600 -q -o "$TMP/serif.ttf"
python3 -m fontTools.varLib.instancer "$SRC/SourceSerif4Variable-Italic.ttf" wght=400 opsz=20 -q -o "$TMP/serif-it.ttf"
python3 -m fontTools.varLib.instancer "$SRC/SourceSans3VF-Upright.ttf" wght=400:600 -q -o "$TMP/sans.ttf"
python3 -m fontTools.varLib.instancer "$SRC/SourceSans3VF-Italic.ttf" wght=400 -q -o "$TMP/sans-it.ttf"

sub "$TMP/serif.ttf"    "$OUT/serif-roman.woff2"  "$LATIN,$GREEK,$MATH"
sub "$TMP/serif-it.ttf" "$OUT/serif-italic.woff2" "U+0020-007E,U+00A0-00FF,$GREEK,U+2032-2033,U+2212"
sub "$TMP/sans.ttf"     "$OUT/sans-roman.woff2"   "$LATIN,$GREEK,$MATH"
sub "$TMP/sans-it.ttf"  "$OUT/sans-italic.woff2"  "$LATIN,$GREEK"

# Only the operators the Source superfamily lacks. Keep this list in sync with
# the unicode-range on the "GE Math" @font-face in sim.css.
STIX="U+2016,U+2200,U+2203,U+2205,U+2207-2209,U+2217-2218,U+221D,U+2227-222A,U+2261,U+226A-226B,U+227A-227D,U+2282-2283,U+2286-2287,U+22A5,U+22C5,U+22EF,U+211D,U+21A6,U+21C4,U+21D4,U+27E8-27E9"
python3 -m fontTools.subset "$SRC/STIXTwoMath-Regular.ttf" --unicodes="$STIX" \
  --layout-features="" --no-layout-closure --flavor=woff2 --with-zopfli --no-hinting \
  --output-file="$OUT/math-symbols.woff2"

rm -rf "$TMP"
ls -la "$OUT"
