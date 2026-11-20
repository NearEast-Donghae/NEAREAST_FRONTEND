"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ImagePlus, Search, X } from "lucide-react";
import { PhotoCard } from "./photo-card";
import { SceneUpload } from "./scene-upload";
import type { Photo, PhotoCategory } from "@/lib/neareast-data";
import { allItems } from "@/lib/neareast-api";
import { SimilarPhotos } from "./similar-photos";
import { countPhotoLikes } from "@/lib/photo-likes";
import { buildRelatedChips, hasAllLabels, matchesSearch, type RefineChip, type TagNames } from "@/lib/photo-chips";
import styles from "./journal.module.css";

// journal.module.css의 .masonry 단 수(넓은 화면 4단, 1200px 이하 3단, 950px 이하 2단)와 같게 맞춘다
const COLUMN_LAYOUTS: { query: string; columnCount: number }[] = [
  { query: "(max-width: 950px)", columnCount: 2 },
  { query: "(max-width: 1200px)", columnCount: 3 },
];
const WIDE_COLUMN_COUNT = 4;

function useGalleryColumnCount(): number {
  const [columnCount, setColumnCount] = useState(WIDE_COLUMN_COUNT);

  useEffect(() => {
    const layouts = COLUMN_LAYOUTS.map((layout) => ({ ...layout, media: window.matchMedia(layout.query) }));
    const updateColumnCount = () => {
      setColumnCount(layouts.find((layout) => layout.media.matches)?.columnCount ?? WIDE_COLUMN_COUNT);
    };

    updateColumnCount();
    layouts.forEach((layout) => layout.media.addEventListener("change", updateColumnCount));
    return () => layouts.forEach((layout) => layout.media.removeEventListener("change", updateColumnCount));
  }, []);

  return columnCount;
}

type BackendTag = { id: string; name: string };

/** 태그 id를 화면 이름으로 바꾸는 사전 — 불러오지 못해도 id 그대로 보여 주며 탐색은 계속된다 */
function useTagNames(): TagNames {
  const [tagNames, setTagNames] = useState<TagNames>(new Map());

  useEffect(() => {
    let isCancelled = false;
    allItems<BackendTag>("/tags")
      .then((tags) => {
        if (!isCancelled) setTagNames(new Map(tags.map((tag) => [tag.id, tag.name])));
      })
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, []);

  return tagNames;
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
          {column.map(({ photo, rank }) => renderCard(photo, rank))}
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
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]),
    [isTasteOnly, setIsTasteOnly] = useState(false),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState<"all" | "popular">("all"),
    [uploadOpen, setUploadOpen] = useState(false);
  const tagNames = useTagNames();
  const likedIds = new Set(likes);
  const countLikes = (id: string) => countPhotoLikes(id, [...scenes, ...photos]);
  const filtered = [...scenes, ...photos].filter(
    (photo) =>
      matchesSearch(photo, query, tagNames) &&
      hasAllLabels(photo, selectedLabels, tagNames) &&
      (!isTasteOnly || tastes.includes(photo.category)),
  );
  if (sort === "popular") filtered.sort((a, b) => countLikes(b.id) - countLikes(a.id));
  const relatedChips = buildRelatedChips(filtered, tagNames, [...selectedLabels, query.trim()]);
  const hasRefinement = selectedLabels.length > 0 || isTasteOnly;

  const addLabel = (label: string) => setSelectedLabels((labels) => [...labels, label]);
  const removeLabel = (label: string) => setSelectedLabels((labels) => labels.filter((selected) => selected !== label));
  const resetRefinement = () => {
    setSelectedLabels([]);
    setIsTasteOnly(false);
  };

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
      <h1 className="sr-only">동해 사진 탐색</h1>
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
        <div className={styles.searchBlock}>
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
          <RefineChips
            selectedLabels={selectedLabels}
            relatedChips={relatedChips}
            hasRefinement={hasRefinement}
            showTasteChip={tastes.length > 0}
            isTasteOnly={isTasteOnly}
            onToggleTaste={() => setIsTasteOnly((isOn) => !isOn)}
            onAddLabel={addLabel}
            onRemoveLabel={removeLabel}
            onReset={resetRefinement}
          />
        </div>
        <div className={styles.index}>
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
                resetRefinement();
              }}
            >
              전체 사진 보기
            </button>
          </div>
        )}
      </section>
      {uploadOpen && <SceneUpload photos={photos} onClose={() => setUploadOpen(false)} onPost={async (scene, file) => {
        await onPost(scene, file);
        resetRefinement();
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

type RefineChipsProps = {
  selectedLabels: string[];
  relatedChips: RefineChip[];
  hasRefinement: boolean;
  showTasteChip: boolean;
  isTasteOnly: boolean;
  onToggleTaste: () => void;
  onAddLabel: (label: string) => void;
  onRemoveLabel: (label: string) => void;
  onReset: () => void;
};

/** 검색어 아래 칩: 고른 칩(누르면 빠짐) → 지금 결과에서 더 좁혀 갈 수 있는 연관 칩 순서로 놓는다 */
function RefineChips({
  selectedLabels,
  relatedChips,
  hasRefinement,
  showTasteChip,
  isTasteOnly,
  onToggleTaste,
  onAddLabel,
  onRemoveLabel,
  onReset,
}: RefineChipsProps) {
  return (
    <div className={styles.refineChips} role="group" aria-label="사진 좁혀 보기">
      <button type="button" className={styles.refineChip} aria-pressed={!hasRefinement} onClick={onReset}>
        전체
      </button>
      {showTasteChip && (
        <button type="button" className={styles.refineChip} aria-pressed={isTasteOnly} onClick={onToggleTaste}>
          내 취향
        </button>
      )}
      {selectedLabels.map((label) => (
        <button
          key={`selected-${label}`}
          type="button"
          className={styles.refineChip}
          aria-pressed="true"
          aria-label={`${label} 조건 빼기`}
          onClick={() => onRemoveLabel(label)}
        >
          {label} <X size={12} aria-hidden="true" />
        </button>
      ))}
      {relatedChips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          className={styles.refineChip}
          aria-pressed="false"
          onClick={() => onAddLabel(chip.label)}
        >
          {chip.thumbnail && (
            // 작은 미리보기라 next/image 최적화 없이 바로 쓴다
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.refineThumbnail} src={chip.thumbnail} alt="" loading="lazy" />
          )}
          {chip.label}
          <span className={styles.refineCount}>{chip.photoCount}</span>
        </button>
      ))}
    </div>
  );
}
