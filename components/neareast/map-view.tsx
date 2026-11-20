"use client";
import { useRef, useEffect, useCallback } from "react";
import type { Place } from "@/lib/neareast-api";
import type { Photo } from "@/lib/neareast-data";
type Props = {
  photos: Photo[];
  places: Place[];
  selectedIds: string[];
  likes: string[];
  saved: string[];
  rail: boolean;
  initialId: string | null;
  onOpenPhoto: (p: Photo) => void;
  onToggleTrip: (p: Photo) => void;
  onSave: (p: Photo) => void;
  onLike: (id: string) => void;
};
export function MapView({
  photos,
  places,
  selectedIds,
  likes,
  saved,
  rail,
  initialId,
  onOpenPhoto,
  onToggleTrip,
  onSave,
  onLike,
}: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const sync = useCallback(
    (initial: string | null = null) =>
      frame.current?.contentWindow?.postMessage(
        {
          source: "neareast",
          photos,
          places,
          selected: selectedIds,
          likes,
          saved,
          rail,
          initial,
        },
        location.origin,
      ),
    [photos, places, selectedIds, likes, saved, rail],
  );
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (
        e.source !== frame.current?.contentWindow ||
        e.origin !== location.origin ||
        e.data?.source !== "concept-map"
      )
        return;
      if (e.data.action === "ready") {
        sync(initialId);
        return;
      }
      const p = photos.find((p) => p.id === e.data.id);
      if (!p) return;
      switch (e.data.action) {
        case "detail":
          onOpenPhoto(p);
          break;
        case "add-plan":
          onToggleTrip(p);
          break;
        case "save-photo":
          onSave(p);
          break;
        case "like":
          onLike(p.id);
          break;
      }
    }
    window.addEventListener("message", receive);
    sync();
    return () => window.removeEventListener("message", receive);
  }, [sync, initialId, photos, onOpenPhoto, onToggleTrip, onSave, onLike]);
  return (
    <main>
      <iframe
        className="concept-map-frame"
        title="사진에서 시작하는 여행 · 동해 개념도와 추천 사진"
        ref={frame}
        src="/neareast/concept.html"
        onLoad={() => sync(initialId)}
      />
    </main>
  );
}
