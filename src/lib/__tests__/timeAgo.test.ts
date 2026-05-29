import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { timeAgo } from "../timeAgo";

const BASE = new Date("2024-01-15T12:00:00Z").getTime();

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(BASE); });
afterEach(() => { vi.useRealTimers(); });

function ago(ms: number) {
  return new Date(BASE - ms).toISOString();
}

describe("timeAgo", () => {
  it("returns 'now' for less than 1 minute", () => {
    expect(timeAgo(ago(30_000))).toBe("now");
    expect(timeAgo(ago(0))).toBe("now");
  });

  it("returns minutes", () => {
    expect(timeAgo(ago(60_000))).toBe("1m ago");
    expect(timeAgo(ago(5 * 60_000))).toBe("5m ago");
    expect(timeAgo(ago(59 * 60_000))).toBe("59m ago");
  });

  it("returns hours", () => {
    expect(timeAgo(ago(60 * 60_000))).toBe("1h ago");
    expect(timeAgo(ago(3 * 60 * 60_000))).toBe("3h ago");
    expect(timeAgo(ago(23 * 60 * 60_000))).toBe("23h ago");
  });

  it("returns days", () => {
    expect(timeAgo(ago(24 * 60 * 60_000))).toBe("1d ago");
    expect(timeAgo(ago(6 * 24 * 60 * 60_000))).toBe("6d ago");
  });

  it("returns weeks", () => {
    expect(timeAgo(ago(7 * 24 * 60 * 60_000))).toBe("1w ago");
    expect(timeAgo(ago(14 * 24 * 60 * 60_000))).toBe("2w ago");
  });
});
