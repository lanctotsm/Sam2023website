import { describe, expect, it } from "vitest";
import {
  extensionForSharpFormat,
  isAllowedDeclaredImageType,
  mimeForSharpFormat,
  sniffImageMime
} from "./image-bytes";

describe("image-bytes", () => {
  it("sniffs common image magic bytes", () => {
    expect(sniffImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBe("image/jpeg");
    expect(sniffImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImageMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe("image/gif");
    expect(
      sniffImageMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))
    ).toBe("image/webp");
    expect(sniffImageMime(new Uint8Array([0x42, 0x4d, 0x00]))).toBe("image/bmp");
  });

  it("rejects non-image bytes", () => {
    expect(sniffImageMime(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBeNull();
    expect(sniffImageMime(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });

  it("maps Sharp formats to safe original extensions", () => {
    expect(mimeForSharpFormat("jpeg")).toBe("image/jpeg");
    expect(extensionForSharpFormat("png")).toBe(".png");
    expect(extensionForSharpFormat("svg")).toBeNull();
  });

  it("allows empty or octet-stream declared types and rejects others", () => {
    expect(isAllowedDeclaredImageType("")).toBe(true);
    expect(isAllowedDeclaredImageType("application/octet-stream")).toBe(true);
    expect(isAllowedDeclaredImageType("image/jpeg")).toBe(true);
    expect(isAllowedDeclaredImageType("application/pdf")).toBe(false);
  });
});
