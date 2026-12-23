export type PendingFile = { id: string; file: File; preview: string };
export type UploadingFile = { id: string; file: File; progress: number };
export type BatchUpload = { completed: number; total: number; currentPercent: number };
