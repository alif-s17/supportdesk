import { describe, expect, it } from "vitest";

import nextConfig from "../next.config";

describe("project scaffolding", () => {
  it("keeps Cache Components disabled so session reads work per request", () => {
    expect(nextConfig.cacheComponents).toBe(false);
  });

  it("has a test environment that does not need local secrets", () => {
    expect(process.env.DATABASE_URL).toBeTruthy();
    expect(process.env.AUTH_SECRET).toBeTruthy();
  });
});
