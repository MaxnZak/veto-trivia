#!/usr/bin/env bash
# One time, as root: the unprivileged user and GitHub Actions runner that runs the deploy job.
#   setup-runner.sh <file holding a registration token>
# The token comes from the repository owner: GitHub → Settings → Actions → Runners → New self-hosted
# runner (valid one hour). The runner never gets sudo: it hands requests to vetotrivia-deploy.path.
set -euo pipefail
token_file=${1:?file holding the registration token}
version=2.338.2
repo=https://github.com/maximax1501/veto-trivia
id vetotrivia-ci >/dev/null 2>&1 || useradd --system --create-home --home-dir /home/vetotrivia-ci --shell /usr/sbin/nologin vetotrivia-ci
chmod 0750 /home/vetotrivia-ci
dir=/home/vetotrivia-ci/actions-runner
if [[ ! -f $dir/.runner ]]; then
  install -d -o vetotrivia-ci -g vetotrivia-ci "$dir"
  curl -fsSL -A leaetzak-ops/1.0 "https://github.com/actions/runner/releases/download/v$version/actions-runner-linux-x64-$version.tar.gz" \
    | runuser -u vetotrivia-ci -- tar -xz -C "$dir"
  token=$(<"$token_file")
  runuser -u vetotrivia-ci -- env RUNNER_TOKEN="$token" bash -c 'cd '"$dir"' && ./config.sh --unattended --url '"$repo"' --token "$RUNNER_TOKEN" --name leaetzak-vetotrivia --labels vetotrivia --replace' >/dev/null
  echo "runner registered"
fi
systemctl daemon-reload
systemctl enable --now vetotrivia-runner.service vetotrivia-deploy.path
