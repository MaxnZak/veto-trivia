import { defineProject } from "vitest/config"

export default defineProject({
  test: { name: "cpd", include: ["test/**/*.test.ts"] },
})
