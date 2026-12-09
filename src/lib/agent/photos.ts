import { AgentApiError } from "./listing-api";

/**
 * Browser side of /api/agent/photos (worker/routes/agent.ts). A photo is resized and re-encoded here
 * before it is sent: that keeps the request small and drops the EXIF block (GPS location) the phone
 * wrote. The Worker strips metadata again, for anything that arrives another way.
 */

export const MAX_PHOTOS = 10;
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";
/** The longest side after resizing. */
const MAX_SIDE = 1600;

export type PhotoItem = {
  /** Stable React key. */
  key: string;
  /** The stored photo's id, once uploaded. */
  id: string | null;
  /** What the browser shows: an object URL of the resized file or of the stored photo. */
  url: string | null;
  state: "uploading" | "ready" | "error";
  error?: string;
};

const MESSAGES: Record<number, string> = {
  401: "代理密碼不正確。",
  409: "未儲存的相片太多，請先儲存樓盤。",
  413: "相片太大。",
  415: "只接受 JPEG、PNG 或 WebP 相片。",
  429: "上載太頻密，請一分鐘後再試。",
  503: "相片儲存暫時未開放。",
};

/** JPEG at most 1600px on its longest side, upright, with no metadata. */
export async function resizeForUpload(file: File): Promise<Blob> {
  if (!PHOTO_ACCEPT.split(",").includes(file.type)) throw new AgentApiError(415, MESSAGES[415]);
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new AgentApiError(415, "未能讀取這張相片。");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  // A transparent PNG would turn black as a JPEG.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new AgentApiError(415, "未能讀取這張相片。");
  return blob;
}

const header = (token: string) => {
  if (!/^[\x21-\x7e]+$/.test(token)) throw new AgentApiError(401, MESSAGES[401]);
  return `Bearer ${token}`;
};

export async function uploadPhoto(token: string, blob: Blob): Promise<{ id: string }> {
  const res = await fetch("/api/agent/photos", {
    method: "POST",
    cache: "no-store",
    headers: { authorization: header(token), "content-type": blob.type, accept: "application/json" },
    body: blob,
  });
  if (!res.ok) throw new AgentApiError(res.status, MESSAGES[res.status] ?? `上載失敗（${res.status}），請再試。`);
  return ((await res.json()) as { photo: { id: string } }).photo;
}

/** A stored photo as an object URL. The agent route serves it whatever the listing's status. */
export async function agentPhotoUrl(token: string, id: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(`/api/agent/photos/${encodeURIComponent(id)}`, { headers: { authorization: header(token) }, signal });
  if (!res.ok) throw new AgentApiError(res.status, MESSAGES[res.status] ?? "未能載入相片。");
  return URL.createObjectURL(await res.blob());
}

export const newKey = () => crypto.randomUUID();
