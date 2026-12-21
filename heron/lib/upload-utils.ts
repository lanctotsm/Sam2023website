import JSZip from "jszip";
import { sniffImageMime } from "@/lib/image-bytes";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_FILES,
  MAX_ZIP_BYTES,
  MAX_ZIP_IMAGE_COUNT,
  MAX_ZIP_UNCOMPRESSED_BYTES
} from "@/lib/upload-limits";

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"];

export function maxUploadMegabytes(): number {
  return Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));
}

export function isFileWithinSizeLimit(file: File): boolean {
  return file.size <= MAX_UPLOAD_BYTES;
}

export type PrepareUploadFilesResult =
  | { ok: true; files: File[]; extractedCount: number }
  | { ok: false; reason: "zip" }
  | { ok: false; reason: "too-many" }
  | { ok: false; reason: "oversized"; oversizedNames: string[] };

class ZipExtractError extends Error {
  readonly oversizedNames?: string[];

  constructor(message: string, oversizedNames?: string[]) {
    super(message);
    this.name = "ZipExtractError";
    this.oversizedNames = oversizedNames;
  }
}

/**
 * Expand zips and reject files over MAX_UPLOAD_BYTES. Callers own toasts
 * and the upload target.
 */
export async function prepareUploadFiles(selectedFiles: File[]): Promise<PrepareUploadFilesResult> {
  const zipFiles = selectedFiles.filter(isZipFile);
  const imageFiles = selectedFiles.filter((file) => !isZipFile(file));
  let files = [...imageFiles];
  let extractedCount = 0;

  if (zipFiles.length > 0) {
    try {
      for (const zipFile of zipFiles) {
        const extracted = await extractImagesFromZip(zipFile);
        extractedCount += extracted.length;
        files = [...files, ...extracted];
      }
    } catch (err) {
      if (err instanceof ZipExtractError && err.oversizedNames) {
        return {
          ok: false,
          reason: "oversized",
          oversizedNames: err.oversizedNames
        };
      }
      return { ok: false, reason: "zip" };
    }
  }

  if (files.length > MAX_UPLOAD_FILES) {
    return { ok: false, reason: "too-many" };
  }

  const oversized = files.filter((file) => !isFileWithinSizeLimit(file));
  if (oversized.length > 0) {
    return {
      ok: false,
      reason: "oversized",
      oversizedNames: oversized.map((file) => file.name)
    };
  }

  return { ok: true, files, extractedCount };
}

/**
 * Keep a zip entry only when it is a safe relative image path.
 * Returns the basename used for the extracted File.
 */
export function safeZipImageName(entryName: string): string | null {
  const normalized = entryName.replace(/\\/g, "/");
  if (!normalized || normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
    return null;
  }

  const parts = normalized.split("/").filter((part) => part.length > 0);
  if (parts.length === 0) {
    return null;
  }
  if (parts.some((part) => part === "." || part === ".." || part === "__MACOSX" || part.startsWith("."))) {
    return null;
  }

  const base = parts[parts.length - 1];
  const lastDotIndex = base.lastIndexOf(".");
  if (lastDotIndex <= 0) {
    return null;
  }

  const ext = base.toLowerCase().slice(lastDotIndex);
  if (!IMAGE_EXTENSIONS.includes(ext)) {
    return null;
  }

  return base;
}

type ZipByteStream = {
  on(event: "data", listener: (chunk: Uint8Array) => void): ZipByteStream;
  on(event: "error", listener: (err: Error) => void): ZipByteStream;
  on(event: "end", listener: () => void): ZipByteStream;
  pause(): void;
  resume(): void;
};

function zipEntryByteStream(fileData: JSZip.JSZipObject): ZipByteStream {
  // JSZip ships internalStream at runtime; the published types omit it.
  const streamable = fileData as JSZip.JSZipObject & {
    internalStream(type: "uint8array"): ZipByteStream;
  };
  return streamable.internalStream("uint8array");
}

function bytesToBlobPart(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength) as ArrayBuffer;
}

async function readZipEntryCapped(
  fileData: JSZip.JSZipObject,
  maxBytes: number
): Promise<Uint8Array> {
  return await new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    let settled = false;
    const stream = zipEntryByteStream(fileData);

    const fail = (err: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      stream.pause();
      reject(err);
    };

    stream.on("data", (chunk: Uint8Array) => {
      total += chunk.byteLength;
      if (total > maxBytes) {
        fail(new ZipExtractError("zip entry exceeds size limit", [fileData.name]));
        return;
      }
      chunks.push(chunk);
    });
    stream.on("error", (err: Error) => {
      fail(err instanceof Error ? err : new Error("zip entry read failed"));
    });
    stream.on("end", () => {
      if (settled) {
        return;
      }
      settled = true;
      const out = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
      }
      resolve(out);
    });
    stream.resume();
  });
}

/**
 * Extract image files from a zip file
 */
export async function extractImagesFromZip(zipFile: File): Promise<File[]> {
  if (zipFile.size > MAX_ZIP_BYTES) {
    throw new ZipExtractError("zip file exceeds size limit");
  }

  const zip = new JSZip();
  const zipData = await zipFile.arrayBuffer();
  const contents = await zip.loadAsync(zipData);

  const candidates: { safeName: string; fileData: JSZip.JSZipObject }[] = [];
  for (const [filename, fileData] of Object.entries(contents.files)) {
    if (fileData.dir) {
      continue;
    }
    // JSZip rewrites zip-slip names on `name`; the original path is preserved here.
    const entryName = fileData.unsafeOriginalName || filename;
    const safeName = safeZipImageName(entryName);
    if (!safeName) {
      continue;
    }
    candidates.push({ safeName, fileData });
  }

  if (candidates.length > MAX_ZIP_IMAGE_COUNT) {
    throw new ZipExtractError("zip contains too many images");
  }

  const imageFiles: File[] = [];
  let uncompressedTotal = 0;

  for (const candidate of candidates) {
    const bytes = await readZipEntryCapped(candidate.fileData, MAX_UPLOAD_BYTES);
    uncompressedTotal += bytes.byteLength;
    if (uncompressedTotal > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new ZipExtractError("zip uncompressed size exceeds limit");
    }

    const mimeType = sniffImageMime(bytes);
    if (!mimeType) {
      continue;
    }

    imageFiles.push(new File([bytesToBlobPart(bytes)], candidate.safeName, { type: mimeType }));
  }

  return imageFiles;
}

/**
 * Check if a file is a zip file
 */
export function isZipFile(file: File): boolean {
  return (
    file.type === "application/zip" ||
    file.type === "application/x-zip-compressed" ||
    file.name.toLowerCase().endsWith(".zip")
  );
}
