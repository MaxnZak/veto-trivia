#!/usr/bin/env bash
# Runs on the VPS's runner (unprivileged user vetotrivia-ci), in the checked-out commit.
# Hands the commit to the root deploy service through a request file, then waits for its result
# and prints its log. The root side (deploy/ci/deploy-vetotrivia) decides what it accepts.
set -euo pipefail
sha=$(git rev-parse HEAD)
req=$HOME/deploy-requests
status=/var/lib/vetotrivia-deploy
install -d -m 0700 "$req"
git archive --format=tar HEAD >"$req/vetotrivia.tar.partial"
mv "$req/vetotrivia.tar.partial" "$req/vetotrivia.tar"
echo "$sha" >"$req/vetotrivia.trigger.partial"
mv "$req/vetotrivia.trigger.partial" "$req/vetotrivia.trigger"
echo "deploy of $sha requested"
for _ in $(seq 1 1080); do
  if [[ -f $status/$sha.result ]]; then
    cat "$status/$sha.log" 2>/dev/null || true
    result=$(cat "$status/$sha.result")
    echo "result: $result"
    [[ $result == ok ]]
    exit
  fi
  sleep 1
done
echo "no answer from the deploy service after 18 minutes" >&2
exit 1
