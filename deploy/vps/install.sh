#!/usr/bin/env bash
# Installs or updates the host side of The Vet Rounds from a release directory (as root):
# deploy files, Quadlets, Caddy site, backup timer. Safe to run again.
#   install.sh <directory holding deploy/>
set -euo pipefail
src=${1:?directory holding deploy/}
install -d -m 0755 /opt/vetotrivia /opt/vetotrivia/releases
install -d -m 0700 /srv/vetotrivia
install -d -m 0700 /srv/vetotrivia/postgres
rm -rf /opt/vetotrivia/deploy.new
cp -a "$src/deploy" /opt/vetotrivia/deploy.new
chmod -R a+rX /opt/vetotrivia/deploy.new
rm -rf /opt/vetotrivia/deploy.old
[[ -d /opt/vetotrivia/deploy ]] && mv /opt/vetotrivia/deploy /opt/vetotrivia/deploy.old
mv /opt/vetotrivia/deploy.new /opt/vetotrivia/deploy

install -m 0644 /opt/vetotrivia/deploy/quadlet/* /etc/containers/systemd/
install -m 0644 /opt/vetotrivia/deploy/systemd/vetotrivia-backup.{service,timer} /etc/systemd/system/
systemctl daemon-reload

caddy_site=/etc/caddy/conf.d/vetotrivia.lol.Caddyfile
caddy_restore() {
  if [[ -f /opt/vetotrivia/vetotrivia.lol.Caddyfile.bak ]]; then cp -a /opt/vetotrivia/vetotrivia.lol.Caddyfile.bak "$caddy_site"; else rm -f "$caddy_site"; fi
}
if ! cmp -s /opt/vetotrivia/deploy/caddy/vetotrivia.lol.Caddyfile "$caddy_site"; then
  rm -f /opt/vetotrivia/vetotrivia.lol.Caddyfile.bak
  [[ -f $caddy_site ]] && cp -a "$caddy_site" /opt/vetotrivia/vetotrivia.lol.Caddyfile.bak
  # `caddy validate` run as root would create the access log owned by root, which Caddy then cannot open.
  install -m 0600 -o caddy -g caddy /dev/null /var/log/caddy/vetotrivia.lol.access.log.tmp
  [[ -f /var/log/caddy/vetotrivia.lol.access.log ]] || mv /var/log/caddy/vetotrivia.lol.access.log.tmp /var/log/caddy/vetotrivia.lol.access.log
  rm -f /var/log/caddy/vetotrivia.lol.access.log.tmp
  install -m 0640 -o root -g caddy /opt/vetotrivia/deploy/caddy/vetotrivia.lol.Caddyfile "$caddy_site"
  if caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 && systemctl reload caddy; then
    echo "caddy: site updated and reloaded"
  else
    echo "caddy: validation or reload failed, previous site restored" >&2
    caddy_restore
    systemctl reload caddy || true
    exit 1
  fi
fi
systemctl enable --now vetotrivia-backup.timer >/dev/null

# Continuous deployment: the root side of the CI runner's requests (deploy/ci, setup-runner.sh).
install -m 0755 -o root -g root /opt/vetotrivia/deploy/ci/deploy-vetotrivia /usr/local/sbin/deploy-vetotrivia
install -m 0644 /opt/vetotrivia/deploy/ci/vetotrivia-deploy.{path,service} /opt/vetotrivia/deploy/ci/vetotrivia-runner.service /etc/systemd/system/
install -d -m 0755 /var/lib/vetotrivia-deploy
systemctl daemon-reload
if id vetotrivia-ci >/dev/null 2>&1; then systemctl enable --now vetotrivia-deploy.path >/dev/null; fi
echo "host side installed"
