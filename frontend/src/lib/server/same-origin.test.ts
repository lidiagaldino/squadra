import { describe, expect, it } from "vitest";
import { isSameOriginBffRequest } from "./same-origin";

describe("same-origin BFF request validation", () => {
  it("accepts same-origin browser requests and requests without browser origin metadata", () => {
    const sameOrigin = new Request(
      "http://localhost:3000/api/v1/championships",
      {
        headers: {
          Origin: "http://localhost:3000",
          Host: "localhost:3000",
          "Sec-Fetch-Site": "same-origin",
        },
      },
    );
    const serverRequest = new Request(
      "http://localhost:3000/api/v1/championships",
    );

    expect(isSameOriginBffRequest(sameOrigin)).toBe(true);
    expect(isSameOriginBffRequest(serverRequest)).toBe(true);
  });

  it("rejects foreign origins, hosts and cross-site fetch metadata", () => {
    const foreignOrigin = new Request(
      "http://localhost:3000/api/v1/championships",
      {
        headers: { Origin: "https://attacker.example", Host: "localhost:3000" },
      },
    );
    const foreignHost = new Request(
      "http://localhost:3000/api/v1/championships",
      {
        headers: { Host: "attacker.example" },
      },
    );
    const crossSite = new Request(
      "http://localhost:3000/api/v1/championships",
      {
        headers: { "Sec-Fetch-Site": "cross-site" },
      },
    );

    expect(isSameOriginBffRequest(foreignOrigin)).toBe(false);
    expect(isSameOriginBffRequest(foreignHost)).toBe(false);
    expect(isSameOriginBffRequest(crossSite)).toBe(false);
  });
});
