import { randomUUID } from "crypto";
import { NextResponse } from "next/server";

import { errorResponse, getAuthUser, parseId } from "@/lib/api-utils";
import { serializeImage } from "@/lib/serializers";
import { getImageById, updateImage } from "@/services/images";
import { deleteObjects, putObject } from "@/lib/s3";
import { processImage } from "@/lib/image-processing";
import {
  extensionForSharpFormat,
  isAllowedDeclaredImageType,
  sniffImageMime
} from "@/lib/image-bytes";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
import { revalidatePublicContent } from "@/lib/revalidate-public";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ imageID: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return errorResponse("unauthorized", 401);
  }

  const { imageID } = await params;
  const id = parseId(imageID);
  if (!id) {
    return errorResponse("invalid image id", 400);
  }

  const row = await getImageById(id);
  if (!row) {
    return errorResponse("image not found", 404);
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return errorResponse("file is required", 400);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return errorResponse("file exceeds max size", 400);
  }
  if (!isAllowedDeclaredImageType(file.type)) {
    return errorResponse("unsupported file type", 400);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!sniffImageMime(buffer)) {
    return errorResponse("unsupported file type", 400);
  }

  let processed;
  try {
    processed = await processImage(buffer);
  } catch {
    return errorResponse("unsupported file type", 400);
  }

  const ext = extensionForSharpFormat(processed.format);
  if (!ext) {
    return errorResponse("unsupported file type", 400);
  }

  const uuid = randomUUID();
  const keyThumb = `uploads/${uuid}/thumb.jpg`;
  const keyLarge = `uploads/${uuid}/large.jpg`;
  const keyOriginal = `uploads/${uuid}/original${ext}`;

  const oldKeys: string[] = [];
  for (const key of [row.s3Key, row.s3KeyThumb, row.s3KeyLarge, row.s3KeyOriginal]) {
    if (key && typeof key === "string") {
      oldKeys.push(key.replace(/^\//, ""));
    }
  }

  const newKeys = [keyThumb, keyLarge, keyOriginal];
  let committed = false;
  try {
    await putObject({
      key: keyThumb,
      body: processed.thumb.buffer,
      contentType: "image/jpeg"
    });
    await putObject({
      key: keyLarge,
      body: processed.large.buffer,
      contentType: "image/jpeg"
    });
    await putObject({
      key: keyOriginal,
      body: processed.original.buffer,
      contentType: processed.original.contentType
    });

    const updated = await updateImage(id, {
      s3Key: keyLarge,
      s3KeyThumb: keyThumb,
      s3KeyLarge: keyLarge,
      s3KeyOriginal: keyOriginal,
      width: processed.large.width,
      height: processed.large.height,
      lqip: processed.lqip
    });
    if (!updated) {
      throw new Error("image not found");
    }
    committed = true;
    revalidatePublicContent();

    if (oldKeys.length > 0) {
      try {
        await deleteObjects(oldKeys);
      } catch (cleanupError) {
        console.error("Failed to delete replaced image objects:", cleanupError);
      }
    }

    return NextResponse.json(serializeImage(updated));
  } catch (err) {
    if (!committed) {
      try {
        await deleteObjects(newKeys);
      } catch {
        // best effort — the replacement was not committed
      }
    }
    const message = err instanceof Error ? err.message : "replace failed";
    return errorResponse(message, 500);
  }
}
