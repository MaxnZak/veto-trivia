// Creates the key the local Supabase stack signs sign-in tokens with (supabase/signing_keys.json,
// never committed). Run once, before the first `pnpm db:start`. It does nothing if a key is
// already there: a new key would sign out every local session.
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"

// The Supabase CLI of this repo (a dev dependency), wherever the script is started from.
const SUPABASE = existsSync("node_modules/.bin/supabase") ? "node_modules/.bin/supabase" : "supabase"
const file = "supabase/signing_keys.json"
const keys = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : []
if (Array.isArray(keys) && keys.some((k) => k && k.kty)) {
  console.log(`${file} already holds a key: nothing to do.`)
  process.exit(0)
}
// The CLI reads its config first, and the config points at this file: it must exist, even empty.
writeFileSync(file, "[]\n")
execFileSync(SUPABASE, ["gen", "signing-key", "--algorithm", "ES256", "--workdir", "."], { stdio: ["ignore", "inherit", "inherit"], input: "y\n" })
const made = JSON.parse(readFileSync(file, "utf8"))
if (!Array.isArray(made) || !made.some((k) => k && k.kty)) throw new Error(`no key was written to ${file}`)
console.log(`Signing key written to ${file}.`)
