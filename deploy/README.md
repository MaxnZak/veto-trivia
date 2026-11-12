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

## Continuous integration and deployment

Every push and pull request runs `.github/workflows/ci.yml` on GitHub's runners: one job, `pnpm check`
(about two minutes, inside the free minutes of a private repository). A newer push cancels the older run.
Changes to Markdown files alone run nothing.

On `main`, once the check passes, the `deploy` job runs on the VPS's own runner (`vetotrivia-runner`,
user `vetotrivia-ci`, no sudo, free and fast). It only leaves the commit archive in
`/home/vetotrivia-ci/deploy-requests`; `vetotrivia-deploy.path` then starts the root service, which checks the
request and runs the installed `release.sh` (same steps as below). Its log comes back in the job.

- A commit that changes the host side (`deploy/quadlet`, `caddy`, `systemd`, `vps`, `db`, `ci`,
  `healthcheck.mjs`) is refused by the deploy job: an operator applies it once with `deploy/deploy.sh`,
  then CD takes over again.
- Releases reuse the dependency layer of the image, so a deploy without a new dependency takes seconds
  plus the web build.
- Anyone who can push to the repository can deploy: keep write access to trusted people.
- The runner was registered once with `deploy/vps/setup-runner.sh` and a registration token from the
  repository owner (Settings → Actions → Runners → New self-hosted runner).

## Deploy a new version

Normally a push to `main` deploys (see above). By hand, for host-side changes, from a clean,
committed `main`, at the repository root:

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
