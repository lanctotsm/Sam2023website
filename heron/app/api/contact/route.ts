import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-utils";
import { BoundedBodyError, readBoundedJson } from "@/lib/bounded-json";
import { CONTACT_FORM_CLOSED_MESSAGE } from "@/lib/contact-form-guard";
import { loadContactMailConfig, sendContactMail } from "@/lib/contact-mail";
import { parseContactSubmission } from "@/lib/contact-submission";
import { rateLimit } from "@/lib/rate-limit";
import { clientAddress } from "@/lib/request-guards";
import { acceptContactSubmission, getContactFormAvailability } from "@/services/contact-messages";

const MAX_BODY_BYTES = 16 * 1024;

const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 5;
const STATUS_WINDOW_MS = 60 * 1000;
const STATUS_LIMIT = 60;

function closedResponse() {
    return errorResponse(CONTACT_FORM_CLOSED_MESSAGE, 503);
}

export async function GET(request: Request) {
    if (!rateLimit(`contact-status:${clientAddress(request)}`, STATUS_LIMIT, STATUS_WINDOW_MS)) {
        return errorResponse("Please wait a few minutes and try again.", 429);
    }

    const availability = getContactFormAvailability();
    return NextResponse.json(
        { available: availability.available },
        { headers: { "Cache-Control": "no-store" } }
    );
}

export async function POST(request: Request) {
    if (!rateLimit(`contact:${clientAddress(request)}`, LIMIT, WINDOW_MS)) {
        return errorResponse("Please wait a few minutes and try again.", 429);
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

    const parsed = parseContactSubmission(body);
    if (parsed.status === "invalid") {
        return errorResponse(parsed.error, 400);
    }
    if (parsed.status === "ignored") {
        return NextResponse.json({ ok: true });
    }

    if (!getContactFormAvailability().available) {
        return closedResponse();
    }

    let accepted: ReturnType<typeof acceptContactSubmission>;
    try {
        accepted = acceptContactSubmission(parsed.value);
    } catch {
        console.error("Failed to store contact message.");
        return errorResponse("Something went wrong. Please try again.", 500);
    }

    if (accepted.status === "closed") {
        return closedResponse();
    }

    const mail = await loadContactMailConfig();
    if (mail) {
        try {
            await sendContactMail(parsed.value, mail);
        } catch {
            console.error("Contact email could not be sent.");
        }
    }

    return NextResponse.json({ ok: true });
}
