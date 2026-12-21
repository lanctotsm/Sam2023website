import { crc32 } from "node:zlib";
import { describe, it, expect } from "vitest";
import {
  isZipFile,
  extractImagesFromZip,
  prepareUploadFiles,
  safeZipImageName
} from "./upload-utils";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_FILES, MAX_ZIP_BYTES } from "./upload-limits";
import JSZip from "jszip";

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const GIF_BYTES = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0]);
const WEBP_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

async function zipFileFrom(entries: Record<string, Uint8Array | string>, name = "photos.zip") {
  const zip = new JSZip();
  for (const [entryName, data] of Object.entries(entries)) {
    zip.file(entryName, data);
  }
  const zipBlob = await zip.generateAsync({ type: "blob" });
  return new File([zipBlob], name, { type: "application/zip" });
}

/** Build a stored zip that keeps literal entry names JSZip would otherwise rewrite. */
function storedZipFile(entries: { name: string; data: Uint8Array }[], name = "raw.zip") {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const data = Buffer.from(entry.data);
    const crc = crc32(data) >>> 0;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const localFull = Buffer.concat([local, nameBuf, data]);
    locals.push(localFull);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, nameBuf]));
    offset += localFull.length;
  }

  const localBuf = Buffer.concat(locals);
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(localBuf.length, 16);

  return new File([Buffer.concat([localBuf, centralBuf, eocd])], name, { type: "application/zip" });
}

