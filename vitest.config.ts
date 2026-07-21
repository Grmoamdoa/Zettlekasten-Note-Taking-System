import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    // The JSDOM workspace suites share a deliberately small local-storage/
    // IndexedDB surface. Four fork workers keep the full suite parallel while
    // avoiding the 5-second interaction timeouts seen when the default
    // 10-worker pool saturates the host.
    maxWorkers: 4,
  },
});
