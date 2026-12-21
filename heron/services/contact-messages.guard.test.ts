import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTACT_HOURLY_LIMIT } from "@/lib/contact-form-guard";

const tempDirs: string[] = [];
const originalDbPath = process.env.CMS_DB_PATH;

afterEach(() => {
    process.env.CMS_DB_PATH = originalDbPath;
    vi.resetModules();
    for (const dir of tempDirs.splice(0)) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

async function loadGuard() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-contact-guard-"));
    tempDirs.push(dir);
    process.env.CMS_DB_PATH = path.join(dir, "cms.db");
    vi.resetModules();
    const contact = await import("./contact-messages");
    const { getRawDb } = await import("@/lib/db");
    return { contact, sqlite: getRawDb() };
}

const message = {
    name: "Ada Lovelace",
    email: "ada@example.com",
    message: "Hello from the form."
};

describe("acceptContactSubmission", () => {
    it("stores messages under the hourly cap and stays open", async () => {
        const { contact, sqlite } = await loadGuard();
        const now = new Date("2026-12-21T15:00:00.000Z");

        for (let i = 0; i < CONTACT_HOURLY_LIMIT - 1; i += 1) {
            const result = contact.acceptContactSubmission(message, new Date(now.getTime() + i * 1000));
            expect(result.status).toBe("accepted");
        }

        expect(contact.getContactFormAvailability(now)).toEqual({ available: true, disabledUntil: null });
        const count = sqlite.prepare("SELECT COUNT(*) AS n FROM contact_messages").get() as { n: number };
        expect(count.n).toBe(CONTACT_HOURLY_LIMIT - 1);
        sqlite.close();
    });

    it("closes the form for a day after the tenth message in an hour", async () => {
        const { contact, sqlite } = await loadGuard();
        const start = new Date("2026-12-21T15:00:00.000Z");

        for (let i = 0; i < CONTACT_HOURLY_LIMIT; i += 1) {
            const result = contact.acceptContactSubmission(message, new Date(start.getTime() + i * 1000));
            expect(result.status).toBe("accepted");
        }

        const closedAt = new Date(start.getTime() + CONTACT_HOURLY_LIMIT * 1000);
        expect(contact.getContactFormAvailability(closedAt)).toEqual({
            available: false,
            disabledUntil: "2026-12-22T15:00:09.000Z"
        });

        const blocked = contact.acceptContactSubmission(message, closedAt);
        expect(blocked).toEqual({
            status: "closed",
            disabledUntil: "2026-12-22T15:00:09.000Z"
        });

        const count = sqlite.prepare("SELECT COUNT(*) AS n FROM contact_messages").get() as { n: number };
        expect(count.n).toBe(CONTACT_HOURLY_LIMIT);

        const later = new Date("2026-12-22T15:00:09.000Z");
        expect(contact.getContactFormAvailability(later)).toEqual({ available: true, disabledUntil: null });
        expect(contact.acceptContactSubmission(message, later).status).toBe("accepted");
        sqlite.close();
    });

    it("trips the breaker when an hour already has ten stored messages", async () => {
        const { contact, sqlite } = await loadGuard();
        const now = new Date("2026-12-21T16:00:00.000Z");
        const insert = sqlite.prepare(
            "INSERT INTO contact_messages (name, email, message, created_at) VALUES (?, ?, ?, ?)"
        );
        for (let i = 0; i < CONTACT_HOURLY_LIMIT; i += 1) {
            insert.run(message.name, message.email, message.message, new Date(now.getTime() - i * 1000).toISOString());
        }

        const result = contact.acceptContactSubmission(message, now);
        expect(result).toEqual({
            status: "closed",
            disabledUntil: "2026-12-22T16:00:00.000Z"
        });
        expect(contact.getContactFormAvailability(now).available).toBe(false);
        sqlite.close();
    });

    it("does not count messages older than an hour toward the cap", async () => {
        const { contact, sqlite } = await loadGuard();
        const now = new Date("2026-12-21T16:00:00.000Z");
        sqlite
            .prepare("INSERT INTO contact_messages (name, email, message, created_at) VALUES (?, ?, ?, ?)")
            .run(message.name, message.email, message.message, "2026-12-21T14:59:59.000Z");

        for (let i = 0; i < CONTACT_HOURLY_LIMIT - 1; i += 1) {
            expect(contact.acceptContactSubmission(message, now).status).toBe("accepted");
        }
        expect(contact.getContactFormAvailability(now).available).toBe(true);
        sqlite.close();
    });
});
