import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import { VitePWA } from "vite-plugin-pwa"

export default defineConfig({
  plugins: [
    // The router plugin must run before React's: it generates src/routeTree.gen.ts from src/routes.
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    // Installable, and loads with no network once it has been opened (SPEC CPT-35, decision D3).
    VitePWA({
      // A new version waits for the table to say so: never reload in the middle of a game.
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "The Vet Rounds",
        short_name: "Vet Rounds",
        description: "Veterinary clinical knowledge, played around one screen, with a CPD record for everyone who played.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        // Placeholder colours until the design direction is chosen.
        background_color: "#ffffff",
        theme_color: "#18181b",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // The app itself: every built file, so it opens offline.
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        // Any page opens the app, which routes in the browser...
        navigateFallback: "/index.html",
        // ...but the API is never answered by the cache: data has its own offline copies
        // (the bank in IndexedDB, games and records in local storage).
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port: 5173,
    // The API runs on its own port in development (pnpm server); same origin in production.
    proxy: { "/api": "http://127.0.0.1:4000" },
  },
})
