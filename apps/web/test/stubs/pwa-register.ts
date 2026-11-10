/* Stands in for vite-plugin-pwa's virtual module in tests: no service worker in jsdom. */
const flag = (): [boolean, (v: boolean) => void] => [false, () => undefined]
export const useRegisterSW = () => ({ needRefresh: flag(), offlineReady: flag(), updateServiceWorker: () => Promise.resolve() })
