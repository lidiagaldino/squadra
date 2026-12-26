import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchBff } from "./browser-bff";

describe("same-origin browser BFF transport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses same-origin credentials and disables caching", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await fetchBff("/api/v1/championships?cursor=opaque");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/championships?cursor=opaque",
      {
        method: "GET",
        headers: { Accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store",
      },
    );
  });

  it.each([
    "https://attacker.example/api/v1/me",
    "//attacker.example/api/v1/me",
    "/api/v2/me",
    "/api/v1/../admin",
    "/api/v1/me#fragment",
  ])("rejects non-BFF or external path %s before fetch", async (path) => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchBff(path)).rejects.toBeInstanceOf(TypeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
