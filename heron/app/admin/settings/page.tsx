"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import {
    defaultFrontPage,
    defaultPageStyles,
    type FrontPageSettings,
    type PageStyles,
    type PageStyleEntry,
    type NavStyleConfig,
    defaultNavStyle,
} from "@/lib/frontPageDefaults";
import {
    defaultPostsPage,
    type PostsPageSettings,
} from "@/lib/postsPage";
import PageStyleEditor from "@/components/PageStyleEditor";
import NavStyleEditor from "@/components/NavStyleEditor";
import ColorSchemePicker from "@/components/ColorSchemePicker";
import {
    DEFAULT_COLOR_SCHEME_ID,
    getBuiltinColorScheme,
    listBuiltinColorSchemes,
    type ColorScheme,
    type ColorSchemeId,
} from "@/lib/colorSchemes";
import { applyColorSchemePreview } from "@/lib/colorSchemePreview";
import { readAdminSettingsForm, saveAdminSettings } from "@/lib/adminSettingsForm";
import HomePageSettingsTab from "@/components/admin/HomePageSettingsTab";
import PostsPageSettingsTab from "@/components/admin/PostsPageSettingsTab";
import {
  adminBtnAdd as btnAdd,
  adminBtnDanger as btnDanger,
  adminCompactInputClass as inputClass,
  adminCompactLabelClass as labelClass,
  adminSectionClass as sectionClass
} from "@/lib/admin-ui";

type Toast = { message: string; type: "success" | "error" };
type Tab = "general" | "homepage" | "postspage" | "styles";

const textareaClass = `${inputClass} min-h-[80px] resize-y`;

function saveButtonLabel(saving: boolean) {
    return saving ? "Saving…" : "Save All";
}

function SettingsToast({ toast }: { toast: Toast | null }) {
    if (!toast) return null;
    const toneClass = toast.type === "success" ? "bg-green-600 text-white" : "bg-red-600 text-white";
    return (
        <div className={`fixed right-4 top-4 z-50 max-w-sm rounded-lg px-4 py-3 text-sm font-medium shadow-lg ${toneClass}`}>
            {toast.message}
        </div>
    );
}

function SettingsSwitch({
    id,
    checked,
    labelledBy,
    describedBy,
    onToggle,
}: {
    id: string;
    checked: boolean;
    labelledBy: string;
    describedBy: string;
    onToggle: () => void;
}) {
    const trackClass = checked ? "bg-chestnut dark:bg-caramel" : "bg-desert-tan-dark dark:bg-dark-muted";
    const thumbClass = checked ? "translate-x-5" : "translate-x-0";
    return (
        <button
            id={id}
            type="button"
            role="switch"
            aria-checked={checked}
            aria-labelledby={labelledBy}
            aria-describedby={describedBy}
            onClick={onToggle}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${trackClass}`}
        >
            <span className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${thumbClass}`} />
        </button>
    );
}

