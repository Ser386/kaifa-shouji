#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

log=/tmp/kaifa-author.log
ready() {
  curl --noproxy '*' -fsS --max-time 1 http://127.0.0.1:4173/ >/dev/null 2>&1
}

# The start and attach hooks may overlap. Reuse an already-running service.
exec 9>/tmp/kaifa-author-start.lock
flock -w 20 9
if ready; then
  exit 0
fi

# Detach from the transient hook session; keep the workspace's normal Node environment.
setsid --fork node ./author.mjs </dev/null >"$log" 2>&1 9>&-
for _ in {1..40}; do
  if ready; then exit 0; fi
  sleep 0.25
done
printf '作者工作台没有启动，详情：%s\n' "$log" >&2
tail -n 15 -- "$log" >&2
exit 1
