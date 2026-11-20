"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ImagePlus, Search, X } from "lucide-react";
import { PhotoCard } from "./photo-card";
import { PromoCard } from "./promo-card";
import { activePromotions, mixPromotions, type FeedItem } from "@/lib/promotions";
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

// 한꺼번에 화면에 들어온 카드끼리는 이 간격으로 차례차례 떠오른다 (너무 늦지 않게 8장까지만 늘린다)
const REVEAL_STAGGER_MS = 55;
const MAX_STAGGER_STEPS = 8;

/**
 * 스크롤해서 새로 들어온 카드에 data-revealed를 붙여 차례차례 떠오르게 한다.
 * class 대신 data 속성을 쓰는 이유: React가 className을 다시 그려도 지워지지 않아, 이미 나타난 카드가 다시 숨지 않는다.
 */
function revealCards(cards: HTMLElement[]): void {
  cards.forEach((card, order) => {
    card.style.setProperty("--reveal-delay", `${Math.min(order, MAX_STAGGER_STEPS) * REVEAL_STAGGER_MS}ms`);
    card.setAttribute("data-revealed", "");
  });
}

// 사진 수백 장을 다시 그리는 동안은 브라우저가 바빠 움직임이 늦게 시작된다.
// 그 사이 카드가 빈칸으로 보이지 않도록, 이미 화면에 있는 카드는 움직임 없이 바로 보여 준다
function showCardsImmediately(cards: HTMLElement[]): void {
  cards.forEach((card) => card.setAttribute("data-revealed", "instant"));
}

function isInViewport(card: HTMLElement): boolean {
  const box = card.getBoundingClientRect();
  return box.top < window.innerHeight && box.bottom > 0;
}

function useRevealOnScroll(containerRef: RefObject<HTMLDivElement | null>, revealKey: string): void {
  // 화면을 그리기 전에 실행해야, 정렬·칩을 바꾼 직후 지금 화면에 있는 카드들이 한순간도 빈칸으로 보이지 않는다
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const hiddenCards = [...container.querySelectorAll<HTMLElement>(".photo-card:not([data-revealed])")];
    const canObserve = "IntersectionObserver" in window;
    if (!canObserve) {
      hiddenCards.forEach((card) => card.setAttribute("data-revealed", ""));
      return;
    }

    showCardsImmediately(hiddenCards.filter(isInViewport));

    // 화면 아래 카드는 스크롤해서 들어올 때 차례차례 나타난다
    const observer = new IntersectionObserver((entries) => {
      const enteringCards = entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target as HTMLElement);
      revealCards(enteringCards);
      enteringCards.forEach((card) => observer.unobserve(card));
    }, { rootMargin: "0px 0px -40px 0px" });

    hiddenCards.filter((card) => !card.hasAttribute("data-revealed")).forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [containerRef, revealKey]);
}

type BackendTag = { id: string; name: string };

// 사진 수백 장을 함께 불러오는 동안 태그 요청이 뒤로 밀려 몇 초 걸리므로, 한 번 받은 이름은 탭을 닫을 때까지 기억한다
const TAG_NAMES_CACHE_KEY = "neareast.tagNames.v1";

function readCachedTagNames(): TagNames | null {
  try {
    const cached = window.sessionStorage.getItem(TAG_NAMES_CACHE_KEY);
    return cached ? new Map(JSON.parse(cached) as [string, string][]) : null;
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof DOMException) return null;
    throw error;
  }
}

function cacheTagNames(tagNames: TagNames): void {
  try {
    window.sessionStorage.setItem(TAG_NAMES_CACHE_KEY, JSON.stringify([...tagNames]));
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
  }
}

/**
 * 태그 id를 화면 이름으로 바꾸는 사전.
 * 이름이 오기 전에는 isReady가 false — 그동안 영어 id(calm, sea…)가 칩에 보이지 않게 한다.
 */
