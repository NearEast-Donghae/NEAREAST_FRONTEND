"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ImagePlus, Search, X } from "lucide-react";
import { PhotoCard } from "./photo-card";
import { PromoCard } from "./promo-card";
import { activePromotions, mixPromotions, type FeedItem, type Promotion } from "@/lib/promotions";
import { SceneUpload } from "./scene-upload";
import type { Photo, PhotoCategory } from "@/lib/neareast-data";
import { allItems } from "@/lib/neareast-api";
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

// 한꺼번에 들어온 카드끼리는 이 간격으로 차례차례 떠오른다.
// 늦게 나타나는 카드가 빈칸처럼 보이지 않도록 간격은 짧게, 최대 4단계까지만 늘린다
const REVEAL_STAGGER_MS = 40;
const MAX_STAGGER_STEPS = 4;
// 화면 아래 이만큼 앞에서 미리 나타나기 시작해, 스크롤해 들어올 때는 이미 거의 다 보이게 한다
const REVEAL_AHEAD_MARGIN = "0px 0px 240px 0px";

/**
 * 스크롤해서 새로 들어온 카드에 data-revealed를 붙여 차례차례 떠오르게 한다.
 * class 대신 data 속성을 쓰는 이유: React가 className을 다시 그려도 지워지지 않아, 이미 나타난 카드가 다시 숨지 않는다.
 */
