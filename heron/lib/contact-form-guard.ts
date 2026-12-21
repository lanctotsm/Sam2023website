export const CONTACT_HOURLY_LIMIT = 10;
export const CONTACT_HOUR_MS = 60 * 60 * 1000;
export const CONTACT_FORM_DISABLE_MS = 24 * 60 * 60 * 1000;
export const CONTACT_FORM_DISABLED_UNTIL_SETTING = "contactFormDisabledUntil";
export const CONTACT_FORM_CLOSED_MESSAGE =
    "The contact form is closed for today. Please try again tomorrow.";

export function contactHourAgoIso(now: Date): string {
    return new Date(now.getTime() - CONTACT_HOUR_MS).toISOString();
}

export function contactFormDisabledUntilIso(now: Date): string {
    return new Date(now.getTime() + CONTACT_FORM_DISABLE_MS).toISOString();
}

export function isContactFormDisabledUntil(value: string | null | undefined, now: Date): boolean {
    if (!value) return false;
    const until = Date.parse(value);
    return !Number.isNaN(until) && until > now.getTime();
}
