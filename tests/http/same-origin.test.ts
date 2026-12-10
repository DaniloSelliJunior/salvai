import { describe, expect, it } from "vitest";
import {
  isLocalHost,
  isLocalSameOriginRequest,
} from "../../src/http/same-origin";

function request(headers: Record<string, string>) {
  // `Request` drops "host" from init headers, so build plain Headers instead.
  const h = new Headers();
  for (const [key, value] of Object.entries(headers)) h.set(key, value);
  return { headers: h } as unknown as Request;
}

describe("isLocalSameOriginRequest", () => {
  it("accepts a request from the app's own page", () => {
    expect(
      isLocalSameOriginRequest(
        request({
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
          "sec-fetch-site": "same-origin",
        }),
      ),
    ).toBe(true);
  });

  it("accepts tools on this machine that send no browser headers (curl)", () => {
    expect(isLocalSameOriginRequest(request({ host: "localhost:3000" }))).toBe(true);
  });

  it("refuses another website open in the browser", () => {
    expect(
      isLocalSameOriginRequest(
        request({
          host: "127.0.0.1:3000",
          origin: "https://site-malicioso.example",
          "sec-fetch-site": "cross-site",
        }),
      ),
    ).toBe(false);
  });

  it("refuses a different origin even without Sec-Fetch-Site (older browsers)", () => {
    expect(
      isLocalSameOriginRequest(
        request({ host: "127.0.0.1:3000", origin: "http://localhost:3000" }),
      ),
    ).toBe(false);
  });

  it("refuses DNS rebinding: a foreign Host pointing at this machine", () => {
    expect(
      isLocalSameOriginRequest(
        request({
          host: "site-malicioso.example:3000",
          origin: "http://site-malicioso.example:3000",
          "sec-fetch-site": "same-origin",
        }),
      ),
    ).toBe(false);
  });

  describe("POST without the Origin header", () => {
    it("is accepted from a tool with no browser headers and a local Host", () => {
      expect(isLocalSameOriginRequest(request({ host: "127.0.0.1:3000" }))).toBe(true);
    });

    it("is accepted when the browser marks it same-origin", () => {
      expect(
        isLocalSameOriginRequest(
          request({ host: "127.0.0.1:3000", "sec-fetch-site": "same-origin" }),
        ),
      ).toBe(true);
    });

    it.each(["cross-site", "same-site"])(
      "is refused when the browser marks it %s",
      (site) => {
        expect(
          isLocalSameOriginRequest(
            request({ host: "127.0.0.1:3000", "sec-fetch-site": site }),
          ),
        ).toBe(false);
      },
    );
  });

  describe("DNS rebinding: the Host header alone decides", () => {
    it.each([
      "site-malicioso.example:3000",
      "site-malicioso.example",
      "127.0.0.1.nip.io:3000",
      "localhost.site-malicioso.example:3000",
      "127.0.0.1@site-malicioso.example:3000",
      "192.168.0.10:3000",
    ])("refuses Host %s with no Origin and no Sec-Fetch-Site", (host) => {
      expect(isLocalSameOriginRequest(request({ host }))).toBe(false);
    });

    it.each(["127.0.0.1:3000", "localhost:3000", "[::1]:3000", "127.0.0.1"])(
      "accepts local Host %s",
      (host) => {
        expect(isLocalSameOriginRequest(request({ host }))).toBe(true);
      },
    );
  });

  it("refuses requests without Host or with a sandboxed (null) origin", () => {
    expect(isLocalSameOriginRequest(request({}))).toBe(false);
    expect(
      isLocalSameOriginRequest(request({ host: "127.0.0.1:3000", origin: "null" })),
    ).toBe(false);
  });
});

describe("isLocalHost (used by read routes)", () => {
  it("accepts a local Host even from a link on another site", () => {
    // Reading through a link is allowed; another site cannot read the bytes.
    expect(
      isLocalHost(request({ host: "127.0.0.1:3000", "sec-fetch-site": "cross-site" })),
    ).toBe(true);
  });

  it("refuses a foreign Host", () => {
    expect(isLocalHost(request({ host: "site-malicioso.example:3000" }))).toBe(false);
    expect(isLocalHost(request({}))).toBe(false);
  });
});
