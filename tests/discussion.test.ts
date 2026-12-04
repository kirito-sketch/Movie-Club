import { describe, expect, it } from "vitest";
import { buckets, embedFor, findMentions, formatTime, parseTime, peaks, sortTakes, splitScore } from "@/lib/discussion-rules";

describe("split score", () => {
  it("is 1 for an even split and 0 when one-sided", () => {
    expect(splitScore([2, -1, 1, -2])).toBe(1);
    expect(splitScore([1, 2, 1])).toBe(0);
  });
  it("needs 3 responses and at least one side", () => {
    expect(splitScore([1, -1])).toBeNull();
    expect(splitScore([0, 0, 0])).toBeNull();
    expect(splitScore([1, -1, 0])).toBe(1);
  });
  it("sorts most split first, then newest", () => {
    const takes = [
      { id: "old-even", created_at: "2026-01-01", steps: [1, -1, 1, -1] },
      { id: "new-none", created_at: "2026-01-03", steps: [] },
      { id: "onesided", created_at: "2026-01-02", steps: [1, 1, 1] },
      { id: "new-even", created_at: "2026-01-02", steps: [2, -2, 0] },
    ];
    expect(sortTakes(takes).map((t) => t.id)).toEqual(["new-even", "old-even", "onesided", "new-none"]);
  });
});

describe("timeline", () => {
  it("formats and reads timestamps", () => {
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(3723)).toBe("1:02:03");
    expect(parseTime("1:02:03")).toBe(3723);
    expect(parseTime("42:10")).toBe(2530);
    expect(parseTime("90")).toBe(5400);
    expect(parseTime("4:75")).toBeNull();
    expect(parseTime("abc")).toBeNull();
  });
  it("groups posts into 2-minute buckets and finds the peaks", () => {
    const m = buckets([
      { id: "a", at_seconds: 10 },
      { id: "b", at_seconds: 119 },
      { id: "c", at_seconds: 120 },
      { id: "d", at_seconds: null },
      { id: "e", at_seconds: 3000 },
      { id: "f", at_seconds: 3001 },
    ]);
    expect(m.map((x) => [x.start, x.count])).toEqual([[0, 2], [120, 1], [3000, 2]]);
    expect(peaks(m, 2).map((x) => x.start)).toEqual([0, 3000]);
  });
});

describe("embeds and mentions", () => {
  it("plays YouTube and Vimeo inline", () => {
    expect(embedFor("https://youtu.be/abc12345?si=1")).toEqual({ kind: "youtube", id: "abc12345" });
    expect(embedFor("https://www.youtube.com/shorts/abc12345")).toEqual({ kind: "youtube", id: "abc12345" });
    expect(embedFor("https://vimeo.com/123456789")).toEqual({ kind: "vimeo", id: "123456789" });
    expect(embedFor("https://example.com/x")).toBeNull();
    expect(embedFor("https://www.instagram.com/reel/xyz/")?.kind).toBe("instagram");
  });
  it("finds @mentions by name", () => {
    const members = [
      { id: "1", display_name: "Sam" },
      { id: "2", display_name: "Samira" },
      { id: "3", display_name: "Ravi K" },
    ];
    expect(findMentions("@Samira and @ravi k agree", members).sort()).toEqual(["2", "3"]);
    expect(findMentions("email sam@x.com", members)).toEqual([]);
    expect(findMentions("@Sam!", members)).toEqual(["1"]);
  });
});
