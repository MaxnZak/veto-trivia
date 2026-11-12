// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/supabase", () => ({ accessToken: () => Promise.resolve("token-123") }))

const { api, ApiError } = await import("@/api/client")

const reply = (status: number, body: unknown) =>
  vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }))

const lastRequest = (fetchMock: ReturnType<typeof reply>): Request => {
  const [input, init] = fetchMock.mock.calls.at(-1) ?? []
  return input instanceof Request ? input : new Request(String(input), init)
}

describe("API client (TECH-SPEC §6.2)", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("sends the Supabase access token and decodes the response with the shared contract", async () => {
    const me = { userId: "u1", email: "a@practice.test", isAdmin: false, membership: null }
    const fetchMock = reply(200, me)
    vi.stubGlobal("fetch", fetchMock)
    await expect(api((c) => c.me.get())).resolves.toEqual(me)
    const request = lastRequest(fetchMock)
    expect(new URL(request.url).pathname).toBe("/api/me")
    expect(request.headers.get("authorization")).toBe("Bearer token-123")
  })

  it("turns a declared error into an ApiError carrying its tag", async () => {
    vi.stubGlobal("fetch", reply(403, { _tag: "Forbidden", message: "Create or join a practice first." }))
    const error = await api((c) => c.bank.full({ query: {} })).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ tag: "Forbidden", message: "Create or join a practice first." })
  })

  it("rejects a response that does not match the contract instead of trusting it", async () => {
    vi.stubGlobal("fetch", reply(200, { userId: 42 }))
    await expect(api((c) => c.me.get())).rejects.toBeInstanceOf(ApiError)
  })
})
