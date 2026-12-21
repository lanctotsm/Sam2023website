import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-utils";
import { BoundedBodyError, readBoundedJson } from "@/lib/bounded-json";
import { rateLimit } from "@/lib/rate-limit";
import { clientAddress } from "@/lib/request-guards";
import {
  TRAFFIC_VISITOR_COOKIE,
  isBotUserAgent,
  normalizeReferrerHost,
  normalizeTrafficPath,
  readTrafficVisitorCookie
} from "@/lib/traffic";
import { lookupTrafficCountry } from "@/lib/traffic-geo";
import { recordTrafficHit } from "@/services/traffic";

const MAX_BODY_BYTES = 1024;
const WINDOW_MS = 60_000;
const LIMIT = 60;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function requestIsHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() === "https";
  }
  return new URL(request.url).protocol === "https:";
}

export async function POST(request: Request) {
  if (!rateLimit(`traffic:${clientAddress(request)}`, LIMIT, WINDOW_MS)) {
    return errorResponse("Too many requests.", 429);
  }

  const userAgent = request.headers.get("user-agent");
  if (isBotUserAgent(userAgent)) {
    return new NextResponse(null, { status: 204 });
  }

  let body: unknown;
  try {
    body = await readBoundedJson(request, MAX_BODY_BYTES);
  } catch (err) {
    if (err instanceof BoundedBodyError && err.message === "Request is too large.") {
      return errorResponse(err.message, 413);
    }
    return errorResponse("Invalid request.", 400);
  }

  const rawPath = body && typeof body === "object" && "path" in body ? (body as { path: unknown }).path : null;
  const path = normalizeTrafficPath(rawPath);
  if (!path || typeof rawPath !== "string") {
    return new NextResponse(null, { status: 204 });
  }

  const referrer =
    body && typeof body === "object" && "referrer" in body ? (body as { referrer: unknown }).referrer : null;

  try {
    const address = clientAddress(request);
    const recorded = recordTrafficHit({
      path: rawPath,
      address,
      userAgent,
      country: lookupTrafficCountry(address),
      visitorId: readTrafficVisitorCookie(request.headers.get("cookie")),
      referrerHost: normalizeReferrerHost(referrer, request.headers.get("host"))
    });

    const response = new NextResponse(null, { status: 204 });
    response.cookies.set(TRAFFIC_VISITOR_COOKIE, recorded.visitorId, {
      httpOnly: true,
      sameSite: "lax",
      secure: requestIsHttps(request),
      path: "/",
      maxAge: COOKIE_MAX_AGE
    });
    return response;
  } catch {
    console.error("Failed to record traffic.");
    return errorResponse("Something went wrong.", 500);
  }
}
