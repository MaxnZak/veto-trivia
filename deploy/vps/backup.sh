#!/usr/bin/env bash
# Daily dump of the whole database (application data and Supabase Auth accounts),
# checked by reading the whole archive back (pg_restore to /dev/null), 14 kept. Restore: see deploy/README.md.
set -euo pipefail
dir=/var/backups/vetotrivia
keep=14
install -d -m 0700 "$dir"
out="$dir/vetotrivia-$(date -u +%Y%m%dT%H%M%SZ).dump"
podman exec vetotrivia-db pg_dump -U supabase_admin -h 127.0.0.1 -d postgres -Fc --no-password >"$out.partial"
# Read every block back (a file, not stdin: pg_restore stops reading a pipe early).
podman cp "$out.partial" vetotrivia-db:/tmp/verify.dump
podman exec vetotrivia-db sh -c 'pg_restore -f /dev/null /tmp/verify.dump; s=$?; rm -f /tmp/verify.dump; exit $s'
mv "$out.partial" "$out"
ls -1t "$dir"/vetotrivia-*.dump | tail -n +$((keep + 1)) | xargs -r rm --
echo "backup ok: $out ($(stat -c %s "$out") bytes)"
