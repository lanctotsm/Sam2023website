import { describe, expect, it } from "vitest";
import { lookupTrafficCountry } from "./traffic-geo";
import {
  lookupTrafficState,
  lookupTrafficUsState,
  normalizeTrafficState,
  trafficStateName
} from "./traffic-us-state";

describe("lookupTrafficUsState", () => {
  it("maps public U.S. IPv4 addresses to a state and keeps the address out of the result", () => {
    expect(lookupTrafficUsState("8.8.8.8")).toBe("CA");
    expect(lookupTrafficUsState("1.32.233.1")).toBe("VA");
    expect(lookupTrafficState("8.8.8.8")).toBe("CA");
    expect(lookupTrafficState("::ffff:8.8.8.8")).toBe("CA");
  });

  it("leaves non-U.S. and local addresses without a state", () => {
    expect(lookupTrafficCountry("114.114.114.114")).toBe("CN");
    expect(lookupTrafficState("114.114.114.114")).toBeNull();
    expect(lookupTrafficState("127.0.0.1")).toBeNull();
    expect(lookupTrafficState("203.0.113.10")).toBeNull();
    expect(lookupTrafficUsState("203.0.113.10")).toBe("XX");
  });
});

describe("state labels", () => {
  it("normalizes codes and names them for the admin page", () => {
    expect(normalizeTrafficState("md")).toBe("MD");
    expect(normalizeTrafficState("Maryland")).toBe("XX");
    expect(normalizeTrafficState(null)).toBeNull();
    expect(trafficStateName("MD")).toBe("Maryland");
    expect(trafficStateName("DC")).toBe("District of Columbia");
    expect(trafficStateName("XX")).toBe("Unknown state");
  });
});
