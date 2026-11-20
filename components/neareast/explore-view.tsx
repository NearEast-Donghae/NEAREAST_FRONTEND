"use client";
import { useState } from "react";
import { ImagePlus, MapPin, Search, X } from "lucide-react";
import { PhotoCard } from "./photo-card";
import { SceneUpload } from "./scene-upload";
import {
  categories,
  type Photo,
  type PhotoCategory,
} from "@/lib/neareast-data";
import styles from "./journal.module.css";

type Props = {
  photos: Photo[];
  scenes: Photo[];
  likes: string[];
  onLike: (id: string) => void;
  guard: (fn: () => void) => void;
  onPost: (scene: Omit<Photo, "image">, file: File) => Promise<void>;
  savedIds: string[];
  selectedIds: string[];
  tastes: PhotoCategory[];
  onOpenPhoto: (p: Photo) => void;
  onToggleSave: (p: Photo) => void;
  onToggleTrip: (p: Photo) => void;
  onNavigate: (s: "map" | "planner") => void;
  onCredits: () => void;
};
export function ExploreView({
  photos,
  scenes,
  likes,
  onLike,
  guard,
  onPost,
  savedIds,
  selectedIds,
  tastes,
  onOpenPhoto,
  onToggleSave,
  onToggleTrip,
  onNavigate,
  onCredits,
}: Props) {
  const [filter, setFilter] = useState<string>("전체"),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState<"all" | "popular">("all"),
    [uploadOpen, setUploadOpen] = useState(false);
  const likedIds = new Set(likes);
  const countLikes = (id: string) =>
    photos.find((photo) => photo.id === id)?.apiLikeCount ?? 0;
  const filtered = [...scenes, ...photos].filter(
    (p) =>
      (filter === "전체" ||
        filter === p.category ||
        (filter === "내 취향" && tastes.includes(p.category))) &&
      [p.location, p.displayTitle, p.category, ...p.tags]
        .join(" ")
        .includes(query.trim()),
  );
  if (sort === "popular")
    filtered.sort((a, b) => countLikes(b.id) - countLikes(a.id));

  return (
    <main className="page-shell">
      <header className={styles.head}>
        <div className={styles.folio}>
          <span>DONGHAE FIELD JOURNAL</span>
          <span>VOL. 01 &nbsp; / &nbsp; PHOTO ARCHIVE</span>
        </div>
        <div className={styles.intro}>
          <div>
            <small className="eyebrow">01 &nbsp; / &nbsp; DISCOVER</small>
            <h1>
              동해의 장면들<span>.</span>
            </h1>
            <p>마음에 드는 사진을 열고, 그 장소에서 여행을 시작하세요.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="button-primary"
              onClick={() => onNavigate("planner")}
            >
              Neary 플래너 열기 ↗
            </button>
            <button className="button-quiet" onClick={() => onNavigate("map")}>
              <MapPin size={16} /> 지도 보기
            </button>
          </div>
        </div>
      </header>
      <section aria-label="동해 사진 갤러리">
        <div className={styles.galleryTools}>
          <div className="filter-row" role="group" aria-label="사진 정렬">
            <button
              type="button"
              className={`filter-chip ${sort === "all" ? "is-active" : ""}`}
              aria-pressed={sort === "all"}
              onClick={() => setSort("all")}
            >
              전체 순서
            </button>
            <button
              type="button"
              className={`filter-chip ${sort === "popular" ? "is-active" : ""}`}
              aria-pressed={sort === "popular"}
              onClick={() => setSort("popular")}
            >
              좋아요 순
            </button>
          </div>
          <button
            type="button"
            className="button-primary"
            onClick={() => guard(() => setUploadOpen(true))}
          >
            <ImagePlus size={16} aria-hidden="true" /> 나의 장면 올리기
          </button>
        </div>
        <div className="gallery-controls">
          <div className="filter-row">
            {[...categories, ...(tastes.length ? ["내 취향"] : [])].map((c) => (
              <button
                key={c}
                aria-pressed={filter === c}
                className={`filter-chip ${filter === c ? "is-active" : ""}`}
                onClick={() => setFilter(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <label className="search-field">
            <Search />
            <input
              aria-label="장소명 또는 풍경 유형"
              placeholder="장소명 또는 풍경 유형"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button aria-label="검색어 지우기" onClick={() => setQuery("")}>
                <X />
              </button>
            )}
          </label>
        </div>
        <div className={styles.index}>
          <span>PHOTOGRAPHIC INDEX</span>
          <span aria-live="polite">
            {filtered.length.toString().padStart(2, "0")} 장면
          </span>
        </div>
        <div
          className={`${styles.masonry}${sort === "popular" ? ` ${styles.ranked}` : ""}`}
        >
          {filtered.map((p, i) => (
            <PhotoCard
              key={p.id}
              photo={p}
              index={i}
              selected={selectedIds.includes(p.userScene?.placeId ?? p.id)}
              liked={likedIds.has(p.id)}
              likeCount={countLikes(p.id)}
              onLike={() => onLike(p.id)}
              saved={savedIds.includes(p.id)}
              onOpen={onOpenPhoto}
              onSave={onToggleSave}
              onAdd={onToggleTrip}
            />
          ))}
        </div>
        {!filtered.length && (
          <div className="gallery-empty">
            <strong>일치하는 장면이 없어요.</strong>
            <button
              className="button-quiet"
              onClick={() => {
                setQuery("");
                setFilter("전체");
              }}
            >
              전체 사진 보기
            </button>
          </div>
        )}
      </section>
      {uploadOpen && (
        <SceneUpload
          photos={photos}
          onClose={() => setUploadOpen(false)}
          onPost={async (scene, file) => {
            await onPost(scene, file);
            setFilter("전체");
            setQuery("");
            setSort("all");
          }}
        />
      )}
      <footer className="site-footer">
        <span className="footer-brand">NEAREAST</span>
        <button onClick={onCredits}>사진 출처와 이용조건</button>
      </footer>
    </main>
  );
}
