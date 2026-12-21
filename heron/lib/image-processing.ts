import sharp from "sharp";
import { mimeForSharpFormat } from "@/lib/image-bytes";

// The deploy target is a memory-constrained instance.
// libvips defaults to caching decoded pixel buffers across operations and
// will happily spin up one worker thread per CPU core; on a small box a
// single large upload processed with several concurrent requests can exceed
// available RAM and get OOM-killed. Capping both keeps peak memory bounded
// at the cost of some throughput, which is the right trade-off here.
sharp.concurrency(1);
sharp.cache({ memory: 32, files: 0, items: 100 });

const THUMB_MAX_EDGE = 400;
const THUMB_QUALITY = 80;
const LARGE_MAX_MP = 25;
const LARGE_QUALITY = 85;
const LQIP_MAX_EDGE = 24;
const LQIP_QUALITY = 40;
const MAX_INPUT_PIXELS = 50_000_000;

const SHARP_INPUT_OPTIONS = {
  failOn: "truncated" as const,
  limitInputPixels: MAX_INPUT_PIXELS
};

function getLargeMaxDimension(): number {
  const mp = Number(process.env.LARGE_IMAGE_MAX_MP) || LARGE_MAX_MP;
  return Math.floor(Math.sqrt(mp * 1_000_000));
}

export type ProcessedImage = {
  format: string;
  thumb: { buffer: Buffer; width: number; height: number };
  large: { buffer: Buffer; width: number; height: number };
  original: { buffer: Buffer; width: number; height: number; contentType: string };
  /** Base64 WebP data URI, small enough to inline as a blur-up placeholder. */
  lqip: string;
};

function openImage(input: Buffer) {
  return sharp(input, SHARP_INPUT_OPTIONS);
}

/**
 * Build a tiny inlinable placeholder. Kept as a data URI rather than a blurhash
 * so the client needs no decoder - it goes straight into a background-image.
 */
export async function generateLqip(input: Buffer): Promise<string> {
  const buffer = await openImage(input)
    .resize(LQIP_MAX_EDGE, LQIP_MAX_EDGE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: LQIP_QUALITY, smartSubsample: true })
    .toBuffer();
  return `data:image/webp;base64,${buffer.toString("base64")}`;
}

/**
 * Process an image buffer into thumb (max 400px), large (cap 25MP), and original.
 * Thumb and large are JPEG; original keeps original format.
 */
export async function processImage(input: Buffer): Promise<ProcessedImage> {
  const meta = await openImage(input).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  const format = meta.format as string | undefined;
  const originalContentType = mimeForSharpFormat(format);
  if (!format || !originalContentType) {
    throw new Error("unsupported image format");
  }

  const thumb = await openImage(input)
    .resize(THUMB_MAX_EDGE, THUMB_MAX_EDGE, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: THUMB_QUALITY })
    .toBuffer();
  const thumbMeta = await sharp(thumb).metadata();

  const largeMax = getLargeMaxDimension();
  const largePipeline = openImage(input);
  const needsResize =
    width > largeMax || height > largeMax || (width * height > LARGE_MAX_MP * 1_000_000);
  const largeBuffer = needsResize
    ? await largePipeline
        .resize(largeMax, largeMax, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: LARGE_QUALITY })
        .toBuffer()
    : await largePipeline.jpeg({ quality: LARGE_QUALITY }).toBuffer();
  const largeMeta = await sharp(largeBuffer).metadata();

  const lqip = await generateLqip(input);

  return {
    format,
    lqip,
    thumb: {
      buffer: thumb,
      width: thumbMeta.width ?? 0,
      height: thumbMeta.height ?? 0
    },
    large: {
      buffer: largeBuffer,
      width: largeMeta.width ?? width,
      height: largeMeta.height ?? height
    },
    original: {
      // Passed through rather than copied: callers only upload it, and a copy
      // doubles peak memory for a file that may be tens of megabytes.
      buffer: input,
      width,
      height,
      contentType: originalContentType
    }
  };
}

/** Rotate image buffer by 90, 180, or 270 degrees. Returns new buffer. */
export async function rotateImage(input: Buffer, degrees: 90 | 180 | 270): Promise<Buffer> {
  return openImage(input).rotate(degrees).toBuffer();
}
