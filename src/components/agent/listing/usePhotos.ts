import { useCallback, useEffect, useRef, useState } from "react";
import { AgentApiError } from "@/lib/agent/listing-api";
import { agentPhotoUrl, MAX_PHOTOS, type PhotoItem, resizeForUpload, uploadPhoto } from "@/lib/agent/photos";

/**
 * The listing's photos while the agent edits it. Each one uploads as soon as it is added; removing or
 * reordering takes effect when the listing is saved. An upload never saved is deleted by the Worker
 * after a day.
 */
export function usePhotos(token: string) {
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const urls = useRef(new Set<string>());

  const track = (url: string) => {
    urls.current.add(url);
    return url;
  };
  useEffect(() => {
    const owned = urls.current;
    return () => owned.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const patch = (key: string, next: Partial<PhotoItem>) => setPhotos((list) => list.map((p) => (p.key === key ? { ...p, ...next } : p)));

  /** onRefused: the token stopped working (401). */
  const add = useCallback(
    (files: File[], onRefused: () => void) => {
      const items = files.map((): PhotoItem => ({ key: crypto.randomUUID(), id: null, url: null, state: "uploading" }));
      setPhotos((list) => [...list, ...items].slice(0, MAX_PHOTOS));
      files.forEach(async (file, index) => {
        const { key } = items[index];
        try {
          const blob = await resizeForUpload(file);
          patch(key, { url: track(URL.createObjectURL(blob)) });
          const { id } = await uploadPhoto(token, blob);
          patch(key, { id, state: "ready" });
        } catch (err) {
          if (err instanceof AgentApiError && err.status === 401) onRefused();
          patch(key, { state: "error", error: err instanceof AgentApiError ? err.message : "上載失敗，請再試。" });
        }
      });
    },
    [token],
  );

  /** A saved listing's photos, fetched with the token so a hidden listing's show too. */
  const load = useCallback(
    (ids: string[]) => {
      const items = ids.map((id): PhotoItem => ({ key: id, id, url: null, state: "ready" }));
      setPhotos(items);
      for (const item of items) {
        agentPhotoUrl(token, item.id!)
          .then((url) => patch(item.key, { url: track(url) }))
          .catch(() => patch(item.key, { error: "未能載入相片。" }));
      }
    },
    [token],
  );

  const remove = (key: string) => setPhotos((list) => list.filter((p) => p.key !== key));

  const move = (key: string, by: -1 | 1) =>
    setPhotos((list) => {
      const from = list.findIndex((p) => p.key === key);
      const to = from + by;
      if (from < 0 || to < 0 || to >= list.length) return list;
      const next = [...list];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });

  const ids = photos.filter((p) => p.state === "ready" && p.id).map((p) => p.id!);
  const uploading = photos.some((p) => p.state === "uploading");
  const failed = photos.some((p) => p.state === "error");
  return { photos, add, load, remove, move, ids, uploading, failed };
}
