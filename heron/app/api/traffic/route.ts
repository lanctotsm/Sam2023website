import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-utils";
import { BoundedBodyError, readBoundedJson } from "@/lib/bounded-json";
import { rateLimit } from "@/lib/rate-limit";
import { clientAddress } from "@/lib/request-guards";
import { isBotUserAgent, normalizeTrafficPath } from "@/lib/traffic";
import { lookupTrafficCountry } from "@/lib/traffic-geo";
import { recordTrafficHit } from "@/services/traffic";

const MAX_BODY_BYTES = 512;
const WINDOW_MS = 60_000;
const LIMIT = 60;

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

  const path = normalizeTrafficPath(
    body && typeof body === "object" && "path" in body ? (body as { path: unknown }).path : null
  );
  if (!path) {
    return new NextResponse(null, { status: 204 });
  }

  try {
    const address = clientAddress(request);
    recordTrafficHit({
      path,
      address,
      userAgent,
      country: lookupTrafficCountry(address)
    });
  } catch {
    console.error("Failed to record traffic.");
    return errorResponse("Something went wrong.", 500);
  }

  return new NextResponse(null, { status: 204 });
}
