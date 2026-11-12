# Deployment: vetotrivia.lol

The Vet Rounds runs on the shared netcup VPS (SSH alias `leaetzak`), with Supabase self-hosted
and reduced to what the app uses: Postgres and Auth. TECH-SPEC §11 has the decision.

```text
browser ─ https://vetotrivia.lol ─ Caddy ┬─ /            static web app   /opt/vetotrivia/current/web
                                         ├─ /api/*       vetotrivia-api   127.0.0.1:32241 (pod :4000)
                                         └─ /auth/v1/*   vetotrivia-auth  127.0.0.1:32240 (pod :9999, Supabase Auth)
                                                         vetotrivia-db    pod only (:5432, Supabase Postgres 17)
```

| What | Where |
|---|---|
| Quadlets (pod, network, db, auth, api) | `deploy/quadlet/` → `/etc/containers/systemd/` |
| Caddy site | `deploy/caddy/vetotrivia.lol.Caddyfile` → `/etc/caddy/conf.d/` |
| Releases | `/opt/vetotrivia/releases/<rev>`, `current` symlink, image `localhost/vetotrivia:<rev>` tagged `:current` |
| Deploy scripts on the host | `/opt/vetotrivia/deploy` (copied from the release) |
| Database files | `/srv/vetotrivia/postgres` |
| Secrets (root only, never in git) | `/etc/vetotrivia/{db,auth,api,web}.env`, made once by `deploy/vps/init-secrets.sh` |
| Backups | `/var/backups/vetotrivia`, daily at ~03:23 (`vetotrivia-backup.timer`), 14 kept |
| DNS | Porkbun: A/AAAA for `vetotrivia.lol` and `www` → the VPS |
| Firewall | UFW: the pod network `10.89.12.0/24` may reach its own DNS and HTTPS on the internet (Google sign-in), never private ranges |

## Deploy a new version

From a clean, committed `main`, at the repository root:

```sh
pnpm check
deploy/deploy.sh
```

It sends `git archive HEAD` to the host, updates the host files (`install.sh`), builds the images,
applies new migrations (`supabase migration up`), imports the card bank only if it is empty, then
switches the web files and restarts the API alone. Signed-in sessions are kept.

Back to the previous version: `ssh leaetzak sudo /opt/vetotrivia/deploy/vps/release.sh --rollback`
(migrations are not undone: write them so the previous version still works).

## Operator tasks

```sh
# make someone an administrator of the card bank (they sign in once first)
ssh leaetzak "sudo podman exec vetotrivia-api node src/scripts/grant-admin.ts someone@example.com"
# state and logs
ssh leaetzak "systemctl status vetotrivia-db vetotrivia-auth vetotrivia-api --no-pager"
ssh leaetzak "sudo journalctl -u vetotrivia-api --since '1 hour ago' -n 200 --no-pager"
# a backup now
ssh leaetzak "sudo systemctl start vetotrivia-backup"
```

Restore a backup (stops the app; wipes what is in the database now):

```sh
ssh leaetzak
sudo systemctl stop vetotrivia-api vetotrivia-auth
sudo podman cp /var/backups/vetotrivia/<file>.dump vetotrivia-db:/tmp/restore.dump
sudo podman exec vetotrivia-db pg_restore -U supabase_admin -h 127.0.0.1 -d postgres --clean --if-exists /tmp/restore.dump
sudo systemctl start vetotrivia-auth vetotrivia-api
```

## Google sign-in

Auth uses a Google OAuth client ("Web application") whose id and secret are in `/etc/vetotrivia/auth.env`
(`GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID`, `GOTRUE_EXTERNAL_GOOGLE_SECRET`). In the Google Cloud console the
client must list `https://vetotrivia.lol/auth/v1/callback` as an authorised redirect URI and
`https://vetotrivia.lol` as an authorised JavaScript origin. After changing the file:
`ssh leaetzak sudo systemctl restart vetotrivia-auth`.

## First installation (already done, kept for a new host)

1. `install.sh <dir holding deploy/>` (Quadlets, Caddy site, backup timer), then `init-secrets.sh`.
2. Fill the Google client in `/etc/vetotrivia/auth.env`.
3. `systemctl start vetotrivia-db vetotrivia-auth`: the database is created on first start
   (`deploy/db/roles.sql` sets the role passwords).
4. UFW rules for the pod network (DNS to `10.89.12.1`, HTTPS out, private ranges denied).
5. `deploy/deploy.sh`.
