"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api";
import type { ColorScheme, ColorSchemeId } from "@/lib/colorSchemes";
import { applyColorSchemePreview } from "@/lib/colorSchemePreview";
import ColorSchemeEditor from "@/components/ColorSchemeEditor";
import { adminBtnAdd as btnAdd } from "@/lib/admin-ui";

type Props = {
    schemes: ColorScheme[];
    value: ColorSchemeId;
    onChange: (id: ColorSchemeId) => void;
    onSchemesChange: (schemes: ColorScheme[]) => void;
    showToast: (message: string, type: "success" | "error") => void;
};

export default function ColorSchemePicker({
    schemes,
    value,
    onChange,
    onSchemesChange,
    showToast,
}: Props) {
    const selected = schemes.find((scheme) => scheme.id === value) ?? schemes[0];
    const [creating, setCreating] = useState(false);

    const selectScheme = (scheme: ColorScheme) => {
        onChange(scheme.id);
        applyColorSchemePreview(scheme);
    };

    const addCustomScheme = async () => {
        setCreating(true);
        try {
            const created = await apiFetch<ColorScheme>("/color-schemes", {
                method: "POST",
                body: JSON.stringify({
                    label: "Custom scheme",
                    sourceId: selected?.id,
                }),
            });
            onSchemesChange([...schemes, created]);
            selectScheme(created);
            showToast("Created a custom scheme. Edit the colors, then save it.", "success");
        } catch {
            showToast("Failed to create a custom scheme", "error");
        } finally {
            setCreating(false);
        }
    };

    const replaceScheme = (saved: ColorScheme) => {
        onSchemesChange(schemes.map((scheme) => (scheme.id === saved.id ? saved : scheme)));
    };

    const removeScheme = (id: string) => {
        const next = schemes.filter((scheme) => scheme.id !== id);
        onSchemesChange(next);
        if (value === id && next[0]) {
            selectScheme(next[0]);
        }
    };

    return (
        <div>
            <p className="mb-1 text-sm font-semibold text-chestnut-dark dark:text-dark-text">
                Color scheme
            </p>
            <p className="mb-3 text-xs text-olive dark:text-dark-muted">
                Pick a template, edit its colors, or add a custom scheme. Page Styles can still override individual colors.
            </p>
            <div
                id="settings-color-scheme"
                role="radiogroup"
                aria-label="Color scheme"
                className="grid gap-3 sm:grid-cols-2"
            >
                {schemes.map((scheme) => {
                    const isSelected = scheme.id === value;
                    return (
                        <button
                            key={scheme.id}
                            id={`settings-color-scheme-${scheme.id}`}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => selectScheme(scheme)}
                            className={`rounded-xl border p-3 text-left transition-colors ${
                                isSelected
                                    ? "border-chestnut bg-surface ring-2 ring-chestnut/20 dark:border-caramel dark:ring-caramel/30"
                                    : "border-desert-tan-dark bg-white hover:border-caramel dark:border-dark-muted dark:bg-dark-bg"
                            }`}
                        >
                            <span className="mb-2 flex gap-1.5" aria-hidden="true">
                                <span
                                    className="h-5 w-5 rounded-full border border-black/10"
                                    style={{ backgroundColor: scheme.tokens.chestnut }}
                                />
                                <span
                                    className="h-5 w-5 rounded-full border border-black/10"
                                    style={{ backgroundColor: scheme.tokens.caramel }}
                                />
                                <span
                                    className="h-5 w-5 rounded-full border border-black/10"
                                    style={{ backgroundColor: scheme.tokens.canvas }}
                                />
                                <span
                                    className="h-5 w-5 rounded-full border border-black/10"
                                    style={{ backgroundColor: scheme.tokens.desertTan }}
                                />
                            </span>
                            <span className="block text-sm font-semibold text-chestnut-dark dark:text-dark-text">
                                {scheme.label}
                            </span>
                            <span className="mt-0.5 block text-xs text-olive dark:text-dark-muted">
                                {scheme.description}
                            </span>
                        </button>
                    );
                })}
            </div>
            <div className="mt-3">
                <button
                    id="settings-color-scheme-add"
                    type="button"
                    onClick={addCustomScheme}
                    disabled={creating}
                    className={btnAdd}
                >
                    {creating ? "Creating…" : "Add custom scheme"}
                </button>
            </div>
            {selected && (
                <ColorSchemeEditor
                    key={selected.id + selected.label + selected.tokens.canvas}
                    scheme={selected}
                    onSaved={replaceScheme}
                    onDeleted={removeScheme}
                    showToast={showToast}
                />
            )}
        </div>
    );
}
