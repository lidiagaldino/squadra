import { describe, expect, it } from "vitest";
import { createSecurityHeaders } from "./security-headers";

describe("security response headers", () => {
  it("adds baseline browser protections without blocking application scripts", () => {
    const headers = Object.fromEntries(
      createSecurityHeaders(false).map(({ key, value }) => [key, value]),
    );

    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(headers["Content-Security-Policy"]).toBe(
      "base-uri 'self'; object-src 'none'; frame-ancestors 'none'",
    );
    expect(headers["Content-Security-Policy"]).not.toContain("script-src");
    expect(headers["Strict-Transport-Security"]).toBeUndefined();
  });

  it("adds HSTS only when the public origin is HTTPS", () => {
    expect(
      createSecurityHeaders(true).find(
        ({ key }) => key === "Strict-Transport-Security",
      )?.value,
    ).toBe("max-age=31536000");
  });
});
