#!/usr/bin/env node
/**
 * Rebuild heron/geo/us-ipv4-states.bin from the DB-IP City Lite CSV.
 *
 * Usage:
 *   node scripts/build-us-state-db.mjs
 *   node scripts/build-us-state-db.mjs --csv /tmp/dbip-city-lite-2026-12.csv.gz
 *
 * The CSV is downloaded from DB-IP when --csv is omitted. No account is required.
 * Data is CC BY 4.0: https://db-ip.com/db/lite.php
 */
import { createGunzip } from "node:zlib";
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";

const STATE_CODES = {
  Alabama: "AL",
  Alaska: "AK",
  Arizona: "AZ",
  Arkansas: "AR",
  California: "CA",
  Colorado: "CO",
  Connecticut: "CT",
  Delaware: "DE",
  "District of Columbia": "DC",
  Florida: "FL",
  Georgia: "GA",
  Hawaii: "HI",
  Idaho: "ID",
  Illinois: "IL",
  Indiana: "IN",
  Iowa: "IA",
  Kansas: "KS",
  Kentucky: "KY",
  Louisiana: "LA",
  Maine: "ME",
  Maryland: "MD",
  Massachusetts: "MA",
  Michigan: "MI",
  Minnesota: "MN",
  Mississippi: "MS",
  Missouri: "MO",
  Montana: "MT",
  Nebraska: "NE",
  Nevada: "NV",
  "New Hampshire": "NH",
  "New Jersey": "NJ",
  "New Mexico": "NM",
  "New York": "NY",
  "North Carolina": "NC",
  "North Dakota": "ND",
  Ohio: "OH",
  Oklahoma: "OK",
  Oregon: "OR",
  Pennsylvania: "PA",
  "Rhode Island": "RI",
  "South Carolina": "SC",
  "South Dakota": "SD",
  Tennessee: "TN",
  Texas: "TX",
  Utah: "UT",
  Vermont: "VT",
  Virginia: "VA",
  Washington: "WA",
  "West Virginia": "WV",
  Wisconsin: "WI",
  Wyoming: "WY"
};

const here = path.dirname(fileURLToPath(import.meta.url));
const outFile = path.join(here, "..", "geo", "us-ipv4-states.bin");

function csvMonth(now = new Date()) {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function parseCsvLine(line) {
  const fields = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      fields.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  fields.push(current);
  return fields;
}

function ipv4ToInt(value) {
  const parts = value.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return null;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

async function downloadCsv(target) {
  const url = `https://download.db-ip.com/free/dbip-city-lite-${csvMonth()}.csv.gz`;
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download ${url}: ${response.status}`);
  }
  await mkdir(path.dirname(target), { recursive: true });
  await pipeline(Readable.fromWeb(response.body), createWriteStream(target));
}

async function readRanges(csvPath) {
  const input = csvPath.endsWith(".gz")
    ? createInterface({ input: (await import("node:fs")).createReadStream(csvPath).pipe(createGunzip()) })
    : createInterface({ input: (await import("node:fs")).createReadStream(csvPath) });

  const ranges = [];
  const unknown = new Set();
  for await (const line of input) {
    if (!line) {
      continue;
    }
    const fields = parseCsvLine(line);
    if (fields.length < 5 || fields[3] !== "US" || fields[0].includes(":")) {
      continue;
    }
    const start = ipv4ToInt(fields[0]);
    const end = ipv4ToInt(fields[1]);
    const code = STATE_CODES[fields[4]];
    if (start == null || end == null) {
      continue;
    }
    if (!code) {
      unknown.add(fields[4] || "(empty)");
      continue;
    }
    ranges.push({ start, end, code });
  }
  if (unknown.size > 0) {
    throw new Error(`Unmapped U.S. region names: ${[...unknown].join(", ")}`);
  }
  ranges.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged = [];
  for (const range of ranges) {
    const previous = merged[merged.length - 1];
    if (previous && previous.code === range.code && range.start <= previous.end + 1) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

function encodeDatabase(ranges) {
  const buffer = Buffer.alloc(8 + ranges.length * 10);
  buffer.write("HUS1", 0, "ascii");
  buffer.writeUInt32LE(ranges.length, 4);
  ranges.forEach((range, index) => {
    const offset = 8 + index * 10;
    buffer.writeUInt32LE(range.start, offset);
    buffer.writeUInt32LE(range.end, offset + 4);
    buffer.write(range.code, offset + 8, "ascii");
  });
  return buffer;
}

async function main() {
  const csvFlag = process.argv.indexOf("--csv");
  const csvPath =
    csvFlag >= 0
      ? process.argv[csvFlag + 1]
      : path.join("/tmp", `dbip-city-lite-${csvMonth()}.csv.gz`);
  if (!csvPath) {
    throw new Error("Missing --csv path.");
  }
  if (csvFlag < 0 && !existsSync(csvPath)) {
    console.log(`Downloading ${csvPath}`);
    await downloadCsv(csvPath);
  }
  const ranges = await readRanges(csvPath);
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, encodeDatabase(ranges));
  console.log(`Wrote ${ranges.length} U.S. IPv4 ranges to ${outFile}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
