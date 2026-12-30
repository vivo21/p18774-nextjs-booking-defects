import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    include: [
      "verifier/booking_idempotency.test.mjs",
      "verifier/timezone_slots.test.mjs",
      "verifier/tenant_cache.test.mjs",
      "verifier/regression_existing.test.mjs",
      "verifier/conflict_ui.test.jsx",
    ],
    environment: "node",
    setupFiles: ["./scripts/vitest-setup.mjs"],
    environmentOptions: {
      jsdom: {
        url: "http://localhost:3000/",
      },
    },
    globals: true,
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
    pool: "threads",
    poolOptions: {
      threads: {
        singleThread: true,
      },
    },
  },
  esbuild: {
    target: "es2022",
  },
});
