import { defineConfig } from "vitest/config";

export default defineConfig({
  // Resolve the "@/*" alias straight from tsconfig, matching Next.js.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Database-backed suites only run when explicitly requested.
    exclude: ["node_modules/**", ".next/**"],
    // The sandboxed environment cannot fork child processes over pipes, so use
    // worker threads instead of Vitest's default process forks.
    pool: "threads",
  },
});
