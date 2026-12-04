import { describe, expect, it } from "vitest";
import { codeProgress, readCode, readInviteLink, readInviteMessageCode } from "@/lib/codes";

describe("reading a code", () => {
  it("drops spaces and dashes and uses capitals", () => {
    expect(readCode("abcd-efgh").code).toBe("ABCDEFGH");
    expect(readCode(" ABCD EFGH ").code).toBe("ABCDEFGH");
    expect(readCode("abcd-efgh").confusable).toBe(false);
  });
  it("reports characters a code never uses instead of guessing", () => {
    const r = readCode("AB0D");
    expect(r.code).toBe("ABD");
    expect(r.confusable).toBe(true);
    expect(readCode("ABCI").confusable).toBe(true);
    expect(readCode("ABC?").other).toBe(true);
  });
});

describe("reading an invite link", () => {
  it("finds the token and inviter in a link or a whole message", () => {
    const by = "11111111-0000-4000-8000-000000000001";
    expect(readInviteLink(`https://x.app/j/tok_123?by=${by}`)).toEqual({ token: "tok_123", by });
    const message = 'Join "Club" on Movie Club.\n1. Open http://localhost:3000/j/abc\n2. Enter your code: QWE2TY';
    expect(readInviteLink(message)).toEqual({ token: "abc", by: null });
    expect(readInviteMessageCode(message)).toBe("QWE2TY");
    expect(readInviteLink("QWERTY")).toBeNull();
  });
});

describe("progress", () => {
  it("says how many characters are left", () => {
    expect(codeProgress(0, 8)).toBe("8 characters");
    expect(codeProgress(5, 8)).toBe("8 characters, 5 so far");
    expect(codeProgress(9, 8)).toBe("8 characters, that's 9");
    expect(codeProgress(8, 8)).toBeNull();
  });
});
