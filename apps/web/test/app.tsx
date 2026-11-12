import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { render } from "@testing-library/react"
import { vi } from "vitest"
import { I18nProvider } from "@/i18n"
import { SessionProvider } from "@/lib/auth"
import { routeTree } from "@/routeTree.gen"

/*
 * The whole app on a given path, with the real routes, providers and API
 * client. The Google session is a stand-in (see mockSupabase) and the server
 * is a fetch stub answering by method and path.
 */

export type Handler = (request: Request) => { status: number; body?: unknown } | Promise<{ status: number; body?: unknown }>
export type Routes = Record<string, Handler>

/** Stub fetch: "GET /api/me" → handler. Unknown routes answer 404, and every request is recorded. */
export const fakeServer = (routes: Routes) => {
  const requests: Array<Request> = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(String(input), init)
      requests.push(request.clone())
      const handler = routes[`${request.method} ${new URL(request.url).pathname}`]
      const { status, body } = handler ? await handler(request) : { status: 404, body: { _tag: "NotFound", message: "no route" } }
      return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
    }),
  )
  return requests
}

export const renderApp = (path: string) => {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <I18nProvider>
      <SessionProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </SessionProvider>
    </I18nProvider>,
  )
  return router
}
