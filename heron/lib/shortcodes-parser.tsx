import React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import MarkdownImage from "@/components/MarkdownImage";
import { remarkPostImageLayout, rewriteMarkdownImagesForRender } from "@/lib/markdown-images";

const SHORTCODE_REGEX = /\[\[(\w+):([\w-]+)\]\]/g;

const defaultMarkdownComponents: Components = {
    img: ({ src, alt, title, ...props }) => (
        <MarkdownImage
            src={typeof src === "string" ? src : undefined}
            alt={alt}
            title={title}
            data-layout={"data-layout" in props && props["data-layout"] === "inline" ? "inline" : "block"}
        />
    )
};

export type ParseShortcodesOptions = {
    components?: Components;
};

/**
 * Parses a markdown string containing [[type:identifier]] shortcodes and
 * returns an array of React nodes. Each shortcode is replaced by the result
 * of calling `renderShortcode(type, identifier, key)`. The caller is
 * responsible for rendering the shortcode appropriately (server vs. client).
 */
export function parseShortcodes(
    markdown: string,
    renderShortcode: (type: string, identifier: string, key: string) => React.ReactNode,
    options?: ParseShortcodesOptions
): React.ReactNode[] {
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match;
    let keyCounter = 0;
    const components = {
        ...defaultMarkdownComponents,
        ...options?.components
    };

    // Rewrite the whole post first so image indices stay stable across shortcodes.
    const renderedMarkdown = rewriteMarkdownImagesForRender(markdown);

    // Reset regex state (regex is module-level, must reset before each use)
    SHORTCODE_REGEX.lastIndex = 0;

    while ((match = SHORTCODE_REGEX.exec(renderedMarkdown)) !== null) {
        const textBefore = renderedMarkdown.slice(lastIndex, match.index);
        if (textBefore.trim()) {
            parts.push(
                <ReactMarkdown
                    key={`md-${keyCounter++}`}
                    remarkPlugins={[remarkGfm, remarkPostImageLayout]}
                    components={components}
                >
                    {textBefore}
                </ReactMarkdown>
            );
        }

        const type = match[1];
        const identifier = match[2];
        parts.push(renderShortcode(type, identifier, `shortcode-${keyCounter++}`));

        lastIndex = match.index + match[0].length;
    }

    const textAfter = renderedMarkdown.slice(lastIndex);
    if (textAfter.trim()) {
        parts.push(
            <ReactMarkdown
                key={`md-${keyCounter++}`}
                remarkPlugins={[remarkGfm, remarkPostImageLayout]}
                components={components}
            >
                {textAfter}
            </ReactMarkdown>
        );
    }

    return parts;
}
