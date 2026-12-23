import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-utils";
import { BoundedBodyError, readBoundedJson } from "@/lib/bounded-json";
import { rateLimit } from "@/lib/rate-limit";
import { clientAddress } from "@/lib/request-guards";
import { isBotUserAgent } from "@/lib/traffic";
import { recordImageView, recordPostReadTime } from "@/services/content-metrics";

const MAX_BODY_BYTES = 256;
const WINDOW_MS = 60_000;
const LIMIT = 90;

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export async function POST(request: Request) {
  if (!rateLimit(`content-metrics:${clientAddress(request)}`, LIMIT, WINDOW_MS)) {
    return errorResponse("Too many requests.", 429);
  }

  if (isBotUserAgent(request.headers.get("user-agent"))) {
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

  const event = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;

  try {
    if (event.type === "image_view" && isPositiveInteger(event.imageId)) {
      recordImageView(event.imageId);
    } else if (
      event.type === "post_read" &&
      isPositiveInteger(event.postId) &&
      isPositiveInteger(event.seconds)
    ) {
      recordPostReadTime(event.postId, event.seconds);
    } else {
      return errorResponse("Invalid request.", 400);
    }
    return new NextResponse(null, { status: 204 });
  } catch {
    console.error("Failed to record content metrics.");
    return errorResponse("Something went wrong.", 500);
  }
}
