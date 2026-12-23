"use client";

import { parseShortcodes } from "@/lib/shortcodes-parser";
import ClientAlbumEmbed from "./ClientAlbumEmbed";
import MarkdownImage from "./MarkdownImage";

export type MarkdownImageSelection = {
    src: string;
    index: number | null;
};

interface MarkdownPreviewProps {
    markdown: string;
    onImageSelect?: (selection: MarkdownImageSelection) => void;
}

export default function MarkdownPreview({ markdown, onImageSelect }: MarkdownPreviewProps) {
    const parts = parseShortcodes(markdown, (type, identifier, key) => {
        if (type === "album") {
            return (
                <div key={key}>
                    <ClientAlbumEmbed slug={identifier} />
                </div>
            );
        }
        return (
            <p key={key} className="text-copper">
                [Unknown shortcode: [[{type}:{identifier}]]]
            </p>
        );
    }, onImageSelect ? {
        components: {
            img: ({ src, alt, title, ...props }) => {
                const imageSrc = typeof src === "string" ? src : "";
                const layout = "data-layout" in props && props["data-layout"] === "inline" ? "inline" : "block";
                return (
                    <MarkdownImage
                        src={imageSrc || undefined}
                        alt={alt}
                        title={title}
                        data-layout={layout}
                        onSelect={onImageSelect}
                    />
                );
            }
        }
    } : undefined);

    return (
        <div className="markdown-body text-[0.95rem] text-chestnut-dark dark:text-dark-text">
            {parts}
        </div>
    );
}
