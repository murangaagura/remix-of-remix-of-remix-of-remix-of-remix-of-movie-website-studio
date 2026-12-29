import { describe, expect, it } from "vitest";
import { agoToMs, formatViews, isMusicVideo, musicIdFromSlug, musicSlug, parseYtNext, newReleases, parseYtBrowse, parseYtFeed, trendingNow, viewsFromText, type YtVideo } from "@/lib/yt-music-rules";
import { TOP_ARTISTS } from "@/lib/ug-artists";

const NOW = Date.parse("2026-10-24T12:00:00Z");
const v = (id: string, title: string, daysAgo: number, views: number): YtVideo => ({
  id: id.padEnd(11, "x"),
  title: `${title} (Official Video)`,
  published: new Date(NOW - daysAgo * 86_400_000).toISOString(),
  views,
  thumbnail: "",
  artist: "Sheebah",
  artistSlug: "sheebah",
});

describe("YouTube music videos", () => {
  it("reads the real title, date and views from a channel feed", () => {
    const xml = `<feed><entry><yt:videoId>yOE6fdyJjOc</yt:videoId><title>Sheebah - Stress Killer (Official Video)</title><published>2026-08-07T08:11:06+00:00</published><media:statistics views="1297199"/></entry></feed>`;
    const [x] = parseYtFeed(xml, { name: "Sheebah", slug: "sheebah" });
    expect(x).toMatchObject({ id: "yOE6fdyJjOc", published: "2026-08-07T08:11:06+00:00", views: 1297199, artistSlug: "sheebah" });
  });

  it("leaves out talk shows and trailers", () => {
    expect(isMusicVideo("SMILING THROUGH IT ALL! || (Let's Talk About It Ep 3)")).toBe(false);
    expect(isMusicVideo("LETS TALK ABOUT IT - EP 1 TRAILER")).toBe(false);
    expect(isMusicVideo("Nsi Namba - Sheebah & T Paul 256 (Official Video)")).toBe(true);
    expect(isMusicVideo("Spice Diana  in Masulita with Dina Special Children Foundation")).toBe(false);
    expect(isMusicVideo("Kuba kuzina Ft 14k bwongo [Official Audio}")).toBe(true);
  });

  it("a song uploaded 1 month ago is not new this month, 4 weeks ago is", () => {
    const mk = (ago: string) => ({ ...v("z", "Song", 0, 1), published: new Date(NOW - agoToMs(ago)!).toISOString() });
    expect(newReleases([mk("1 month ago")], NOW)).toHaveLength(0);
    expect(newReleases([mk("4 weeks ago")], NOW)).toHaveLength(1);
  });

  it("reads YouTube's channel page data", () => {
    expect(viewsFromText("1.2M views")).toBe(1_200_000);
    expect(viewsFromText("7,201 views")).toBe(7201);
    const data = { x: [{ lockupViewModel: { contentId: "kmEt-GrhOmw", metadata: { lockupMetadataViewModel: { title: { content: "Spice Diana - Finally (Official Music Video)" }, metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: "1.2M views" } }, { text: { content: "3 days ago" } }] }] } } } } } }] };
    const [x] = parseYtBrowse(data, { name: "Spice Diana", slug: "spice-diana" }, NOW);
    expect(x).toMatchObject({ id: "kmEt-GrhOmw", views: 1_200_000, published: new Date(NOW - 3 * 86_400_000).toISOString() });
  });

  it("new this month only includes the last 30 days, newest first", () => {
    const out = newReleases([v("a", "Old hit", 200, 9_000_000), v("b", "Week song", 7, 10), v("c", "Today song", 0.5, 5)], NOW);
    expect(out.map((x) => x.title)).toEqual(["Today song (Official Video)", "Week song (Official Video)"]);
  });

  it("trending ranks recent songs by views per day and ignores old hits", () => {
    const out = trendingNow([v("a", "Old hit", 300, 50_000_000), v("b", "Slow", 20, 100_000), v("c", "Hot", 4, 400_000)], NOW);
    expect(out.map((x) => x.title)).toEqual(["Hot (Official Video)", "Slow (Official Video)"]);
  });

  it("formats views", () => {
    expect(formatViews(1_297_199)).toBe("1.3M views");
    expect(formatViews(33_098)).toBe("33K views");
  });

  it("every top artist has a real channel and photo", () => {
    expect(TOP_ARTISTS.length).toBeGreaterThanOrEqual(40);
    for (const a of TOP_ARTISTS) {
      expect(a.channelId).toMatch(/^UC[\w-]{22}$/);
      expect(a.avatar).toMatch(/^https:\/\/yt3\./);
    }
    expect(new Set(TOP_ARTISTS.map((a) => a.slug)).size).toBe(TOP_ARTISTS.length);
  });
});

