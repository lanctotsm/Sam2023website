import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";
import { CONTACT_FORM_CLOSED_MESSAGE } from "@/lib/contact-form-guard";
import { resetRateLimits } from "@/lib/rate-limit";

vi.mock("@/services/contact-messages", () => ({
    acceptContactSubmission: vi.fn(),
    getContactFormAvailability: vi.fn()
}));

vi.mock("@/lib/contact-mail", () => ({
    loadContactMailConfig: vi.fn(async () => null),
    sendContactMail: vi.fn()
}));

const { acceptContactSubmission, getContactFormAvailability } = await import("@/services/contact-messages");
const { loadContactMailConfig, sendContactMail } = await import("@/lib/contact-mail");

const message = {
    name: "Ada Lovelace",
    email: "ada@example.com",
    message: "Hello from the form."
};

function post(body: unknown, address = "203.0.113.10") {
    return new Request("http://localhost:3000/api/contact", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": address
        },
        body: JSON.stringify(body)
    });
}

function get(address = "203.0.113.10") {
    return new Request("http://localhost:3000/api/contact", {
        method: "GET",
        headers: { "x-forwarded-for": address }
    });
}

describe("GET /api/contact", () => {
    beforeEach(() => {
        resetRateLimits();
        vi.mocked(getContactFormAvailability).mockReset();
        vi.mocked(getContactFormAvailability).mockReturnValue({ available: true, disabledUntil: null });
    });

    it("reports that the form is open", async () => {
        const res = await GET(get());
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ available: true });
        expect(res.headers.get("Cache-Control")).toBe("no-store");
    });

    it("reports that the form is closed without a reopen time", async () => {
        vi.mocked(getContactFormAvailability).mockReturnValue({
            available: false,
            disabledUntil: "2026-12-22T15:00:00.000Z"
        });
        const res = await GET(get("203.0.113.20"));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ available: false });
    });
});

describe("POST /api/contact", () => {
    beforeEach(() => {
        resetRateLimits();
        vi.mocked(acceptContactSubmission).mockReset();
        vi.mocked(acceptContactSubmission).mockReturnValue({ status: "accepted", id: 1 });
        vi.mocked(getContactFormAvailability).mockReset();
        vi.mocked(getContactFormAvailability).mockReturnValue({ available: true, disabledUntil: null });
        vi.mocked(loadContactMailConfig).mockReset();
        vi.mocked(loadContactMailConfig).mockResolvedValue(null);
        vi.mocked(sendContactMail).mockReset();
        vi.mocked(sendContactMail).mockResolvedValue(undefined);
    });

    it("stores a message and does not mention a recipient", async () => {
        const res = await POST(post(message));
        expect(res.status).toBe(200);
        const text = await res.text();
        expect(JSON.parse(text)).toEqual({ ok: true });
        expect(text).not.toContain("@");
        expect(acceptContactSubmission).toHaveBeenCalledWith(message);
        expect(sendContactMail).not.toHaveBeenCalled();
    });

    it("still returns success when notification mail fails", async () => {
        vi.mocked(loadContactMailConfig).mockResolvedValue({
            to: "inbox@example.com",
            from: "site@example.com",
            region: "us-east-1"
        });
        vi.mocked(sendContactMail).mockRejectedValue(new Error("ses down"));
        const res = await POST(post(message, "203.0.113.11"));
        expect(res.status).toBe(200);
        const text = await res.text();
        expect(text).not.toContain("inbox@example.com");
        expect(acceptContactSubmission).toHaveBeenCalled();
    });

    it("does not store a honeypot submission", async () => {
        const res = await POST(post({ ...message, hp_token: "bot" }, "203.0.113.12"));
        expect(res.status).toBe(200);
        expect(acceptContactSubmission).not.toHaveBeenCalled();
    });

    it("rejects a body larger than 16KB before storing it", async () => {
        const res = await POST(
            new Request("http://localhost:3000/api/contact", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-forwarded-for": "203.0.113.16",
                    "content-length": String(20 * 1024)
                },
                body: JSON.stringify({ ...message, message: "x".repeat(20 * 1024) })
            })
        );
        expect(res.status).toBe(413);
        expect(acceptContactSubmission).not.toHaveBeenCalled();
    });

    it("returns 400 for an empty message", async () => {
        const res = await POST(post({ ...message, message: "" }, "203.0.113.13"));
        expect(res.status).toBe(400);
        expect(acceptContactSubmission).not.toHaveBeenCalled();
    });

    it("returns 429 after the per-address limit", async () => {
        const address = "203.0.113.14";
        for (let i = 0; i < 5; i += 1) {
            const res = await POST(post(message, address));
            expect(res.status).toBe(200);
        }
        const blocked = await POST(post(message, address));
        expect(blocked.status).toBe(429);
    });

    it("returns 500 when the message cannot be stored", async () => {
        vi.mocked(acceptContactSubmission).mockImplementation(() => {
            throw new Error("db down");
        });
        const res = await POST(post(message, "203.0.113.15"));
        expect(res.status).toBe(500);
        expect(sendContactMail).not.toHaveBeenCalled();
    });

    it("returns 503 when the form is already closed for the day", async () => {
        vi.mocked(getContactFormAvailability).mockReturnValue({
            available: false,
            disabledUntil: "2026-12-22T15:00:00.000Z"
        });
        const res = await POST(post(message, "203.0.113.17"));
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({ error: CONTACT_FORM_CLOSED_MESSAGE });
        expect(acceptContactSubmission).not.toHaveBeenCalled();
        expect(sendContactMail).not.toHaveBeenCalled();
    });

    it("returns 503 when accepting the message trips the hourly cap", async () => {
        vi.mocked(acceptContactSubmission).mockReturnValue({
            status: "closed",
            disabledUntil: "2026-12-22T15:00:00.000Z"
        });
        const res = await POST(post(message, "203.0.113.18"));
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({ error: CONTACT_FORM_CLOSED_MESSAGE });
        expect(sendContactMail).not.toHaveBeenCalled();
    });
});
