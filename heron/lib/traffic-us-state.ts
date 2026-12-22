import fs from "node:fs";
import path from "node:path";
import { lookupTrafficCountry, trafficIpv4FromAddress } from "@/lib/traffic-geo";
import {
  TRAFFIC_UNKNOWN_STATE,
  normalizeTrafficState
} from "@/lib/traffic-us-state-labels";

export {
  TRAFFIC_UNKNOWN_STATE,
  normalizeTrafficState,
  trafficStateName
} from "@/lib/traffic-us-state-labels";

export const TRAFFIC_STATE_LIMIT_PER_DAY = 60;
export const TRAFFIC_STATE_PATH_LIMIT_PER_DAY = 80;

const RECORD_SIZE = 10;
const HEADER_SIZE = 8;

type StateDatabase = {
  starts: Uint32Array;
  ends: Uint32Array;
  codes: string[];
};

let cached: StateDatabase | null | undefined;

function readDatabaseFile(): Buffer {
  const override = process.env.TRAFFIC_US_STATE_DB;
  if (override) {
    return fs.readFileSync(/* turbopackIgnore: true */ override);
  }
  // Keep this path statically scoped so Next traces geo/ instead of the whole project.
  return fs.readFileSync(path.join(process.cwd(), "geo", "us-ipv4-states.bin"));
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return null;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function loadDatabase(): StateDatabase | null {
  if (cached !== undefined) {
    return cached;
  }

  try {
    const buffer = readDatabaseFile();
    if (buffer.length < HEADER_SIZE || buffer.toString("ascii", 0, 4) !== "HUS1") {
      cached = null;
      return cached;
    }
    const count = buffer.readUInt32LE(4);
    if (buffer.length !== HEADER_SIZE + count * RECORD_SIZE) {
      cached = null;
      return cached;
    }
    const starts = new Uint32Array(count);
    const ends = new Uint32Array(count);
    const codes: string[] = new Array(count);
    for (let i = 0; i < count; i += 1) {
      const offset = HEADER_SIZE + i * RECORD_SIZE;
      starts[i] = buffer.readUInt32LE(offset);
      ends[i] = buffer.readUInt32LE(offset + 4);
      codes[i] = buffer.toString("ascii", offset + 8, offset + 10);
    }
    cached = { starts, ends, codes };
    return cached;
  } catch {
    cached = null;
    return cached;
  }
}

/** Resolve a U.S. state from a public IPv4 address. The address itself is not stored. */
export function lookupTrafficUsState(ipv4: string): string {
  const numeric = ipv4ToInt(ipv4);
  const database = loadDatabase();
  if (numeric == null || !database) {
    return TRAFFIC_UNKNOWN_STATE;
  }

  let low = 0;
  let high = database.starts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (numeric < database.starts[mid]) {
      high = mid - 1;
    } else if (numeric > database.ends[mid]) {
      low = mid + 1;
    } else {
      return normalizeTrafficState(database.codes[mid]) ?? TRAFFIC_UNKNOWN_STATE;
    }
  }
  return TRAFFIC_UNKNOWN_STATE;
}

/** Resolve a U.S. state when the country lookup is US. Other countries stay null. */
export function lookupTrafficState(address: string, country = lookupTrafficCountry(address)): string | null {
  if (country !== "US") {
    return null;
  }
  const ipv4 = trafficIpv4FromAddress(address);
  if (!ipv4) {
    return TRAFFIC_UNKNOWN_STATE;
  }
  return lookupTrafficUsState(ipv4);
}

/** Test helper so a missing or replaced database is not cached across cases. */
export function resetTrafficUsStateCache(): void {
  cached = undefined;
}
