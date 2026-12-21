import { desc, eq } from "drizzle-orm";
import { getDb, getRawDb } from "@/lib/db";
import { contactMessages } from "@/lib/db/schema";
import type { ContactSubmission } from "@/lib/contact-submission";
import {
    CONTACT_FORM_DISABLED_UNTIL_SETTING,
    CONTACT_HOURLY_LIMIT,
    contactFormDisabledUntilIso,
    contactHourAgoIso,
    isContactFormDisabledUntil
} from "@/lib/contact-form-guard";

export type ContactFormAvailability = {
    available: boolean;
    disabledUntil: string | null;
};

export type AcceptContactResult =
    | { status: "accepted"; id: number }
    | { status: "closed"; disabledUntil: string };

type SettingRow = { value: string };
type CountRow = { n: number };
type InsertRow = { id: number };

function readDisabledUntil(sqlite: ReturnType<typeof getRawDb>): string | null {
    const row = sqlite
        .prepare("SELECT value FROM settings WHERE key = ?")
        .get(CONTACT_FORM_DISABLED_UNTIL_SETTING) as SettingRow | undefined;
    return row?.value ?? null;
}

function writeDisabledUntil(sqlite: ReturnType<typeof getRawDb>, value: string): void {
    sqlite
        .prepare(
            `INSERT INTO settings (key, value, updated_at)
             VALUES (?, ?, CURRENT_TIMESTAMP)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
        )
        .run(CONTACT_FORM_DISABLED_UNTIL_SETTING, value);
}

function countMessagesSince(sqlite: ReturnType<typeof getRawDb>, sinceIso: string): number {
    const row = sqlite
        .prepare("SELECT COUNT(*) AS n FROM contact_messages WHERE created_at >= ?")
        .get(sinceIso) as CountRow;
    return Number(row?.n ?? 0);
}

function availabilityFrom(disabledUntil: string | null, now: Date): ContactFormAvailability {
    if (isContactFormDisabledUntil(disabledUntil, now) && disabledUntil) {
        return { available: false, disabledUntil };
    }
    return { available: true, disabledUntil: null };
}

export function getContactFormAvailability(now = new Date()): ContactFormAvailability {
    getDb();
    return availabilityFrom(readDisabledUntil(getRawDb()), now);
}

/**
 * Stores a message unless the public form is already closed, or this hour has
 * already reached the site-wide cap. Crossing the cap closes the form for a day.
 */
export function acceptContactSubmission(
    message: ContactSubmission,
    now = new Date()
): AcceptContactResult {
    getDb();
    const sqlite = getRawDb();
    const createdAt = now.toISOString();
    const hourAgo = contactHourAgoIso(now);

    const run = sqlite.transaction(() => {
        const currentUntil = readDisabledUntil(sqlite);
        if (isContactFormDisabledUntil(currentUntil, now) && currentUntil) {
            return { status: "closed" as const, disabledUntil: currentUntil };
        }

        const hourlyCount = countMessagesSince(sqlite, hourAgo);
        if (hourlyCount >= CONTACT_HOURLY_LIMIT) {
            const disabledUntil = contactFormDisabledUntilIso(now);
            writeDisabledUntil(sqlite, disabledUntil);
            return { status: "closed" as const, disabledUntil };
        }

        const inserted = sqlite
            .prepare(
                `INSERT INTO contact_messages (name, email, message, created_at)
                 VALUES (?, ?, ?, ?)
                 RETURNING id`
            )
            .get(message.name, message.email, message.message, createdAt) as InsertRow;

        if (hourlyCount + 1 >= CONTACT_HOURLY_LIMIT) {
            writeDisabledUntil(sqlite, contactFormDisabledUntilIso(now));
        }

        return { status: "accepted" as const, id: inserted.id };
    });

    return run();
}

export async function listContactMessages() {
    return getDb().select().from(contactMessages).orderBy(desc(contactMessages.id)).limit(200);
}

export async function deleteContactMessage(id: number) {
    const removed = await getDb().delete(contactMessages).where(eq(contactMessages.id, id)).returning();
    return removed[0] ?? null;
}
