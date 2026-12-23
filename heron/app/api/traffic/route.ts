import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-utils";
import { BoundedBodyError, readBoundedJson } from "@/lib/bounded-json";
import { rateLimit } from "@/lib/rate-limit";
import { clientAddress, requestUsesHttps } from "@/lib/request-guards";
import {
  TRAFFIC_VISITOR_COOKIE,
  isBotUserAgent,
  normalizeReferrerHost,
  normalizeTrafficPath
} from "@/lib/traffic";
import { lookupTrafficCountry } from "@/lib/traffic-geo";
import { lookupTrafficState } from "@/lib/traffic-us-state";
import { recordTrafficHit } from "@/services/traffic";

const MAX_BODY_BYTES = 1024;
const WINDOW_MS = 60_000;
const LIMIT = 60;

function expireVisitorCookie(response: NextResponse, request: Request) {
  response.cookies.set(TRAFFIC_VISITOR_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: requestUsesHttps({
      method: request.method,
      url: request.url,
      headers: request.headers
    }),
    path: "/",
    maxAge: 0
  });
}

function trafficField(body: unknown, key: "path" | "referrer"): unknown {
  if (!body || typeof body !== "object" || !(key in body)) {
    return null;
  }
  return (body as Record<string, unknown>)[key];
}

async function readTrafficBody(request: Request): Promise<{ body: unknown } | NextResponse> {
  try {
    return { body: await readBoundedJson(request, MAX_BODY_BYTES) };
  } catch (err) {
    if (err instanceof BoundedBodyError && err.message === "Request is too large.") {
      return errorResponse(err.message, 413);
    }
    return errorResponse("Invalid request.", 400);
  }
}

export async function POST(request: Request) {
  if (!rateLimit(`traffic:${clientAddress(request)}`, LIMIT, WINDOW_MS)) {
    return errorResponse("Too many requests.", 429);
  }

  const userAgent = request.headers.get("user-agent");
  if (isBotUserAgent(userAgent)) {
    return new NextResponse(null, { status: 204 });
  }

  const parsed = await readTrafficBody(request);
  if (parsed instanceof NextResponse) {
    return parsed;
  }

  const rawPath = trafficField(parsed.body, "path");
  const path = normalizeTrafficPath(rawPath);
  if (!path || typeof rawPath !== "string") {
    return new NextResponse(null, { status: 204 });
  }

  const referrer = trafficField(parsed.body, "referrer");

  try {
    const address = clientAddress(request);
    const country = lookupTrafficCountry(address);
    recordTrafficHit({
      path: rawPath,
      address,
      userAgent,
      country,
      state: lookupTrafficState(address, country),
      referrerHost: normalizeReferrerHost(referrer, request.headers.get("host"))
    });

    const response = new NextResponse(null, { status: 204 });
    expireVisitorCookie(response, request);
    return response;
  } catch {
    console.error("Failed to record traffic.");
    return errorResponse("Something went wrong.", 500);
  }
}
