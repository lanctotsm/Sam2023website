import type { ComponentType } from "react";
import type {
    HomeSection,
    HomeSectionTemplateData,
    HomeSectionTemplateId,
    RecentChangesSectionData,
} from "@/lib/frontPageDefaults";
import type { RecentChangeItem } from "@/lib/recent-changes";
import { BannerSectionView } from "./templates/BannerSection";
import { TextBlockSectionView } from "./templates/TextBlockSection";
import { CardGridSectionView } from "./templates/CardGridSection";
import { TagListSectionView } from "./templates/TagListSection";
import { ContactSectionView } from "./templates/ContactSection";
import { RecentChangesSectionView } from "./templates/RecentChangesSection";

// Public rendering must not import the client registry or its editor controls.
const sectionViews = {
    banner: BannerSectionView,
    "text-block": TextBlockSectionView,
    "card-grid": CardGridSectionView,
    "tag-list": TagListSectionView,
    contact: ContactSectionView,
} as Record<
    Exclude<HomeSectionTemplateId, "recent-changes">,
    ComponentType<{ data: HomeSectionTemplateData }>
>;

export function HomeSectionView({
    section,
    recentItems = [],
}: {
    section: HomeSection;
    recentItems?: RecentChangeItem[];
}) {
    if (section.templateId === "recent-changes") {
        return (
            <RecentChangesSectionView
                data={section.data as RecentChangesSectionData}
                items={recentItems}
            />
        );
    }
    const View = sectionViews[section.templateId];
    if (!View) return null;
    return <View data={section.data} />;
}
