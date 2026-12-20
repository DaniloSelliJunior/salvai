import { describe, expect, it } from "vitest";
import { toniBox } from "@/components/brand/toni";

describe("toniBox", () => {
  it("keeps each file's proportion, with size as the longer side", () => {
    expect(toniBox("jaleco", 150)).toEqual({ width: 100, height: 150 }); // 533 x 800
    expect(toniBox("estudando", 140)).toEqual({ width: 132, height: 140 }); // 756 x 800
    expect(toniBox("tonto", 230)).toEqual({ width: 230, height: 161 }); // 800 x 560, landscape
    expect(toniBox("positivo", 800)).toEqual({ width: 560, height: 800 });
  });
});