function SettingsTabButton({
    id,
    label,
    active,
    onClick,
}: {
    id: Tab;
    label: string;
    active: boolean;
    onClick: () => void;
}) {
    const activeClass = "bg-chestnut text-desert-tan shadow dark:bg-caramel dark:text-chestnut-dark";
    const idleClass =
        "border border-desert-tan-dark bg-white text-chestnut hover:bg-desert-tan dark:border-dark-muted dark:bg-dark-bg dark:text-dark-text dark:hover:bg-dark-surface";
    return (
        <button
            id={`settings-tab-${id}`}
            type="button"
            onClick={onClick}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all ${active ? activeClass : idleClass}`}
        >
            {label}
        </button>
    );
}

// ─── Upload helper ──────────────────────────────────────────────────────────────
async function uploadBackgroundImage(file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/settings/background-image", { method: "POST", body: formData });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json() as { url: string };
    return data.url;
}

// ─── Main page ──────────────────────────────────────────────────────────────────
export default function AdminSettingsPage() {
    const [activeTab, setActiveTab] = useState<Tab>("general");

    // General
    const [siteTitle, setSiteTitle] = useState("");
    const [siteName, setSiteName] = useState("");
    const [siteDescription, setSiteDescription] = useState("");
    const [footerText, setFooterText] = useState("");
    const [aiAltTextEnabled, setAiAltTextEnabled] = useState(false);
    const [resumePublishEmail, setResumePublishEmail] = useState(false);
    const [publicViewCounts, setPublicViewCounts] = useState(false);

    // Home page
    const [config, setConfig] = useState<FrontPageSettings>(defaultFrontPage);

    // Posts page
    const [postsPageConfig, setPostsPageConfig] = useState<PostsPageSettings>(defaultPostsPage);

    // Page styles (backgrounds + typography + colors)
    const [pageStyles, setPageStyles] = useState<PageStyles>(defaultPageStyles);
    
    // Nav styles
    const [navStyles, setNavStyles] = useState<NavStyleConfig>(defaultNavStyle);

    // Named color scheme template
    const [colorScheme, setColorScheme] = useState<ColorSchemeId>(DEFAULT_COLOR_SCHEME_ID);
    const [colorSchemes, setColorSchemes] = useState<ColorScheme[]>(listBuiltinColorSchemes());

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState<Toast | null>(null);
    const router = useRouter();

    // Snapshot of the last-saved (or last-loaded) page/nav styles, used to detect
    // whether a Save actually changed anything visual (colors/fonts) so we know
    // whether the live site needs a refresh to pick up the new look.
    const savedStylesRef = useRef<{ pageStyles: string; navStyles: string; colorScheme: ColorSchemeId }>({
        pageStyles: JSON.stringify(defaultPageStyles),
        navStyles: JSON.stringify(defaultNavStyle),
        colorScheme: DEFAULT_COLOR_SCHEME_ID,
    });
    const colorSchemesRef = useRef<ColorScheme[]>(listBuiltinColorSchemes());

    // ── Load ────────────────────────────────────────────────────────────────────
    useEffect(() => {
        (async () => {
            try {
                const [data, schemes] = await Promise.all([
                    apiFetch<Record<string, string>>(
                        "/settings?keys=site_title,site_name,site_description,footer_text,front_page,posts_page,page_styles,nav_styles,color_scheme,ai_alt_text_enabled,resume_publish_email,public_view_counts",
                        { cache: "no-store" }
                    ),
                    apiFetch<ColorScheme[]>("/color-schemes", { cache: "no-store" }),
                ]);
                const loaded = readAdminSettingsForm(data);
                setColorSchemes(schemes);
                colorSchemesRef.current = schemes;
                setSiteTitle(loaded.siteTitle);
                setSiteName(loaded.siteName);
                setSiteDescription(loaded.siteDescription);
                setFooterText(loaded.footerText);
                setAiAltTextEnabled(loaded.aiAltTextEnabled);
                setResumePublishEmail(loaded.resumePublishEmail);
                setPublicViewCounts(loaded.publicViewCounts);
                if (loaded.config) setConfig(loaded.config);
                if (loaded.postsPageConfig) setPostsPageConfig(loaded.postsPageConfig);
                setPageStyles(loaded.pageStyles);
                setNavStyles(loaded.navStyles);
                setColorScheme(loaded.colorScheme);
                savedStylesRef.current = {
                    pageStyles: JSON.stringify(loaded.pageStyles),
                    navStyles: JSON.stringify(loaded.navStyles),
                    colorScheme: loaded.colorScheme,
                };
            } catch {
                // settings not saved yet, defaults are fine
            } finally {
                setLoading(false);
            }
        })();
        return () => {
            const saved = colorSchemesRef.current.find(
                (scheme) => scheme.id === savedStylesRef.current.colorScheme
            );
            applyColorSchemePreview(saved ?? getBuiltinColorScheme(DEFAULT_COLOR_SCHEME_ID));
        };
    }, []);

    // ── Toast ───────────────────────────────────────────────────────────────────
    const showToast = useCallback((message: string, type: "success" | "error", durationMs = 3000) => {
        setToast({ message, type });
        setTimeout(() => setToast(null), durationMs);
    }, []);

    // ── Save (all tabs at once) ─────────────────────────────────────────────────
    const handleSave = async () => {
        setSaving(true);
        try {
            await saveAdminSettings({
                siteTitle,
                siteName,
                siteDescription,
                footerText,
                aiAltTextEnabled,
                resumePublishEmail,
                publicViewCounts,
                config,
                postsPageConfig,
                pageStyles,
                navStyles,
                colorScheme,
                savedStyles: savedStylesRef.current,
                setPostsPageConfig,
                showToast,
                refresh: () => router.refresh(),
                markSaved: (next) => {
                    savedStylesRef.current = next;
                },
            });
        } catch {
            showToast("Failed to save settings", "error");
        } finally {
            setSaving(false);
        }
    };

    // ── Page styles updater ────────────────────────────────────────────────
    const updatePageStyle = (page: keyof PageStyles, value: PageStyleEntry) =>
        setPageStyles((prev) => ({ ...prev, [page]: value }));

    // ── Loading state ──────────────────────────────────────────────────────────
    if (loading) {
        return (
            <div className="py-12 text-center text-olive dark:text-dark-muted">Loading settings…</div>
        );
    }

    // ── Tab button helper ──────────────────────────────────────────────────────
    const tabBtn = (id: Tab, label: string) => (
        <SettingsTabButton
            id={id}
            label={label}
            active={activeTab === id}
            onClick={() => setActiveTab(id)}
        />
    );

    return (
        <div className="mx-auto max-w-3xl space-y-6">
            <SettingsToast toast={toast} />

            {/* Header */}
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold text-chestnut dark:text-dark-text">Admin Settings</h1>
                <button
                    id="settings-save-btn"
                    onClick={handleSave}
                    disabled={saving}
                    className="rounded-lg bg-chestnut px-5 py-2.5 font-semibold text-desert-tan transition-all hover:bg-chestnut-light disabled:opacity-50 dark:bg-caramel dark:text-chestnut-dark dark:hover:bg-caramel-light"
                >
                    {saveButtonLabel(saving)}
                </button>
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap gap-2">
                {tabBtn("general", "⚙️ General")}
                {tabBtn("homepage", "🏠 Home Page")}
                {tabBtn("postspage", "📝 Posts Page")}
                {tabBtn("styles", "🎨 Page Styles")}
            </div>

            {/* ── Tab: General ─────────────────────────────────────────────── */}
            {activeTab === "general" && (
                <section className={sectionClass}>
                    <h2 className="mb-4 text-lg font-semibold text-chestnut dark:text-dark-text">Global Settings</h2>
                    <div className="grid gap-4">
                        <div>
                            <label className={labelClass}>Site Name</label>
                            <input
                                id="settings-site-name"
                                className={inputClass}
                                value={siteName}
                                onChange={(e) => setSiteName(e.target.value)}
                                placeholder="Heron"
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Site Title</label>
                            <input
                                id="settings-site-title"
                                className={inputClass}
                                value={siteTitle}
                                onChange={(e) => setSiteTitle(e.target.value)}
                                placeholder="My Website"
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Site Description</label>
                            <textarea
                                id="settings-site-description"
                                className={textareaClass}
                                value={siteDescription}
                                onChange={(e) => setSiteDescription(e.target.value)}
                                placeholder="A personal site for writing, photography, and projects."
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Footer Text</label>
                            <input
                                id="settings-footer-text"
                                type="text"
                                className={inputClass}
                                value={footerText}
                                onChange={(e) => setFooterText(e.target.value)}
                                placeholder="© 2024 Your Name. All rights reserved."
                            />
                        </div>

                        <div className="flex items-start justify-between gap-4 rounded-lg border border-desert-tan-dark p-3 dark:border-dark-muted">
                            <div>
                                <p
                                    id="settings-ai-alt-text-label"
                                    className="m-0 text-sm font-semibold text-chestnut-dark dark:text-dark-text"
                                >
                                    AI alt text
                                </p>
                                <p
                                    id="settings-ai-alt-text-help"
                                    className="mt-1 m-0 text-xs text-olive dark:text-dark-muted"
                                >
                                    When on, generate alt text on upload if empty, and allow Generate in Edit Info.
                                </p>
                            </div>
                            <SettingsSwitch
                                id="settings-ai-alt-text"
                                checked={aiAltTextEnabled}
                                labelledBy="settings-ai-alt-text-label"
                                describedBy="settings-ai-alt-text-help"
                                onToggle={() => setAiAltTextEnabled((v) => !v)}
                            />
                        </div>

                        <div className="flex items-start justify-between gap-4 rounded-lg border border-desert-tan-dark p-3 dark:border-dark-muted">
                            <div>
                                <p
                                    id="settings-resume-email-label"
                                    className="m-0 text-sm font-semibold text-chestnut-dark dark:text-dark-text"
                                >
                                    Show email on the public resume
                                </p>
                                <p
                                    id="settings-resume-email-help"
                                    className="mt-1 m-0 text-xs text-olive dark:text-dark-muted"
                                >
                                    Off by default. The address stays in the resume editor. Until this is on, the public
                                    page, JSON, and PDF leave it out and link to the contact form.
                                </p>
                            </div>
                            <SettingsSwitch
                                id="settings-resume-email"
                                checked={resumePublishEmail}
                                labelledBy="settings-resume-email-label"
                                describedBy="settings-resume-email-help"
                                onToggle={() => setResumePublishEmail((v) => !v)}
                            />
                        </div>

                        <div className="flex items-start justify-between gap-4 rounded-lg border border-desert-tan-dark p-3 dark:border-dark-muted">
                            <div>
                                <p
                                    id="settings-public-views-label"
                                    className="m-0 text-sm font-semibold text-chestnut-dark dark:text-dark-text"
                                >
                                    Show view counts to visitors
                                </p>
                                <p
                                    id="settings-public-views-help"
                                    className="mt-1 m-0 text-xs text-olive dark:text-dark-muted"
                                >
                                    Off by default. When on, public post and album pages show their views, and the photo
                                    viewer shows views for each photo. Minutes read stay visible to admins only.
                                </p>
                            </div>
                            <SettingsSwitch
                                id="settings-public-views"
                                checked={publicViewCounts}
                                labelledBy="settings-public-views-label"
                                describedBy="settings-public-views-help"
                                onToggle={() => setPublicViewCounts((v) => !v)}
                            />
                        </div>
                        
                        <ColorSchemePicker
                            schemes={colorSchemes}
                            value={colorScheme}
                            onChange={setColorScheme}
                            onSchemesChange={(next) => {
                                setColorSchemes(next);
                                colorSchemesRef.current = next;
                            }}
                            showToast={showToast}
                        />

                        <NavStyleEditor
                            value={navStyles}
                            onChange={(patch) => setNavStyles((prev) => ({ ...prev, ...patch }))}
                        />
                    </div>
                </section>
            )}

            {/* ── Tab: Home Page ───────────────────────────────────────────── */}
            {activeTab === "homepage" && (
                <HomePageSettingsTab
                    config={config}
                    setConfig={setConfig}
                    homePageStyle={pageStyles.home.style}
                    showToast={showToast}
                    uploadBackgroundImage={uploadBackgroundImage}
                    sectionClass={sectionClass}
                    labelClass={labelClass}
                    inputClass={inputClass}
                    textareaClass={textareaClass}
                    btnDanger={btnDanger}
                    btnAdd={btnAdd}
                />
            )}

            {activeTab === "postspage" && (
                <PostsPageSettingsTab
                    config={postsPageConfig}
                    setConfig={setPostsPageConfig}
                    postsPageStyle={pageStyles.posts.style}
                    showToast={showToast}
                    uploadBackgroundImage={uploadBackgroundImage}
                    sectionClass={sectionClass}
                    labelClass={labelClass}
                    inputClass={inputClass}
                    textareaClass={textareaClass}
                    btnDanger={btnDanger}
                    btnAdd={btnAdd}
                />
            )}


            {/* ── Tab: Page Styles ────────────────────────────────────────── */}
            {activeTab === "styles" && (
                <section className={sectionClass}>
                    <h2 className="mb-2 text-lg font-semibold text-chestnut dark:text-dark-text">Page Styles</h2>
                    <p className="mb-6 text-sm text-olive-dark dark:text-dark-muted">
                        Customize the background, typography, and colors for each section of your site. Content cards will remain opaque and readable. Leave fields blank to use theme defaults.
                    </p>
                    <div className="mb-6">
                        <ColorSchemePicker
                            schemes={colorSchemes}
                            value={colorScheme}
                            onChange={setColorScheme}
                            onSchemesChange={(next) => {
                                setColorSchemes(next);
                                colorSchemesRef.current = next;
                            }}
                            showToast={showToast}
                        />
                    </div>
                    <div className="grid gap-5">
                        <PageStyleEditor
                            label="🏠 Home Page"
                            value={pageStyles.home}
                            onChange={(v) => updatePageStyle("home", v)}
                            onUpload={uploadBackgroundImage}
                            showToast={showToast}
                        />
                        <PageStyleEditor
                            label="📷 Albums"
                            value={pageStyles.albums}
                            onChange={(v) => updatePageStyle("albums", v)}
                            onUpload={uploadBackgroundImage}
                            showToast={showToast}
                        />
                        <PageStyleEditor
                            label="📝 Posts"
                            value={pageStyles.posts}
                            onChange={(v) => updatePageStyle("posts", v)}
                            onUpload={uploadBackgroundImage}
                            showToast={showToast}
                        />
                        <PageStyleEditor
                            label="📄 Resume"
                            value={pageStyles.resume}
                            onChange={(v) => updatePageStyle("resume", v)}
                            onUpload={uploadBackgroundImage}
                            showToast={showToast}
                        />
                    </div>
                </section>
            )}

            {/* Bottom save button */}
            <div className="flex justify-end pb-8">
                <button
                    onClick={handleSave}
                    disabled={saving}
                    className="rounded-lg bg-chestnut px-5 py-2.5 font-semibold text-desert-tan transition-all hover:bg-chestnut-light disabled:opacity-50 dark:bg-caramel dark:text-chestnut-dark dark:hover:bg-caramel-light"
                >
                    {saveButtonLabel(saving)}
                </button>
            </div>
        </div>
    );
}
