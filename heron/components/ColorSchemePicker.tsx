"use client";

import { listColorSchemes, type ColorSchemeId } from "@/lib/colorSchemes";
import { applyColorSchemePreview } from "@/lib/colorSchemePreview";

type Props = {
    value: ColorSchemeId;
    onChange: (id: ColorSchemeId) => void;
};

export default function ColorSchemePicker({ value, onChange }: Props) {
    const schemes = listColorSchemes();

    return (
        <div>
            <p className="mb-1 text-sm font-semibold text-chestnut-dark dark:text-dark-text">
                Color scheme
            </p>
            <p className="mb-3 text-xs text-olive dark:text-dark-muted">
                Pick a standard template for the site palette. Page Styles can still override individual colors.
            </p>
            <div
                id="settings-color-scheme"
                role="radiogroup"
                aria-label="Color scheme"
                className="grid gap-3 sm:grid-cols-2"
            >
                {schemes.map((scheme) => {
                    const selected = scheme.id === value;
                    return (
                        <button
                            key={scheme.id}
                            id={`settings-color-scheme-${scheme.id}`}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => {
                                onChange(scheme.id);
                                applyColorSchemePreview(scheme.id);
                            }}
                            className={`rounded-xl border p-3 text-left transition-colors ${
                                selected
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
        </div>
    );
}