describe("upload-utils", () => {
  describe("isZipFile", () => {
    it("returns true for application/zip MIME type", () => {
      const file = new File(["test"], "test.zip", { type: "application/zip" });
      expect(isZipFile(file)).toBe(true);
    });

    it("returns true for application/x-zip-compressed MIME type", () => {
      const file = new File(["test"], "test.zip", { type: "application/x-zip-compressed" });
      expect(isZipFile(file)).toBe(true);
    });

    it("returns true for files ending with .zip", () => {
      const file = new File(["test"], "archive.zip", { type: "application/octet-stream" });
      expect(isZipFile(file)).toBe(true);
    });

    it("returns true for files ending with .ZIP (case insensitive)", () => {
      const file = new File(["test"], "ARCHIVE.ZIP", { type: "application/octet-stream" });
      expect(isZipFile(file)).toBe(true);
    });

    it("returns false for image files", () => {
      const file = new File(["test"], "image.jpg", { type: "image/jpeg" });
      expect(isZipFile(file)).toBe(false);
    });

    it("returns false for other file types", () => {
      const file = new File(["test"], "document.pdf", { type: "application/pdf" });
      expect(isZipFile(file)).toBe(false);
    });
  });

  describe("safeZipImageName", () => {
    it("returns the basename for nested image paths", () => {
      expect(safeZipImageName("album/day1/photo.jpg")).toBe("photo.jpg");
    });

    it("rejects traversal, absolute, hidden, and non-image names", () => {
      expect(safeZipImageName("../secret.jpg")).toBeNull();
      expect(safeZipImageName("album/../../secret.jpg")).toBeNull();
      expect(safeZipImageName("/abs/photo.jpg")).toBeNull();
      expect(safeZipImageName("C:/windows/photo.jpg")).toBeNull();
      expect(safeZipImageName("folder/.hidden.jpg")).toBeNull();
      expect(safeZipImageName("__MACOSX/photo.jpg")).toBeNull();
      expect(safeZipImageName("notes.txt")).toBeNull();
    });

    it("normalizes backslash separators before checking the path", () => {
      expect(safeZipImageName("album\\photo.jpg")).toBe("photo.jpg");
      expect(safeZipImageName("..\\secret.jpg")).toBeNull();
    });
  });

  describe("extractImagesFromZip", () => {
    it("extracts JPG images from zip", async () => {
      const zipFile = await zipFileFrom({
        "photo1.jpg": JPEG_BYTES,
        "photo2.jpg": JPEG_BYTES
      });

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(2);
      expect(images[0].name).toBe("photo1.jpg");
      expect(images[1].name).toBe("photo2.jpg");
    });

    it("extracts PNG images from zip", async () => {
      const zipFile = await zipFileFrom({ "screenshot.png": PNG_BYTES }, "images.zip");
      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(1);
      expect(images[0].name).toBe("screenshot.png");
    });

    it("extracts multiple image formats from zip", async () => {
      const zipFile = await zipFileFrom({
        "photo.jpg": JPEG_BYTES,
        "graphic.png": PNG_BYTES,
        "animation.gif": GIF_BYTES,
        "modern.webp": WEBP_BYTES
      }, "mixed.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(4);
    });

    it("ignores non-image files in zip", async () => {
      const zipFile = await zipFileFrom({
        "photo.jpg": JPEG_BYTES,
        "document.pdf": "fake-pdf",
        "readme.txt": "fake-txt"
      }, "mixed.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(1);
      expect(images[0].name).toBe("photo.jpg");
    });

    it("extracts nested images using a basename only", async () => {
      const zipFile = await zipFileFrom({
        "subfolder/photo.jpg": JPEG_BYTES
      }, "nested.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(1);
      expect(images[0].name).toBe("photo.jpg");
    });

    it("ignores __MACOSX metadata folder", async () => {
      const zipFile = await zipFileFrom({
        "photo.jpg": JPEG_BYTES,
        "__MACOSX/._photo.jpg": JPEG_BYTES
      }, "mac.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(1);
      expect(images[0].name).toBe("photo.jpg");
    });

    it("ignores hidden files in any folder", async () => {
      const zipFile = await zipFileFrom({
        "photo.jpg": JPEG_BYTES,
        ".DS_Store": "mac-metadata",
        ".hidden.jpg": JPEG_BYTES,
        "album/.hidden.jpg": JPEG_BYTES
      }, "hidden.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(1);
      expect(images[0].name).toBe("photo.jpg");
    });

    it("skips traversal entries instead of extracting them", async () => {
      const zipFile = storedZipFile([
        { name: "photo.jpg", data: JPEG_BYTES },
        { name: "../escape.jpg", data: JPEG_BYTES },
        { name: "album/../../escape2.jpg", data: JPEG_BYTES }
      ], "slip.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(1);
      expect(images[0].name).toBe("photo.jpg");
    });

    it("skips entries whose bytes are not a real image", async () => {
      const zipFile = await zipFileFrom({
        "photo.jpg": JPEG_BYTES,
        "fake.jpg": "not-an-image"
      }, "spoof.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(1);
      expect(images[0].name).toBe("photo.jpg");
    });

    it("handles files without extensions", async () => {
      const zipFile = await zipFileFrom({
        "photo.jpg": JPEG_BYTES,
        noextension: "some-data"
      }, "test.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(1);
      expect(images[0].name).toBe("photo.jpg");
    });

    it("handles case-insensitive extensions", async () => {
      const zipFile = await zipFileFrom({
        "PHOTO.JPG": JPEG_BYTES,
        "image.PNG": PNG_BYTES,
        "graphic.GIF": GIF_BYTES
      }, "uppercase.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(3);
    });

    it("sets MIME types from magic bytes rather than the extension", async () => {
      const zipFile = await zipFileFrom({
        "photo.jpg": PNG_BYTES
      }, "mismatch.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(1);
      expect(images[0].type).toBe("image/png");
    });

    it("returns empty array for zip with no images", async () => {
      const zipFile = await zipFileFrom({
        "document.pdf": "fake-pdf",
        "readme.txt": "fake-txt"
      }, "no-images.zip");

      const images = await extractImagesFromZip(zipFile);
      expect(images).toHaveLength(0);
    });

    it("rejects zip files over the compressed size limit", async () => {
      const zipFile = await zipFileFrom({ "photo.jpg": JPEG_BYTES });
      Object.defineProperty(zipFile, "size", { value: MAX_ZIP_BYTES + 1 });
      await expect(extractImagesFromZip(zipFile)).rejects.toThrow(/size limit/);
    });

    it("aborts when a zip entry exceeds the per-file size limit", async () => {
      const zipFile = await zipFileFrom({
        "huge.jpg": new Uint8Array(MAX_UPLOAD_BYTES + 1)
      }, "bomb.zip");
      await expect(extractImagesFromZip(zipFile)).rejects.toThrow(/size limit/);
    });

    it("rejects zips with too many image entries", async () => {
      const entries: Record<string, Uint8Array> = {};
      for (let index = 0; index < MAX_UPLOAD_FILES + 1; index++) {
        entries[`photo-${index}.jpg`] = JPEG_BYTES;
      }
      const zipFile = await zipFileFrom(entries, "many.zip");
      await expect(extractImagesFromZip(zipFile)).rejects.toThrow(/too many images/);
    });
  });

  describe("prepareUploadFiles", () => {
    it("returns image files and extracted zip images", async () => {
      const zipFile = await zipFileFrom({ "photo.jpg": JPEG_BYTES });
      const extra = new File([PNG_BYTES], "extra.png", { type: "image/png" });

      const result = await prepareUploadFiles([extra, zipFile]);
      expect(result).toEqual({
        ok: true,
        files: expect.arrayContaining([
          expect.objectContaining({ name: "extra.png" }),
          expect.objectContaining({ name: "photo.jpg" })
        ]),
        extractedCount: 1
      });
    });

    it("rejects files over the upload size limit", async () => {
      const oversized = new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], "huge.jpg", {
        type: "image/jpeg"
      });
      const result = await prepareUploadFiles([oversized]);
      expect(result).toEqual({
        ok: false,
        reason: "oversized",
        oversizedNames: ["huge.jpg"]
      });
    });

    it("returns zip when extraction fails", async () => {
      const zipFile = new File(["not-a-zip"], "broken.zip", { type: "application/zip" });
      await expect(prepareUploadFiles([zipFile])).resolves.toEqual({
        ok: false,
        reason: "zip"
      });
    });

    it("maps oversized zip entries to the oversized result", async () => {
      const zipFile = await zipFileFrom({
        "huge.jpg": new Uint8Array(MAX_UPLOAD_BYTES + 1)
      }, "bomb.zip");
      await expect(prepareUploadFiles([zipFile])).resolves.toEqual({
        ok: false,
        reason: "oversized",
        oversizedNames: ["huge.jpg"]
      });
    });

    it("rejects selections with too many files", async () => {
      const files = Array.from({ length: MAX_UPLOAD_FILES + 1 }, (_, index) => {
        return new File([JPEG_BYTES], `photo-${index}.jpg`, { type: "image/jpeg" });
      });
      await expect(prepareUploadFiles(files)).resolves.toEqual({
        ok: false,
        reason: "too-many"
      });
    });
  });
});
