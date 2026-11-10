import { fileURLToPath } from "node:url"
import { defineProject } from "vitest/config"

export default defineProject({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // vite-plugin-pwa's virtual module only exists in a Vite build.
      "virtual:pwa-register/react": fileURLToPath(new URL("./test/stubs/pwa-register.ts", import.meta.url)),
    },
  },
  test: { name: "web", include: ["test/**/*.test.{ts,tsx}"], environment: "jsdom" },
})
