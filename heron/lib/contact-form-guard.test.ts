import { describe, expect, it } from "vitest";
import {
    CONTACT_FORM_CLOSED_MESSAGE,
    CONTACT_FORM_DISABLE_MS,
    CONTACT_HOUR_MS,
    contactFormDisabledUntilIso,
    contactHourAgoIso,
    isContactFormDisabledUntil
} from "./contact-form-guard";

describe("contact form guard", () => {
    const now = new Date("2026-12-21T15:00:00.000Z");

    it("shows an under construction message", () => {
        expect(CONTACT_FORM_CLOSED_MESSAGE).toBe("👷 The contact form is under construction.");
    });

    it("looks back one hour and disables for a full day", () => {
        expect(contactHourAgoIso(now)).toBe("2026-12-21T14:00:00.000Z");
        expect(contactFormDisabledUntilIso(now)).toBe("2026-12-22T15:00:00.000Z");
        expect(CONTACT_HOUR_MS).toBe(60 * 60 * 1000);
        expect(CONTACT_FORM_DISABLE_MS).toBe(24 * 60 * 60 * 1000);
    });

    it("treats a future timestamp as closed and an expired one as open", () => {
        expect(isContactFormDisabledUntil("2026-12-22T15:00:00.000Z", now)).toBe(true);
        expect(isContactFormDisabledUntil("2026-12-21T15:00:00.000Z", now)).toBe(false);
        expect(isContactFormDisabledUntil("2026-12-21T14:59:59.000Z", now)).toBe(false);
        expect(isContactFormDisabledUntil(null, now)).toBe(false);
        expect(isContactFormDisabledUntil("not-a-date", now)).toBe(false);
    });
});