// 카드는 처음부터 보이는 상태다(감시가 놓쳐도 빈칸이 생기지 않게).
// 떠오르는 효과는 아직 화면 아래에 있는 카드에만 주고, 이미 화면에 보이는 카드는 깜빡이지 않게 그대로 둔다
function revealCards(cards: HTMLElement[]): void {
  const cardsBelowScreen = cards.filter((card) => !isInViewport(card));
  showCardsImmediately(cards.filter(isInViewport));
  cardsBelowScreen.forEach((card, order) => {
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

function useRevealOnScroll(containerRef: RefObject<HTMLDivElement | null>): void {
  const observerRef = useRef<IntersectionObserver | null>(null);

  // 화면 아래 카드는 스크롤해서 들어올 때(조금 앞에서부터) 차례차례 나타난다 — 감시는 화면이 있는 동안 하나만 둔다
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver((entries) => {
      const enteringCards = entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target as HTMLElement);
      revealCards(enteringCards);
      enteringCards.forEach((card) => observer.unobserve(card));
    }, { rootMargin: REVEAL_AHEAD_MARGIN });

    observerRef.current = observer;
    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, []);

  // 그릴 때마다 아직 표시하지 않은 카드를 살핀다.
  // 좋아요 순에서 카드가 다른 열로 옮겨 가면 React가 새 카드를 만드는데, 이런 카드도 빠짐없이 나타나게 하기 위해서다.
  // 화면을 그리기 전에 실행해야 지금 화면에 있는 카드가 한순간도 빈칸으로 보이지 않는다
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const hiddenCards = [...container.querySelectorAll<HTMLElement>(".photo-card:not([data-revealed])")];
    const observer = observerRef.current;
    if (!observer) {
      showCardsImmediately(hiddenCards);
      return;
    }

    showCardsImmediately(hiddenCards.filter(isInViewport));
    hiddenCards.filter((card) => !card.hasAttribute("data-revealed")).forEach((card) => observer.observe(card));
  });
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
  /** 화면에 보여 줄 저장 수. 방금 누른 저장도 반영돼 있다. */
  countSaves: (photo: Photo) => number | undefined;
  guard: (fn: () => void) => void;
  onPost: (scene: Omit<Photo, "image">, file: File) => Promise<void>;
  savedIds: string[];
  selectedIds: string[];
  tastes: PhotoCategory[];
  onOpenPhoto: (p: Photo) => void;
  onToggleSave: (p: Photo) => void;
  onToggleTrip: (p: Photo) => void;
  onCredits: () => void;
  /** 서버에서 사진을 받아 오는 중인지 — 받기 전에는 "일치하는 장면이 없어요" 대신 불러오는 중이라고 알린다 */
  isLoading: boolean;
};
export function ExploreView({
  photos,
  scenes,
  countSaves,
  guard,
  onPost,
  savedIds,
  selectedIds,
  tastes,
  onOpenPhoto,
  onToggleSave,
  onToggleTrip,
  onCredits,
  isLoading,
}: Props) {
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]),
    [isTasteOnly, setIsTasteOnly] = useState(false),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState<"all" | "popular">("all"),
    [uploadOpen, setUploadOpen] = useState(false);
  const { tagNames, isReady: areTagNamesReady } = useTagNames();
  const filtered = [...scenes, ...photos].filter(
    (photo) =>
      matchesSearch(photo, query, tagNames) &&
      hasAllLabels(photo, selectedLabels, tagNames) &&
      (!isTasteOnly || tastes.includes(photo.category)),
  );
  // 순서는 서버가 준 저장 수로만 정한다. 방금 누른 저장 때문에 보던 사진이 자리를 옮기지 않게 한다.
  if (sort === "popular") filtered.sort((a, b) => (b.apiSaveCount ?? 0) - (a.apiSaveCount ?? 0));
  // 사진을 아직 하나도 받지 못한 채 불러오는 중일 때만 — 다시 불러오는 동안 이미 보이던 사진은 그대로 둔다
  const isWaitingForPhotos = isLoading && photos.length === 0 && scenes.length === 0;
  const relatedChips = areTagNamesReady ? buildRelatedChips(filtered, tagNames, [...selectedLabels, query.trim()]) : [];
  const galleryRef = useRef<HTMLDivElement>(null);
  useRevealOnScroll(galleryRef);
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
    item.kind === "promotion" ? renderPromoCard(item.key, item.promotion) : renderPhotoCard(item.photo, item.index);
  // 행사는 행사장의 사진으로 여행에 담는다. 일정은 사진의 장소로 짜이기 때문이다.
  const renderPromoCard = (key: string, promotion: Promotion) => {
    const venuePhotos = photos.filter((photo) => photo.placeId === promotion.venuePlaceId && photo.routeCoordinatesAvailable !== false);
    const collected = venuePhotos.find((photo) => selectedIds.includes(photo.id));
    const venuePhoto = collected ?? venuePhotos[0];
    return <PromoCard key={key} promotion={promotion} isInTrip={!!collected} onToggleTrip={venuePhoto ? () => onToggleTrip(venuePhoto) : undefined} />;
  };

  const renderPhotoCard = (photo: Photo, index: number) => (
    <PhotoCard
      key={photo.id}
      photo={photo}
      index={index}
      selected={selectedIds.includes(photo.id)}
      saveCount={countSaves(photo)}
      saved={savedIds.includes(photo.id)}
      onOpen={onOpenPhoto}
      onSave={onToggleSave}
      onAdd={onToggleTrip}
    />
  );

  return (
    <main className="page-shell">
      <h1 className="sr-only">동해 사진 탐색</h1>
      <section aria-label="동해 사진 갤러리">
        <div className={styles.galleryTools}>
          <div className="filter-row" role="group" aria-label="사진 정렬">
            <button type="button" className={`filter-chip ${sort === "all" ? "is-active" : ""}`} aria-pressed={sort === "all"} onClick={() => setSort("all")}>전체 순서</button>
            <button type="button" className={`filter-chip ${sort === "popular" ? "is-active" : ""}`} aria-pressed={sort === "popular"} onClick={() => setSort("popular")}>저장 많은 순</button>
          </div>
          <button type="button" className={`button-primary ${styles.uploadButton}`} onClick={() => guard(() => setUploadOpen(true))}>
            <ImagePlus size={16} aria-hidden="true" /> 나의 장면 올리기
          </button>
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
          {!isWaitingForPhotos && (
            <span aria-live="polite">
              {filtered.length.toString().padStart(2, "0")} 장면
            </span>
          )}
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
        {isWaitingForPhotos && (
          <div className="gallery-empty" role="status">
            <strong>동해의 사진을 불러오고 있어요…</strong>
          </div>
        )}
        {!filtered.length && !isWaitingForPhotos && (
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
