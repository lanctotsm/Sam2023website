import ip3country from "ip3country";

export const TRAFFIC_LOCAL_COUNTRY = "LO";
export const TRAFFIC_UNKNOWN_COUNTRY = "XX";
export const TRAFFIC_OTHER_COUNTRY = "ZZ";
export const TRAFFIC_COUNTRY_LIMIT_PER_DAY = 40;
export const TRAFFIC_COUNTRY_PATH_LIMIT_PER_DAY = 80;

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

let lookupReady = false;

function ensureLookup(): void {
  if (lookupReady) {
    return;
  }
  ip3country.init();
  lookupReady = true;
}

export function trafficIpv4FromAddress(address: string): string | null {
  const trimmed = address.trim().replace(/^\[|\]$/g, "");
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(trimmed)) {
    return trimmed;
  }

  const mapped = trimmed.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  return mapped?.[1] ?? null;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 169 && b === 254)
  );
}

export function normalizeTrafficCountry(raw: string | null | undefined): string {
  const code = (raw || "").trim().toUpperCase();
  if (code === TRAFFIC_LOCAL_COUNTRY || code === TRAFFIC_UNKNOWN_COUNTRY || code === TRAFFIC_OTHER_COUNTRY) {
    return code;
  }
  return /^[A-Z]{2}$/.test(code) ? code : TRAFFIC_UNKNOWN_COUNTRY;
}

/** Resolve a country from the request address. The address itself is not stored. */
export function lookupTrafficCountry(address: string): string {
  const ipv4 = trafficIpv4FromAddress(address);
  if (!ipv4) {
    const compact = address.trim().toLowerCase();
    if (compact === "::1" || compact === "unknown" || compact.startsWith("fe80:") || compact.startsWith("fc") || compact.startsWith("fd")) {
      return TRAFFIC_LOCAL_COUNTRY;
    }
    return TRAFFIC_UNKNOWN_COUNTRY;
  }

  if (isPrivateIpv4(ipv4)) {
    return TRAFFIC_LOCAL_COUNTRY;
  }

  try {
    ensureLookup();
    return normalizeTrafficCountry(ip3country.lookupStr(ipv4));
  } catch {
    return TRAFFIC_UNKNOWN_COUNTRY;
  }
}

export function trafficCountryName(code: string): string {
  if (code === TRAFFIC_LOCAL_COUNTRY) {
    return "Local network";
  }
  if (code === TRAFFIC_UNKNOWN_COUNTRY) {
    return "Unknown";
  }
  if (code === TRAFFIC_OTHER_COUNTRY) {
    return "Other countries";
  }
  return regionNames.of(code) || code;
}

export function trafficCountryFlag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code) || code === TRAFFIC_LOCAL_COUNTRY || code === TRAFFIC_UNKNOWN_COUNTRY || code === TRAFFIC_OTHER_COUNTRY) {
    return "";
  }
  return String.fromCodePoint(...[...code].map((char) => 127397 + char.charCodeAt(0)));
}
