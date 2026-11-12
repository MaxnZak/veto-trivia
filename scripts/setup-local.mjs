// One command to get a working local copy: `pnpm setup:local`. Safe to run again: every step
// keeps what is already there. It does not start the API or the web app (`pnpm server`,
// `pnpm web`). See "Local setup" in AGENTS.md.
import { execFileSync } from "node:child_process"
import { copyFileSync, existsSync, writeFileSync } from "node:fs"

// The Supabase CLI of this repo (a dev dependency), wherever the script is started from.
const SUPABASE = existsSync("node_modules/.bin/supabase") ? "node_modules/.bin/supabase" : "supabase"
const step = (text) => console.log(`\n→ ${text}`)
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: "inherit", ...opts })
const quiet = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
const fail = (text) => {
  console.error(`\n✗ ${text}`)
  process.exit(1)
}

step("Checking the tools")
const major = Number(process.versions.node.split(".")[0])
if (major < 24) fail(`Node ${process.versions.node} is too old: install Node 24 or newer (https://nodejs.org).`)
try {
  quiet("docker", ["info"])
} catch {
  fail("Docker is not running: install Docker Desktop (https://www.docker.com/products/docker-desktop), start it, then run this again.")
}
console.log(`  Node ${process.versions.node}, Docker running.`)

step("Signing key for local sign-in (supabase/signing_keys.json)")
run("node", ["scripts/db-keys.mjs"])

step("Configuration files")
for (const [example, target] of [
  ["supabase/.env.example", "supabase/.env"],
  ["apps/server/.env.example", "apps/server/.env"],
]) {
  if (existsSync(target)) console.log(`  ${target} already there: kept.`)
  else {
    copyFileSync(example, target)
    console.log(`  ${target} created from ${example}.`)
  }
}

step("Local Supabase (Postgres and sign-in, in Docker)")
const status = () => {
  try {
    return Object.fromEntries(
      quiet(SUPABASE, ["status", "-o", "env"])
        .split("\n")
        .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
        .filter(Boolean)
        .map((m) => [m[1], m[2]]),
    )
  } catch {
    return null
  }
}
let stack = status()
if (stack?.API_URL) console.log("  Already running.")
else {
  console.log("  Starting it (the first time downloads images and takes a few minutes)…")
  run(SUPABASE, ["start"])
  stack = status()
}
if (!stack?.PUBLISHABLE_KEY) fail("Supabase did not report its keys: run `pnpm exec supabase status` to see why.")

step("Web app configuration (apps/web/.env.local)")
const webEnv = "apps/web/.env.local"
if (existsSync(webEnv)) console.log(`  ${webEnv} already there: kept.`)
else {
  writeFileSync(webEnv, `VITE_SUPABASE_URL=${stack.API_URL}\nVITE_SUPABASE_PUBLISHABLE_KEY=${stack.PUBLISHABLE_KEY}\n`)
  console.log(`  ${webEnv} written with the local Supabase address and its public key.`)
}

step("Database: pending migrations, then the card bank and its pictures")
run(SUPABASE, ["migration", "up"])
// Only into an empty bank: a second run must not undo cards edited in the local admin space.
run("pnpm", ["--filter", "@vet-rounds/server", "seed:bank", "--if-empty"])

console.log(`
✓ Local copy ready.

  Start the API:      pnpm server   (http://127.0.0.1:4000, leave it running)
  Start the web app:  pnpm web      (http://localhost:5173, in a second terminal)

  The demo game works without signing in. Signing in needs a Google client in supabase/.env:
  see "Signing in with Google locally" in AGENTS.md.
`)
