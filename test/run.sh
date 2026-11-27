#!/bin/sh
# Run the econ tests with the JavaScriptCore shell that ships with macOS
# (or with node, if it is installed).
cd "$(dirname "$0")/.."
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
if [ -x "$JSC" ]; then
  "$JSC" js/econ.js test/econ.test.js
else
  node -e "global.window = global; require('./js/econ.js'); global.GE = window.GE; require('./test/econ.test.js');"
fi
