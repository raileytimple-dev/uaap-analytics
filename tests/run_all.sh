#!/usr/bin/env bash
# Runs every verification script and prints one line per check.
# Usage (from the project root): bash tests/run_all.sh
cd "$(dirname "$0")/.." || exit 1
PY=${PYTHON:-python}
pass=0; fail=0
for f in tests/verify_*.cjs tests/verify_*.py; do
  case "$f" in *.cjs) out=$(node "$f" 2>&1) ;; *.py) out=$($PY "$f" 2>&1) ;; esac
  if [ $? -eq 0 ]; then pass=$((pass+1)); echo "PASS $(basename "$f")"
  else fail=$((fail+1)); echo "FAIL $(basename "$f"): $(echo "$out" | grep -m1 -E 'Error|assert' | cut -c1-140)"; fi
done
echo "$pass passed, $fail failed"
[ $fail -eq 0 ]
