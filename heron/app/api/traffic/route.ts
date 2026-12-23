import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-utils";
import { BoundedBodyError, readBoundedJson } from "@/lib/bounded-json";
import { rateLimit } from "@/lib/rate-limit";
import { clientAddress, requestUsesHttps } from "@/lib/request-guards";
import {
  TRAFFIC_VISITOR_COOKIE,
  isBotUserAgent,
  isTrafficVisitorId,
  normalizeReferrerHost,
  normalizeTrafficPath,
  readTrafficVisitorCookie
} from "@/lib/traffic";
import { lookupTrafficCountry } from "@/lib/traffic-geo";
import { lookupTrafficState } from "@/lib/traffic-us-state";
import { recordTrafficHit } from "@/services/traffic";

const MAX_BODY_BYTES = 1024;
const WINDOW_MS = 60_000;
const LIMIT = 60;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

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
  const bodyVisitorId =
    body && typeof body === "object" && "visitorId" in body ? (body as { visitorId: unknown }).visitorId : null;
  const cookieVisitorId = readTrafficVisitorCookie(request.headers.get("cookie"));
  const visitorId =
    cookieVisitorId ??
    (typeof bodyVisitorId === "string" && isTrafficVisitorId(bodyVisitorId) ? bodyVisitorId : null);

  try {
    const address = clientAddress(request);
    const country = lookupTrafficCountry(address);
    const recorded = recordTrafficHit({
      path: rawPath,
      address,
      userAgent,
      country,
      state: lookupTrafficState(address, country),
      visitorId,
      referrerHost: normalizeReferrerHost(referrer, request.headers.get("host"))
    });

    const response = new NextResponse(null, { status: 204 });
    response.cookies.set(TRAFFIC_VISITOR_COOKIE, recorded.visitorId, {
      httpOnly: true,
      sameSite: "lax",
      secure: requestUsesHttps({
        method: request.method,
        url: request.url,
        headers: request.headers
      }),
      path: "/",
      maxAge: COOKIE_MAX_AGE
    });
    return response;
  } catch {
    console.error("Failed to record traffic.");
    return errorResponse("Something went wrong.", 500);
  }
}
