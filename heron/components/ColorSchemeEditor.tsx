"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api";
import {
    COLOR_SCHEME_TOKEN_FIELDS,
    type ColorScheme,
    type ColorSchemeTokens,
} from "@/lib/colorSchemes";
import { applyColorSchemePreview } from "@/lib/colorSchemePreview";
import {
    adminBtnAdd as btnAdd,
    adminBtnDanger as btnDanger,
    adminCompactInputClass as inputClass,
    adminCompactLabelClass as labelClass,
} from "@/lib/admin-ui";

type Props = {
    scheme: ColorScheme;
    onSaved: (scheme: ColorScheme) => void;
    onDeleted: (id: string) => void;
    showToast: (message: string, type: "success" | "error") => void;
};

function TokenField({
    id,
    label,
    value,
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <div>
            <label className={labelClass} htmlFor={id}>{label}</label>
            <div className="flex items-center gap-2">
                <input
                    type="color"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-desert-tan-dark"
                    aria-label={`${label} picker`}
                />
                <input
                    id={id}
                    className={inputClass}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                />
            </div>
        </div>
    );
}

export default function ColorSchemeEditor({ scheme, onSaved, onDeleted, showToast }: Props) {
    const [label, setLabel] = useState(scheme.label);
    const [description, setDescription] = useState(scheme.description);
    const [tokens, setTokens] = useState<ColorSchemeTokens>(scheme.tokens);
    const [saving, setSaving] = useState(false);

    const preview = (nextTokens: ColorSchemeTokens, nextLabel = label) => {
        applyColorSchemePreview({ ...scheme, label: nextLabel, tokens: nextTokens });
    };

    const updateToken = (key: keyof ColorSchemeTokens, value: string) => {
        const next = { ...tokens, [key]: value };
        setTokens(next);
        preview(next);
    };

    const saveScheme = async () => {
        setSaving(true);
        try {
            const saved = await apiFetch<ColorScheme>(`/color-schemes/${scheme.id}`, {
                method: "PUT",
                body: JSON.stringify({ label, description, tokens }),
            });
            onSaved(saved);
            applyColorSchemePreview(saved);
            showToast(`Saved the ${saved.label} scheme.`, "success");
        } catch {
            showToast("Failed to save the color scheme", "error");
        } finally {
            setSaving(false);
        }
    };

    const resetScheme = async () => {
        setSaving(true);
        try {
            const saved = await apiFetch<ColorScheme>(`/color-schemes/${scheme.id}`, {
                method: "PUT",
                body: JSON.stringify({ reset: true }),
            });
            setLabel(saved.label);
            setDescription(saved.description);
            setTokens(saved.tokens);
            onSaved(saved);
            applyColorSchemePreview(saved);
            showToast(`Reset ${saved.label} to the original template.`, "success");
        } catch {
            showToast("Failed to reset the color scheme", "error");
        } finally {
            setSaving(false);
        }
    };

    const deleteScheme = async () => {
        setSaving(true);
        try {
            await apiFetch(`/color-schemes/${scheme.id}`, { method: "DELETE" });
            onDeleted(scheme.id);
            showToast(`Deleted the ${scheme.label} scheme.`, "success");
        } catch {
            showToast("Failed to delete the color scheme", "error");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="mt-4 rounded-xl border border-desert-tan-dark/50 bg-white/40 p-4 dark:border-dark-muted/50 dark:bg-dark-bg/40">
            <h3 className="mb-3 text-base font-semibold text-chestnut dark:text-dark-text">
                Edit {scheme.label}
            </h3>
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <div>
                    <label className={labelClass}>Name</label>
                    <input
                        id="settings-color-scheme-label"
                        className={inputClass}
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                    />
                </div>
                <div>
                    <label className={labelClass}>Description</label>
                    <input
                        id="settings-color-scheme-description"
                        className={inputClass}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                    />
                </div>
            </div>
            {(["light", "dark"] as const).map((group) => (
                <div key={group} className="mb-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-olive-dark dark:text-dark-muted">
                        {group === "light" ? "Light palette" : "Dark palette"}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {COLOR_SCHEME_TOKEN_FIELDS.filter((field) => field.group === group).map((field) => (
                            <TokenField
                                key={field.key}
                                id={`settings-color-scheme-token-${field.key}`}
                                label={field.group === "dark" ? `${field.label} (dark)` : field.label}
                                value={tokens[field.key]}
                                onChange={(value) => updateToken(field.key, value)}
                            />
                        ))}
                    </div>
                </div>
            ))}
            <div className="flex flex-wrap gap-2">
                <button
                    id="settings-color-scheme-save"
                    type="button"
                    onClick={saveScheme}
                    disabled={saving}
                    className="rounded-lg bg-chestnut px-4 py-2 text-sm font-semibold text-desert-tan disabled:opacity-50 dark:bg-caramel dark:text-chestnut-dark"
                >
                    {saving ? "Saving…" : "Save scheme"}
                </button>
                {scheme.builtin && (
                    <button
                        id="settings-color-scheme-reset"
                        type="button"
                        onClick={resetScheme}
                        disabled={saving}
                        className={btnAdd}
                    >
                        Reset to original
                    </button>
                )}
                {!scheme.builtin && (
                    <button
                        id="settings-color-scheme-delete"
                        type="button"
                        onClick={deleteScheme}
                        disabled={saving}
                        className={btnDanger}
                    >
                        Delete custom scheme
                    </button>
                )}
            </div>
        </div>
    );
}
