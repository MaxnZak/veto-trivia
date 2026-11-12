#!/usr/bin/env bash
# Builds and switches to a release (as root), from a source tarball made by deploy/deploy.sh:
#   release.sh <rev> <tarball>
# 1. unpack to /opt/vetotrivia/releases/<rev>   2. build the images
# 3. apply pending migrations (Supabase CLI)    4. seed the card bank if it is empty
# 5. switch web files (symlink) and API image (:current tag), restart the API only
# Rollback: release.sh --rollback (back to the previous release).
set -euo pipefail
base=/opt/vetotrivia
if [[ ${1:-} == --rollback ]]; then
  prev=$(cat "$base/previous")
  podman tag "localhost/vetotrivia:$prev" localhost/vetotrivia:current
  ln -sfn "releases/$prev" "$base/current.new" && mv -T "$base/current.new" "$base/current"
  systemctl restart vetotrivia-api
  echo "rolled back to $prev (database migrations are not undone)"
  exit 0
fi
rev=${1:?rev}; tarball=${2:?tarball}
dir=$base/releases/$rev
rm -rf "$dir" && install -d -m 0755 "$dir"
tar -xf "$tarball" -C "$dir"
chmod -R a+rX "$dir"

set -a; . /etc/vetotrivia/web.env; set +a
args=(--build-arg "VITE_SUPABASE_URL=$VITE_SUPABASE_URL" --build-arg "VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY")
# Builds run on the project's own network: HTTPS out (npm registry), no private ranges, no host loopback.
podman build --network=vetotrivia --pull=never -f "$dir/deploy/Containerfile" --target build -t "localhost/vetotrivia-build:$rev" "${args[@]}" "$dir"
podman build --network=vetotrivia --pull=never -f "$dir/deploy/Containerfile" --target runtime -t "localhost/vetotrivia:$rev" "${args[@]}" "$dir"

# The built web app, out of the build image.
cid=$(podman create "localhost/vetotrivia-build:$rev")
rm -rf "$dir/web" && podman cp "$cid:/app/apps/web/dist" "$dir/web"; podman rm "$cid" >/dev/null
chmod -R a+rX "$dir/web"

# Migrations and the first card bank, inside the pod (Postgres is only reachable there).
systemctl start vetotrivia-db vetotrivia-auth
podman run --rm --pod vetotrivia --env-file /etc/vetotrivia/api.env -w /app "localhost/vetotrivia-build:$rev" \
  sh -c 'node_modules/.bin/supabase migration up --yes --db-url "$DATABASE_URL"'
podman run --rm --pod vetotrivia --env-file /etc/vetotrivia/api.env "localhost/vetotrivia:$rev" \
  node src/scripts/seed-bank.ts --if-empty

current=$(readlink "$base/current" 2>/dev/null | sed 's|releases/||' || true)
[[ -n $current && $current != "$rev" ]] && echo "$current" >"$base/previous"
podman tag "localhost/vetotrivia:$rev" localhost/vetotrivia:current
ln -sfn "releases/$rev" "$base/current.new" && mv -T "$base/current.new" "$base/current"
systemctl restart vetotrivia-api
podman rmi "localhost/vetotrivia-build:$rev" >/dev/null || true
echo "release $rev live"
