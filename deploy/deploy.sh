#!/usr/bin/env bash
# Deploys the committed HEAD to vetotrivia.lol (run from the repository root: deploy/deploy.sh).
# Needs SSH access to the host (alias `leaetzak`). See deploy/README.md.
set -euo pipefail
host=${VETOTRIVIA_HOST:-leaetzak}
[[ -z $(git status --porcelain) ]] || { echo "commit your changes first" >&2; exit 1; }
rev=$(git rev-parse --short=12 HEAD)
tarball=/tmp/vetotrivia-$rev.tar
git archive --format=tar HEAD | ssh "$host" "cat > $tarball"
ssh "$host" "set -e; d=\$(mktemp -d); tar -xf $tarball -C \$d deploy; \
  sudo -n bash \$d/deploy/vps/install.sh \$d; \
  sudo -n bash /opt/vetotrivia/deploy/vps/release.sh $rev $tarball; rm -rf \$d $tarball"