function useTagNames(): { tagNames: TagNames; isReady: boolean } {
  const [tagNames, setTagNames] = useState<TagNames>(new Map());
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const cachedTagNames = readCachedTagNames();
    if (cachedTagNames) {
      setTagNames(cachedTagNames);
      setIsReady(true);
      return;
    }

    let isCancelled = false;
    allItems<BackendTag>("/tags")
      .then((tags) => {
        if (isCancelled) return;
        const loadedTagNames: TagNames = new Map(tags.map((tag) => [tag.id, tag.name]));
        cacheTagNames(loadedTagNames);
        setTagNames(loadedTagNames);
        setIsReady(true);
      })
      // 불러오지 못하면 id 그대로라도 칩을 보여 주어 좁혀 보기는 계속 쓸 수 있게 한다
      .catch(() => {
        if (!isCancelled) setIsReady(true);
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  return { tagNames, isReady };
}

// 순위를 왼쪽부터 한 칸씩 번갈아 담아, 1·2·3위가 첫 줄에 나란히 오게 한다
function distributeByRank(rankedItems: FeedItem<Photo>[], columnCount: number): FeedItem<Photo>[][] {
  const columns: FeedItem<Photo>[][] = Array.from({ length: columnCount }, () => []);
  rankedItems.forEach((item, position) => columns[position % columnCount].push(item));
  return columns;
}

type RankedGalleryProps = {
  items: FeedItem<Photo>[];
  columnCount: number;
  renderItem: (item: FeedItem<Photo>) => ReactNode;
};

/** 좋아요 순: 전체 순서와 같은 들쭉날쭉한 배치를 유지하면서 순위는 왼쪽 위부터 읽히게 한다 */
function RankedGallery({ items, columnCount, renderItem }: RankedGalleryProps) {
  return (
    <div className={styles.rankedColumns}>
      {distributeByRank(items, columnCount).map((column, columnIndex) => (
        <div key={columnIndex} className={styles.rankedColumn}>
          {column.map(renderItem)}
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
  const { tagNames, isReady: areTagNamesReady } = useTagNames();
  const likedIds = new Set(likes);
  const countLikes = (id: string) => countPhotoLikes(id, [...scenes, ...photos]);
  const filtered = [...scenes, ...photos].filter(
    (photo) =>
      matchesSearch(photo, query, tagNames) &&
      hasAllLabels(photo, selectedLabels, tagNames) &&
      (!isTasteOnly || tastes.includes(photo.category)),
  );
  if (sort === "popular") filtered.sort((a, b) => countLikes(b.id) - countLikes(a.id));
  const relatedChips = areTagNamesReady ? buildRelatedChips(filtered, tagNames, [...selectedLabels, query.trim()]) : [];
  const galleryRef = useRef<HTMLDivElement>(null);
  // 정렬·검색·칩이 바뀌어 새 카드가 생기면 그 카드들도 화면에 들어올 때 떠오르게 다시 살핀다
  useRevealOnScroll(galleryRef, `${sort}|${query}|${selectedLabels.join(",")}|${isTasteOnly}|${filtered.length}`);
  const hasRefinement = selectedLabels.length > 0 || isTasteOnly;

  const addLabel = (label: string) => setSelectedLabels((labels) => [...labels, label]);
  const removeLabel = (label: string) => setSelectedLabels((labels) => labels.filter((selected) => selected !== label));
  const resetRefinement = () => {
    setSelectedLabels([]);
    setIsTasteOnly(false);
  };

  // 사진 사이에 동해의 행사 홍보를 30장에 하나꼴로 섞는다
  const columnCount = useGalleryColumnCount();
  const feed = mixPromotions(filtered, activePromotions(new Date()), columnCount, sort === "popular" ? "rows" : "columns");
  const renderFeedItem = (item: FeedItem<Photo>) =>
    item.kind === "promotion" ? <PromoCard key={item.key} promotion={item.promotion} /> : renderPhotoCard(item.photo, item.index);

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
        </div>
        <div className={styles.searchBlock}>
          <div className={styles.searchRow}>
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
            <button type="button" className="button-primary" onClick={() => guard(() => setUploadOpen(true))}>
              <ImagePlus size={16} aria-hidden="true" /> 나의 장면 올리기
            </button>
          </div>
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
        <div ref={galleryRef}>
          {sort === "popular" ? (
            <RankedGallery items={feed} columnCount={columnCount} renderItem={renderFeedItem} />
          ) : (
            <div className={styles.masonry}>
              {feed.map(renderFeedItem)}
            </div>
          )}
        </div>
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
