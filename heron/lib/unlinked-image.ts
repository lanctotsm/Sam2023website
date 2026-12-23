export type ImageKeyFields = {
  s3Key?: string | null;
  s3KeyThumb?: string | null;
  s3KeyLarge?: string | null;
  s3KeyOriginal?: string | null;
};

export function imageObjectKeys(row: ImageKeyFields): string[] {
  const keys = new Set<string>();
  for (const value of [row.s3Key, row.s3KeyThumb, row.s3KeyLarge, row.s3KeyOriginal]) {
    if (typeof value !== "string") continue;
    const key = value.replace(/^\//, "").trim();
    if (key) keys.add(key);
  }
  return [...keys];
}

/**
 * A key has to be specific enough to search for. Short keys count as in use,
 * because a substring match could be a coincidence. An empty key list is not a mention.
 */
export function contentMentionsImage(keys: string[], content: string): boolean {
  if (keys.some((key) => key.length < 12 || !key.includes("/"))) return true;
  return keys.some((key) => content.includes(key));
}

export function contentText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value == null) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}

export function removableObjectKeys(candidateKeys: string[], remainingRows: ImageKeyFields[]): string[] {
  const used = new Set(remainingRows.flatMap(imageObjectKeys));
  return candidateKeys.filter((key) => !used.has(key));
}
