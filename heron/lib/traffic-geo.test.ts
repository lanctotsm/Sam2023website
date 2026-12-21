import { describe, expect, it } from "vitest";
import {
  lookupTrafficCountry,
  normalizeTrafficCountry,
  trafficCountryFlag,
  trafficCountryName
} from "./traffic-geo";

describe("lookupTrafficCountry", () => {
  it("maps public IPv4 addresses to a country and keeps the address out of the result", () => {
    expect(lookupTrafficCountry("8.8.8.8")).toBe("US");
    expect(lookupTrafficCountry("114.114.114.114")).toBe("CN");
    expect(lookupTrafficCountry("::ffff:8.8.8.8")).toBe("US");
  });

  it("labels local and unknown addresses without inventing a country", () => {
    expect(lookupTrafficCountry("127.0.0.1")).toBe("LO");
    expect(lookupTrafficCountry("192.168.1.20")).toBe("LO");
    expect(lookupTrafficCountry("::1")).toBe("LO");
    expect(lookupTrafficCountry("203.0.113.10")).toBe("XX");
  });
});

describe("country labels", () => {
  it("normalizes codes and names them for the admin page", () => {
    expect(normalizeTrafficCountry("cn")).toBe("CN");
    expect(normalizeTrafficCountry("China")).toBe("XX");
    expect(trafficCountryName("CN")).toBe("China");
    expect(trafficCountryName("LO")).toBe("Local network");
    expect(trafficCountryFlag("CN")).toBe("🇨🇳");
    expect(trafficCountryFlag("XX")).toBe("");
  });
});
