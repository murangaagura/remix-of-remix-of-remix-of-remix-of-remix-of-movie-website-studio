import { describe, expect, it } from "vitest";
import { toItem } from "@/lib/moviebox";

const subject = (url?: string) => ({
  subjectId: "123",
  title: "Sample",
  subjectType: 1,
  ...(url ? { trailer: { videoAddress: { url } } } : {}),
});

describe("catalog trailers", () => {
  it("keeps a title's own trailer file", () => {
    const url = "https://macdn.aoneroom.com/media/vone/2023/05/12/abc-sd.mp4";
    expect(toItem(subject(url))?.trailer).toBe(url);
  });

  it("drops the shared promo clip the detail call returns", () => {
    expect(toItem(subject("https://macdn.aoneroom.com/other/2026/10/10/promo.mp4"))?.trailer).toBeNull();
  });

  it("has no trailer when the catalog gives none", () => {
    expect(toItem(subject())?.trailer).toBeNull();
  });
});
