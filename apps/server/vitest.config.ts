import { defineProject } from "vitest/config"

export default defineProject({
  test: {
    name: "server",
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    // One database for the whole suite: run files one after another.
    fileParallelism: false,
  },
})
