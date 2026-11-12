import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"

/*
 * A throwaway Postgres in Docker, rebuilt for every run with the real
 * migrations of supabase/migrations. Supabase's own `auth` schema is stubbed
 * with the one table the migrations reference.
 */
const CONTAINER = "vet-rounds-test-db"
const PORT = "54329"
export const DATABASE = "vet_rounds_test"

const docker = (...args: Array<string>) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] })
const psql = (db: string, input: string) =>
  execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-q", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", db], { input, encoding: "utf8" })

export default function setup(): void {
  const running = docker("ps", "--filter", `name=^${CONTAINER}$`, "--format", "{{.Names}}").trim() === CONTAINER
  if (!running) {
    try {
      docker("rm", "-f", CONTAINER)
    } catch {
      // nothing to remove
    }
    docker("run", "-d", "--name", CONTAINER, "-e", "POSTGRES_PASSWORD=postgres", "-p", `127.0.0.1:${PORT}:5432`, "postgres:17-alpine")
  }
  for (let i = 0; ; i++) {
    try {
      docker("exec", CONTAINER, "pg_isready", "-U", "postgres", "-q")
      psql("postgres", "select 1")
      break
    } catch (e) {
      if (i > 60) throw e
      execFileSync("sleep", ["0.5"])
    }
  }
  psql("postgres", `drop database if exists ${DATABASE} with (force); create database ${DATABASE};`)
  psql(DATABASE, "create schema auth; create table auth.users (id uuid primary key, email text);")
  const dir = new URL("../../../supabase/migrations/", import.meta.url)
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) psql(DATABASE, readFileSync(new URL(file, dir), "utf8"))
}