describe("YouTube music search results", () => {
  it("reads real videos and skips live streams and repeats", async () => {
    const { parseYtSearch } = await import("@/lib/yt-music-rules");
    const now = Date.parse("2026-12-29T00:00:00Z");
    const video = (id: string, length?: string) => ({
      videoRenderer: {
        videoId: id,
        title: { runs: [{ text: "Eddy Kenzo - Sitya Loss" }] },
        ownerText: { runs: [{ text: "Eddy Kenzo" }] },
        viewCountText: { simpleText: "1.2M views" },
        publishedTimeText: { simpleText: "2 days ago" },
        ...(length ? { lengthText: { simpleText: length } } : {}),
      },
    });
    const out = parseYtSearch({ contents: [video("abcdefghijk", "3:45"), video("abcdefghijk", "3:45"), video("live0000000")] }, now);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "abcdefghijk", title: "Eddy Kenzo - Sitya Loss", artist: "Eddy Kenzo", views: 1_200_000, artistSlug: "" });
    expect(out[0]?.published).toBe("2026-12-27T00:00:00.000Z");
  });

  it("a play page address always leads back to the same video", () => {
    for (const id of ["kJQP7kiw5Fk", "-abc_DEF-12", "_-_-_-_-_-_"]) {
      expect(musicIdFromSlug(musicSlug({ id, title: "Sheebah – Nkwatá (Official Video)" }))).toBe(id);
      expect(musicIdFromSlug(id)).toBe(id);
    }
    expect(musicIdFromSlug("sheebah")).toBeNull();
    expect(musicIdFromSlug("notavalidaddress")).toBeNull();
  });

  it("suggests songs beside a video, not hour-long mixes", () => {
    const side = (id: string, title: string, length: string) => ({ lockupViewModel: {
      contentId: id,
      contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: length } }] } }] } },
      metadata: { lockupMetadataViewModel: { title: { content: title }, metadata: { contentMetadataViewModel: { metadataRows: [
        { metadataParts: [{ text: { content: "Azawi" } }] },
        { metadataParts: [{ text: { content: "45K" }, accessibilityLabel: "45 thousand views" }, { text: { content: "1mo ago" } }] },
      ] } } } },
    } });
    const page = parseYtNext({ contents: { twoColumnWatchNextResults: {
      results: { results: { contents: [
        { videoPrimaryInfoRenderer: { title: { runs: [{ text: "Sheebah - Song" }] }, viewCount: { videoViewCountRenderer: { originalViewCount: "1200" } }, dateText: { simpleText: "Premiered Aug 7, 2026" } } },
        { videoSecondaryInfoRenderer: { owner: { videoOwnerRenderer: { title: { runs: [{ text: "Sheebah", navigationEndpoint: { browseEndpoint: { browseId: "UC1" } } }] } } } } },
      ] } },
      secondaryResults: { secondaryResults: { results: [side("aaaaaaaaaaa", "Mix 2026", "3:09:32"), side("bbbbbbbbbbb", "Song B", "3:55")] } },
    } } }, "ccccccccccc", (c) => (c === "UC1" ? "sheebah" : ""), NOW);
    expect(page?.video).toMatchObject({ title: "Sheebah - Song", views: 1200, artistSlug: "sheebah", published: "2026-08-07T00:00:00.000Z" });
    expect(page?.related).toEqual([expect.objectContaining({ id: "bbbbbbbbbbb", artist: "Azawi", views: 45_000, published: new Date(NOW - 30 * 86_400_000).toISOString() })]);
  });
});
