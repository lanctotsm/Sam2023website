import { describe, expect, it } from "vitest";
import { formatMinutesRead, formatViews } from "./content-metrics";

describe("content metric labels", () => {
  it("formats views", () => {
    expect(formatViews(0)).toBe("0 views");
    expect(formatViews(1)).toBe("1 view");
    expect(formatViews(12345)).toBe("12,345 views");
  });

  it("formats reading time in minutes", () => {
    expect(formatMinutesRead(0)).toBe("0 minutes read");
    expect(formatMinutesRead(20)).toBe("<1 minute read");
    expect(formatMinutesRead(60)).toBe("1 minute read");
    expect(formatMinutesRead(150)).toBe("3 minutes read");
    expect(formatMinutesRead(90_000)).toBe("1,500 minutes read");
  });
});
