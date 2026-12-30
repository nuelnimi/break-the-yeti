#!/usr/bin/env bash
# Every fixture must FAIL to compile, and for the reason we claim.
# A fixture that compiles, or fails for another reason, fails this check.
cd "$(dirname "$0")/compile-fail" || exit 1
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
expect() {
  case $1 in
    receipt_ignored) echo "without the 'drop' ability|still contains a value" ;;
    receipt_dropped) echo "drop" ;;
    receipt_stored)  echo "store" ;;
    receipt_forged)  echo "restricted|can only be|defining module|within the module|within their module" ;;
  esac
}
names=(receipt_ignored receipt_dropped receipt_stored receipt_forged)
for n in "${names[@]}"; do
  ( cd "$n" && sui move build >"$out/$n" 2>&1; echo $? >"$out/$n.code" ) &
done
wait
bad=0
for n in "${names[@]}"; do
  log=$(sed 's/\x1b\[[0-9;]*m//g' "$out/$n")
  err=$(grep -m1 -E '^error\[' <<<"$log")
  if [ "$(cat "$out/$n.code")" != 0 ] && [ -n "$err" ] && grep -qE "$(expect "$n")" <<<"$log"; then
    echo "ok    $n rejected by the compiler: $err"
  else
    echo "FAIL  $n"; echo "$log" | tail -25; bad=1
  fi
  if [ -n "$VERBOSE" ]; then echo "$log" | grep -A14 -E '^error\['; fi
done
exit $bad
