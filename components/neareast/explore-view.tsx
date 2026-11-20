"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ImagePlus, Search, X } from "lucide-react";
import { PhotoCard } from "./photo-card";
import { SceneUpload } from "./scene-upload";
import { SimilarPhotos } from "./similar-photos";
import {
  categories,
  type Photo,
  type PhotoCategory,
} from "@/lib/neareast-data";
import { countPhotoLikes } from "@/lib/photo-likes";
import styles from "./journal.module.css";


// journal.module.css의 .masonry 단 수(넓은 화면 3단, 950px 이하 2단)와 같게 맞춘다
const WIDE_COLUMN_COUNT = 3;
const NARROW_COLUMN_COUNT = 2;
const NARROW_LAYOUT_QUERY = "(max-width: 950px)";
// 전체 순서 화면(.masonry article:nth-child)과 같은 순서로 세로·가로·정사각 비율을 돌려 쓴다
const CARD_SHAPE_CLASSES = [styles.shapeTall, styles.shapeWide, styles.shapeSquare];

function useGalleryColumnCount(): number {
  const [columnCount, setColumnCount] = useState(WIDE_COLUMN_COUNT);

  useEffect(() => {
    const narrowLayout = window.matchMedia(NARROW_LAYOUT_QUERY);
    const updateColumnCount = () => setColumnCount(narrowLayout.matches ? NARROW_COLUMN_COUNT : WIDE_COLUMN_COUNT);

    updateColumnCount();
    narrowLayout.addEventListener("change", updateColumnCount);
    return () => narrowLayout.removeEventListener("change", updateColumnCount);
  }, []);

  return columnCount;
}

// 순위를 왼쪽부터 한 칸씩 번갈아 담아, 1·2·3위가 첫 줄에 나란히 오게 한다
function distributeByRank(rankedPhotos: Photo[], columnCount: number): { photo: Photo; rank: number }[][] {
  const columns: { photo: Photo; rank: number }[][] = Array.from({ length: columnCount }, () => []);
  rankedPhotos.forEach((photo, rank) => columns[rank % columnCount].push({ photo, rank }));
  return columns;
}

type RankedGalleryProps = {
  photos: Photo[];
  renderCard: (photo: Photo, index: number) => ReactNode;
};

/** 좋아요 순: 전체 순서와 같은 들쭉날쭉한 배치를 유지하면서 순위는 왼쪽 위부터 읽히게 한다 */
function RankedGallery({ photos: rankedPhotos, renderCard }: RankedGalleryProps) {
  const columnCount = useGalleryColumnCount();

  return (
    <div className={styles.rankedColumns}>
      {distributeByRank(rankedPhotos, columnCount).map((column, columnIndex) => (
        <div key={columnIndex} className={styles.rankedColumn}>
          {column.map(({ photo, rank }) => (
            <div key={photo.id} className={CARD_SHAPE_CLASSES[rank % CARD_SHAPE_CLASSES.length]}>
              {renderCard(photo, rank)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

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
  similarToTrip: Photo[];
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
  onCredits,
  similarToTrip,
}: Props) {
  const [filter, setFilter] = useState<string>("전체"),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState<"all" | "popular">("all"),
    [uploadOpen, setUploadOpen] = useState(false);
  const likedIds = new Set(likes);
  const countLikes = (id: string) => countPhotoLikes(id, [...scenes, ...photos]);
  const filtered = [...scenes, ...photos].filter(
    (p) =>
      (filter === "전체" ||
        filter === p.category ||
        (filter === "내 취향" && tastes.includes(p.category))) &&
      [p.location, p.displayTitle, p.category, ...p.tags]
        .join(" ")
        .includes(query.trim()),
  );
  if (sort === "popular") filtered.sort((a, b) => countLikes(b.id) - countLikes(a.id));

  const renderPhotoCard = (photo: Photo, index: number) => (
    <PhotoCard
      key={photo.id}
      photo={photo}
      index={index}
      selected={selectedIds.includes(photo.id)}
      liked={likedIds.has(photo.id)}
      likeCount={countLikes(photo.id)}
      onLike={() => onLike(photo.id)}
      saved={savedIds.includes(photo.id)}
      onOpen={onOpenPhoto}
      onSave={onToggleSave}
      onAdd={onToggleTrip}
    />
  );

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
        </div>
      </header>
      <SimilarPhotos title="담은 장면과 닮은 사진" photos={similarToTrip} layout="row" onOpen={onOpenPhoto} />
      <section aria-label="동해 사진 갤러리">
        <div className={styles.galleryTools}>
          <div className="filter-row" role="group" aria-label="사진 정렬">
            <button type="button" className={`filter-chip ${sort === "all" ? "is-active" : ""}`} aria-pressed={sort === "all"} onClick={() => setSort("all")}>전체 순서</button>
            <button type="button" className={`filter-chip ${sort === "popular" ? "is-active" : ""}`} aria-pressed={sort === "popular"} onClick={() => setSort("popular")}>좋아요 순</button>
          </div>
          <button type="button" className="button-primary" onClick={() => guard(() => setUploadOpen(true))}>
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
        {sort === "popular" ? (
          <RankedGallery photos={filtered} renderCard={renderPhotoCard} />
        ) : (
          <div className={styles.masonry}>
            {filtered.map((photo, index) => renderPhotoCard(photo, index))}
          </div>
        )}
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
      {uploadOpen && <SceneUpload photos={photos} onClose={() => setUploadOpen(false)} onPost={async (scene, file) => {
        await onPost(scene, file);
        setFilter("전체");
        setQuery("");
        setSort("all");
      }} />}
      <footer className="site-footer">
        <span className="footer-brand">NEAREAST</span>
        <button onClick={onCredits}>사진 출처와 이용조건</button>
      </footer>
    </main>
  );
}
