import { NextResponse } from "next/server";
import { errorResponse, getAuthUser } from "@/lib/api-utils";
import { serializeImage } from "@/lib/serializers";
import { revalidatePublicContent } from "@/lib/revalidate-public";
import { deleteObjects } from "@/lib/s3";
import { removableObjectKeys } from "@/lib/unlinked-image";
import { deleteUnlinkedImage, getUnlinkedImages, listImageObjectKeys } from "@/services/images";

const MAX_IDS = 200;

export async function GET() {
  const user = await getAuthUser();
  if (!user) return errorResponse("unauthorized", 401);

  const rows = await getUnlinkedImages();
  return NextResponse.json(rows.map(serializeImage));
}

export async function POST(request: Request) {
  const user = await getAuthUser();
  if (!user) return errorResponse("unauthorized", 401);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse("ids must be an array of positive integers", 400);
  }
  const ids = parseIds(payload);
  if (!ids) return errorResponse("ids must be 1 to 200 positive integers", 400);

  const deleted: number[] = [];
  const skipped: number[] = [];
  const storageFailed: number[] = [];
  for (const id of ids) {
    const keys = deleteUnlinkedImage(id);
    if (!keys) {
      skipped.push(id);
      continue;
    }
    const removable = removableObjectKeys(keys, listImageObjectKeys());
    if (removable.length === 0) {
      deleted.push(id);
      continue;
    }
    try {
      await deleteObjects(removable);
      deleted.push(id);
    } catch (error) {
      console.error("Failed to delete unlinked image objects:", error);
      storageFailed.push(id);
    }
  }

  if (deleted.length > 0 || storageFailed.length > 0) revalidatePublicContent();
  return NextResponse.json({ deleted, skipped, storage_failed: storageFailed });
}

function parseIds(payload: unknown): number[] | null {
  if (!payload || typeof payload !== "object" || !("ids" in payload)) return null;
  const ids = (payload as { ids?: unknown }).ids;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_IDS) return null;
  if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) return null;
  return [...new Set(ids as number[])];
}
