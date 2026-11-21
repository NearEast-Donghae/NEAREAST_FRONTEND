/** 사진 피드 사이에 섞어 보여 주는 동해의 행사·홍보. 행사가 생기면 PROMOTIONS에 한 줄을 더하면 된다. */
export type Promotion = {
  id: string;
  title: string;
  organizer: string;
  image: string;
  /** 포스터의 가로 ÷ 세로. 잘리지 않게 이 비율 그대로 보여 준다. */
  imageRatio: number;
  href: string;
  /** 노출 기간(한국 날짜, 양 끝 포함). 행사가 끝나면 피드에서 저절로 빠진다. */
  showFrom: string;
  showUntil: string;
  /** 행사가 열리는 날(한국 날짜, 양 끝 포함). 이 날의 일정에만 행사를 표시한다. */
  eventFrom: string;
  eventUntil: string;
  /** 행사장을 대표하는 장소. 행사를 일정에 담으면 이 장소가 들를 곳이 된다. */
  venuePlaceId: string;
  venueName: string;
};

export const PROMOTIONS: Promotion[] = [
  {
    id: "dojjaebi-festa-2026",
    title: "묵호 도째비 페스타",
    organizer: "동해시 · 동해문화관광재단",
    image: "/promotions/dojjaebi-festa-2026.jpg",
    imageRatio: 593 / 836,
    href: "https://dhfesta.or.kr/dmdf/",
    showFrom: "2026-11-01",
    showUntil: "2026-11-22",
    eventFrom: "2026-11-21",
    eventUntil: "2026-11-22",
    // 포스터의 "묵호권역 일원, with 묵호항 수산물축제"에 따라 묵호항을 행사장으로 잡는다
    venuePlaceId: "poi_tourapi_129588",
    venueName: "묵호항",
  },
];

// 사진 30장에 홍보 하나
export const PHOTOS_PER_PROMOTION = 30;
// 첫 홍보는 스크롤을 조금만 내려도 보이게 각 단의 세 번째 자리에 둔다
const FIRST_PROMOTION_ROW = 2;
// 사진이 이보다 적은 검색 결과에는 홍보를 섞지 않는다
const MIN_PHOTOS_FOR_PROMOTION = 12;

export function activePromotions(now: Date, promotions: Promotion[] = PROMOTIONS): Promotion[] {
  const today = now.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  return promotions.filter((promotion) => promotion.showFrom <= today && today <= promotion.showUntil);
}

/** 그 시각에 그 장소에서 열리는 행사. 일정표가 들르는 곳 옆에 행사를 알려 줄 때 쓴다. */
export function eventAt(placeId: string, time: string, promotions: Promotion[] = PROMOTIONS): Promotion | undefined {
  if (Number.isNaN(Date.parse(time))) return undefined;
  const day = new Date(time).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  return promotions.find((promotion) => promotion.venuePlaceId === placeId && promotion.eventFrom <= day && day <= promotion.eventUntil);
}

export type FeedItem<PhotoType> =
  | { kind: "photo"; photo: PhotoType; index: number }
  | { kind: "promotion"; promotion: Promotion; key: string };

/**
 * 사진 목록 사이에 홍보를 끼워 넣는다.
 * 화면에서 스크롤할 때 30장쯤마다 하나씩, 단을 바꿔 가며 보이게 자리를 잡는다.
 * flow가 "columns"면 사진이 한 단을 위에서 아래로 다 채운 뒤 다음 단으로 넘어가는 배치(CSS columns),
 * "rows"면 왼쪽부터 한 칸씩 번갈아 담는 배치다. 배치에 따라 같은 화면 자리의 목록 순번이 다르다.
 */
export function mixPromotions<PhotoType>(
  photos: PhotoType[],
  promotions: Promotion[],
  columnCount: number,
  flow: "columns" | "rows",
): FeedItem<PhotoType>[] {
  const items: FeedItem<PhotoType>[] = photos.map((photo, index) => ({ kind: "photo", photo, index }));
  if (promotions.length === 0 || photos.length < MIN_PHOTOS_FOR_PROMOTION) return items;

  const slotCount = Math.max(1, Math.floor(photos.length / PHOTOS_PER_PROMOTION));
  const rowsBetween = Math.max(1, Math.round(PHOTOS_PER_PROMOTION / columnCount));
  const rowsPerColumn = Math.ceil((photos.length + slotCount) / columnCount);
  // 단 수와 서로소인 걸음으로 옮겨 가면 모든 단을 고르게 돈다 (4단: 2·1·4·3번째 단)
  const columnStride = columnCount > 2 ? (columnCount % 2 === 0 ? columnCount - 1 : 2) : 1;

  const placements: { position: number; item: FeedItem<PhotoType> }[] = [];
  for (let slot = 0; slot < slotCount; slot++) {
    const row = FIRST_PROMOTION_ROW + slot * rowsBetween;
    if (row >= rowsPerColumn) break;
    const column = (1 + slot * columnStride) % columnCount;
    const promotion = promotions[slot % promotions.length];
    placements.push({
      position: flow === "rows" ? row * columnCount + column : column * rowsPerColumn + row,
      item: { kind: "promotion", promotion, key: `promotion-${promotion.id}-${slot}` },
    });
  }
  // 앞자리부터 끼워야 뒤쪽 자리가 밀리지 않는다
  placements.sort((first, second) => first.position - second.position);
  for (const { position, item } of placements) items.splice(Math.min(position, items.length), 0, item);
  return items;
}
