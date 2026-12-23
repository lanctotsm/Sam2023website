import { decodeRenderTitle, imageDisplayCssWidth } from "@/lib/markdown-images";

type MarkdownImageProps = {
  src?: string;
  alt?: string;
  title?: string;
  "data-layout"?: string;
  onSelect?: (selection: { src: string; index: number | null }) => void;
};

export default function MarkdownImage({ src, alt, title, onSelect, ...rest }: MarkdownImageProps) {
  if (!src) return null;

  const decoded = decodeRenderTitle(title);
  const width = imageDisplayCssWidth(decoded.size);
  const interactive = Boolean(onSelect);
  const layout = rest["data-layout"] === "inline" ? "inline" : "block";

  return (
    // Markdown image URLs are authored content served from object storage.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt || ""}
      title={interactive ? "Click to resize" : decoded.caption || undefined}
      width={decoded.size?.unit === "px" ? decoded.size.value : undefined}
      data-layout={layout}
      data-md-image-index={decoded.index ?? undefined}
      style={width ? { width, height: "auto" } : undefined}
      className={interactive ? "cursor-pointer rounded-[0.75rem] outline-offset-2 hover:outline hover:outline-2 hover:outline-caramel focus-visible:outline focus-visible:outline-2 focus-visible:outline-caramel" : undefined}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? `Resize image${alt ? `: ${alt}` : ""}` : undefined}
      onClick={interactive ? () => onSelect?.({ src, index: decoded.index }) : undefined}
      onKeyDown={interactive ? (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onSelect?.({ src, index: decoded.index });
      } : undefined}
    />
  );
}
