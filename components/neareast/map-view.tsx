"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Photo } from "@/lib/neareast-data";
import { PhotoCard } from "./photo-card";
const DonghaeMap = dynamic(() => import("./donghae-map"), {
  ssr: false,
  loading: () => <div className="map-loading">지도를 불러오는 중…</div>,
});
type Props = {
  photos: Photo[];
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
  const [focus, setFocus] = useState(initialId),
    [filter, setFilter] = useState(rail ? "철도" : "전체");
  useEffect(() => {
    setFocus(initialId);
  }, [initialId]);
  const mapped = photos.filter(
    (photo) =>
      Number.isFinite(photo.latitude) &&
      Number.isFinite(photo.longitude) &&
      (filter === "전체" || photo.category === filter),
  );
  const selected = mapped.find((photo) => photo.id === focus);
  const visible = selected
    ? [selected, ...mapped.filter((photo) => photo.id !== selected.id)]
    : mapped;
  return (
    <main className="page-shell">
      <div className="page-intro map-page-intro">
        <div>
          <span className="eyebrow">DONGHAE / MAP</span>
          <h1>사진 속 동해를 찾아서.</h1>
          <p>등록된 장소 위치를 확인하고 여행에 담아보세요.</p>
        </div>
      </div>
      <div className="filter-row">
        {["전체", "바다", "철도", "마을", "겨울"].map((category) => (
          <button
            key={category}
            className={`filter-chip ${filter === category ? "is-active" : ""}`}
            aria-pressed={filter === category}
            onClick={() => setFilter(category)}
          >
            {category}
          </button>
        ))}
      </div>
      <div className="map-explorer">
        <div className="map-stage">
          <DonghaeMap
            photos={mapped}
            selectedId={focus}
            onSelect={(photo) => setFocus(photo.id)}
          />
        </div>
        <div
          className="map-side-panel"
          style={{ maxHeight: "75vh", overflowY: "auto", gap: 20 }}
        >
          <p>
            {mapped.length}개의 사진 · 위치 미등록 사진은 지도에서 제외됩니다.
          </p>
          {visible.map((photo, index) => (
            <PhotoCard
              key={photo.id}
              photo={photo}
              index={index}
              selected={selectedIds.includes(photo.id)}
              liked={likes.includes(photo.id)}
              likeCount={photo.apiLikeCount ?? 0}
              saved={saved.includes(photo.id)}
              onLike={() => onLike(photo.id)}
              onOpen={onOpenPhoto}
              onSave={onSave}
              onAdd={onToggleTrip}
            />
          ))}
        </div>
      </div>
    </main>
  );
}
