"use client";

type AlbumPhotoDropzoneProps = {
  extracting: boolean;
  onDrop: (event: React.DragEvent) => void;
  onDragOver: (event: React.DragEvent) => void;
  onFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
};

export default function AlbumPhotoDropzone({
  extracting,
  onDrop,
  onDragOver,
  onFileChange
}: AlbumPhotoDropzoneProps) {
  const dropzoneClass = extracting
    ? "border-chestnut bg-chestnut/10"
    : "border-desert-tan-dark hover:border-chestnut/50 dark:border-dark-muted dark:hover:border-chestnut/50";

  return (
    <div
      role="button"
      tabIndex={0}
      onDragOver={onDragOver}
      onDragLeave={onDragOver}
      onDrop={onDrop}
      className={`relative rounded-xl border-2 border-dashed p-4 text-center transition-colors ${dropzoneClass}`}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.currentTarget.querySelector<HTMLInputElement>("input[type=file]")?.click();
        }
      }}
    >
      <input
        className="absolute inset-0 w-full cursor-pointer opacity-0"
        type="file"
        multiple
        accept="image/*,.zip"
        onChange={onFileChange}
        aria-label="Select photos or zip file"
      />
      <p className="pointer-events-none m-0 text-sm text-chestnut-dark dark:text-dark-text">
        {extracting ? "Extracting images from zip..." : "Drag and drop images or zip here, or click to browse"}
      </p>
    </div>
  );
}
