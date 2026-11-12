// Container healthcheck for vetotrivia-api (mounted read-only by the Quadlet).
const res = await fetch("http://127.0.0.1:4000/api/health").catch(() => null)
process.exit(res?.ok ? 0 : 1)
