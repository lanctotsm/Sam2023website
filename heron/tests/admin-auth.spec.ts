import { test, expect } from "@playwright/test";
import { loginAsDevAdmin } from "./helpers/auth";

const GOOGLE_LOGO_SRC =
    "https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg";
// A real file on the same host. A host-wide img-src allow would load it.
const OTHER_GSTATIC_IMAGE =
    "https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/facebook.svg";

test.describe("Admin authentication UI", () => {
    test("dev login exposes admin navigation", async ({ page }) => {
        await loginAsDevAdmin(page);

        // Scope to the admin sub-nav (the only <nav> inside a <header>) to avoid
        // matching the main site navigation, which has its own Posts/Albums links.
        const adminNav = page.locator("header nav");
        await expect(adminNav.getByRole("link", { name: "Posts", exact: true })).toBeVisible();
        await expect(adminNav.getByRole("link", { name: "Albums", exact: true })).toBeVisible();
        await expect(adminNav.getByRole("link", { name: "Traffic", exact: true })).toBeVisible();
        await expect(adminNav.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
    });

    test("google sign-in shows the official logo and accepts the sign-in request", async ({ page }) => {
        const response = await page.goto("/admin");
        const csp = response?.headers()["content-security-policy"] ?? "";
        const imgSrc = csp
            .split(";")
            .map((part) => part.trim())
            .find((part) => part.startsWith("img-src"));
        const gstaticSources = (imgSrc ?? "")
            .replace(/^img-src\s*/, "")
            .split(/\s+/)
            .filter((source) => source.includes("gstatic.com"));
        expect(gstaticSources).toEqual([GOOGLE_LOGO_SRC]);

        const button = page.getByRole("button", { name: "Sign in with Google" });
        await expect(button).toBeVisible();
        const logo = button.locator("img");
        await expect(logo).toHaveAttribute("src", GOOGLE_LOGO_SRC);
        await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

        const otherImageBlocked = await page.evaluate((src) => {
            return new Promise<boolean>((resolve) => {
                const img = new Image();
                const timer = window.setTimeout(() => resolve(true), 10_000);
                img.onload = () => {
                    window.clearTimeout(timer);
                    resolve(false);
                };
                img.onerror = () => {
                    window.clearTimeout(timer);
                    resolve(true);
                };
                img.src = src;
            });
        }, OTHER_GSTATIC_IMAGE);
        expect(otherImageBlocked).toBe(true);

        // Read the body here. The click follows Auth.js's redirect and Playwright
        // then drops the original response body.
        let signInStatus = 0;
        let signInBody = "";
        await page.route("**/api/auth/signin/google", async (route) => {
            const upstream = await route.fetch();
            signInStatus = upstream.status();
            signInBody = await upstream.text();
            await route.fulfill({ response: upstream, body: signInBody });
        });
        await button.click();
        await expect.poll(() => signInBody.length).toBeGreaterThan(0);
        expect(signInStatus).toBe(200);
        const body = JSON.parse(signInBody) as { url?: string; error?: string };
        expect(body.error).toBeUndefined();
        expect(body.url).toBeTruthy();
    });

    test("settings page requires authentication", async ({ page }) => {
        await page.goto("/admin/settings");
        await expect(page.getByRole("button", { name: "Sign in with Dev Login" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Admin Settings" })).toHaveCount(0);
    });

    test("traffic page requires authentication and then shows totals", async ({ page }) => {
        await page.goto("/admin/traffic");
        await expect(page.getByRole("button", { name: "Sign in with Dev Login" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Traffic" })).toHaveCount(0);

        await loginAsDevAdmin(page);
        await page.goto("/admin/traffic");
        await expect(page.getByRole("heading", { name: "Traffic" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Views by day" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Countries" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Devices" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Browsers" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Referrers" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "U.S. states" })).toHaveCount(0);
        await expect(page.getByRole("heading", { name: "Recent visits" })).toBeVisible();
        await page.goto("/admin/traffic?country=US");
        await expect(page.getByRole("link", { name: "By state" })).toBeVisible();
        await expect(page.getByRole("link", { name: "By individual visitor" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "U.S. states" })).toBeVisible();
        await page.getByRole("link", { name: "By individual visitor" }).click();
        await expect(page.getByRole("heading", { name: "U.S. states" })).toHaveCount(0);
        await expect(page.getByRole("heading", { name: "Recent visits" })).toBeVisible();
        await expect(page.getByText(/older than 90 days/)).toBeVisible();
        await expect(
            page.getByText("Samuel Lanctot uses the IP2Location LITE database for")
        ).toBeVisible();
        await expect(page.getByRole("link", { name: "IP geolocation", exact: true })).toHaveAttribute(
            "href",
            "https://www.ip2location.com"
        );
        await expect(page.getByRole("link", { name: "IP Geolocation by DB-IP" })).toHaveAttribute(
            "href",
            "https://db-ip.com"
        );
    });

    test("selecting a visitor limits the whole traffic page to that visitor", async ({ page }) => {
        const beacon = page.waitForResponse((response) => response.url().endsWith("/api/traffic"));
        await page.goto("/resume");
        await beacon;
        await loginAsDevAdmin(page);
        await page.goto("/admin/traffic");

        const visitor = page.locator("tbody").getByRole("link", { name: /^Visitor / }).first();
        const label = await visitor.innerText();
        await visitor.click();
        await expect(page).toHaveURL(/visitor=/);
        await expect(page.getByRole("heading", { name: `${label} visits` })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Last 30 days" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Today" })).toHaveCount(0);

        await page.locator("tbody tr").first().getByRole("link").first().click();
        await expect(page).toHaveURL(/visitor=.*visit=|visit=.*visitor=/);
        await expect(page.getByRole("link", { name: `${label} ×` })).toBeVisible();
    });
});
