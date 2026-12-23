"use client";

import type { RecentChangesSectionData } from "@/lib/frontPageDefaults";
import {
    MAX_RECENT_CHANGES_LIMIT,
    MIN_RECENT_CHANGES_LIMIT,
} from "@/lib/homeSectionTemplates/types";
import type { SectionEditorProps } from "@/components/home/sectionEditorTypes";

export function RecentChangesSectionEditor({
    sectionId,
    data,
    onChange,
    ui,
}: SectionEditorProps<RecentChangesSectionData>) {
    const { labelClass, inputClass } = ui;
    return (
        <div className="grid gap-4">
            <div>
                <label className={labelClass} htmlFor={`${sectionId}-heading`}>
                    Section heading
                </label>
                <input
                    id={`${sectionId}-heading`}
                    className={inputClass}
                    value={data.heading}
                    onChange={(e) => onChange({ heading: e.target.value })}
                />
            </div>
            <div>
                <label className={labelClass} htmlFor={`${sectionId}-limit`}>
                    Number of items
                </label>
                <input
                    id={`${sectionId}-limit`}
                    className={inputClass}
                    type="number"
                    min={MIN_RECENT_CHANGES_LIMIT}
                    max={MAX_RECENT_CHANGES_LIMIT}
                    value={data.limit}
                    onChange={(e) => onChange({ limit: Number(e.target.value) })}
                />
                <p className="mt-1 text-xs text-olive dark:text-dark-muted">
                    Shows the newest posts and albums, up to this many. Older items still appear if they
                    are among the most recent.
                </p>
            </div>
        </div>
    );
}
