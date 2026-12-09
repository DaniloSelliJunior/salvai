import { afterEach, describe, expect, it, vi } from "vitest";
import { maxUploadBytes } from "../src/config";

afterEach(() => vi.unstubAllEnvs());

describe("maxUploadBytes", () => {
  it("defaults to 20 MB", () => {
    vi.stubEnv("MAX_UPLOAD_MB", "");
    expect(maxUploadBytes()).toBe(20 * 1024 * 1024);
  });

  it("can be lowered", () => {
    vi.stubEnv("MAX_UPLOAD_MB", "5");
    expect(maxUploadBytes()).toBe(5 * 1024 * 1024);
  });

  it.each(["21", "0", "-1", "abc"])("refuses %s", (value) => {
    vi.stubEnv("MAX_UPLOAD_MB", value);
    expect(() => maxUploadBytes()).toThrow(/MAX_UPLOAD_MB inválido/);
  });
});
