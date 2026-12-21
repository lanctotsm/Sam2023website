import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { generateLqip, processImage, rotateImage } from "./image-processing";

describe("lib/image-processing", () => {
  async function createSmallJpeg(width: number, height: number): Promise<Buffer> {
    return sharp({
      create: {
        width,
        height,
        channels: 3,
        background: { r: 255, g: 0, b: 0 }
      }
    })
      .jpeg({ quality: 90 })
      .toBuffer();
  }

  it("rejects buffers that are not a supported image", async () => {
    await expect(processImage(Buffer.from("not-an-image"))).rejects.toThrow();
  });

  it("returns thumb, large, and original with correct shape", async () => {
    const input = await createSmallJpeg(100, 80);
    const result = await processImage(input);
    expect(result.format).toBe("jpeg");

    expect(result.thumb).toBeDefined();
    expect(result.thumb.buffer).toBeInstanceOf(Buffer);
    expect(result.thumb.buffer.length).toBeGreaterThan(0);
    expect(typeof result.thumb.width).toBe("number");
    expect(typeof result.thumb.height).toBe("number");

    expect(result.large).toBeDefined();
    expect(result.large.buffer).toBeInstanceOf(Buffer);
    expect(result.large.buffer.length).toBeGreaterThan(0);
    expect(result.large.width).toBe(100);
    expect(result.large.height).toBe(80);

    expect(result.original).toBeDefined();
    expect(result.original.buffer).toEqual(input);
    expect(result.original.contentType).toBe("image/jpeg");
    expect(result.original.width).toBe(100);
    expect(result.original.height).toBe(80);
  });

  it("thumb dimensions do not exceed 400px on long edge", async () => {
    const input = await createSmallJpeg(800, 600);
    const result = await processImage(input);

    expect(result.thumb.width).toBeLessThanOrEqual(400);
    expect(result.thumb.height).toBeLessThanOrEqual(400);
    expect(result.thumb.buffer.length).toBeGreaterThan(0);
  });

  it("large image is resized when over LARGE_IMAGE_MAX_MP cap", async () => {
    const orig = process.env.LARGE_IMAGE_MAX_MP;
    process.env.LARGE_IMAGE_MAX_MP = "0.0001";
    try {
      const input = await createSmallJpeg(200, 200);
      const result = await processImage(input);
      const maxDim = Math.floor(Math.sqrt(0.0001 * 1_000_000));
      expect(result.large.width).toBeLessThanOrEqual(maxDim);
      expect(result.large.height).toBeLessThanOrEqual(maxDim);
    } finally {
      process.env.LARGE_IMAGE_MAX_MP = orig;
    }
  });

  it("processImage returns an inlinable lqip data URI", async () => {
    const input = await createSmallJpeg(800, 600);
    const result = await processImage(input);

    expect(result.lqip).toMatch(/^data:image\/webp;base64,/);
    // Small enough to inline in HTML for a whole album without bloating the page
    expect(result.lqip.length).toBeLessThan(2000);
  });

  it("generateLqip caps the long edge at 24px", async () => {
    const input = await createSmallJpeg(1200, 600);
    const lqip = await generateLqip(input);

    const base64 = lqip.replace(/^data:image\/webp;base64,/, "");
    const meta = await sharp(Buffer.from(base64, "base64")).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBeLessThanOrEqual(24);
    expect(meta.height).toBeLessThanOrEqual(24);
  });

  it("generateLqip preserves aspect ratio", async () => {
    const lqip = await generateLqip(await createSmallJpeg(1200, 400));
    const base64 = lqip.replace(/^data:image\/webp;base64,/, "");
    const meta = await sharp(Buffer.from(base64, "base64")).metadata();
    expect(meta.width).toBe(24);
    expect(meta.height).toBe(8);
  });

  it("rotateImage rotates buffer by 90 degrees", async () => {
    const input = await createSmallJpeg(100, 50);
    const rotated = await rotateImage(input, 90);
    expect(rotated).toBeInstanceOf(Buffer);
    expect(rotated.length).toBeGreaterThan(0);
    const meta = await sharp(rotated).metadata();
    expect(meta.width).toBe(50);
    expect(meta.height).toBe(100);
  });
});
