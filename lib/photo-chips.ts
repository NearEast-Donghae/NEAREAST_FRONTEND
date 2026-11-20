import type { Photo } from "./neareast-data";

/** 백엔드 태그 id → 화면에 보일 이름 (예: rail → 철도) */
export type TagNames = Map<string, string>;

export type RefineChip = {
  label: string;
  photoCount: number;
  thumbnail: string | null;
};

const RELATED_CHIP_LIMIT = 12;
const UNKNOWN_LOCATION = "장소 정보 미등록";

/** 사진 하나를 설명하는 이름들 — 풍경 종류, 태그, 장소 이름을 한데 모은다 */
export function getPhotoLabels(photo: Photo, tagNames: TagNames): string[] {
  const tagLabels = photo.tags.map((tag) => tagNames.get(tag) ?? tag);
  const location = photo.location === UNKNOWN_LOCATION ? [] : [photo.location];
  return [...new Set([photo.category, ...tagLabels, ...location])];
}

export function matchesSearch(photo: Photo, searchText: string, tagNames: TagNames): boolean {
  const keyword = searchText.trim();
  if (keyword === "") return true;

  return [photo.displayTitle, ...getPhotoLabels(photo, tagNames)].join(" ").includes(keyword);
}

export function hasAllLabels(photo: Photo, labels: string[], tagNames: TagNames): boolean {
  const photoLabels = getPhotoLabels(photo, tagNames);
  return labels.every((label) => photoLabels.includes(label));
}

/**
 * 지금 보이는 사진들에 자주 나오는 이름을 칩으로 만든다.
 * 고른 칩·검색어와 같은 이름은 빼서, 누를수록 더 좁혀 갈 수 있는 칩만 남긴다.
 */
export function buildRelatedChips(
  visiblePhotos: Photo[],
  tagNames: TagNames,
  excludedLabels: string[],
): RefineChip[] {
  const chipsByLabel = new Map<string, RefineChip>();

  for (const photo of visiblePhotos) {
    for (const label of getPhotoLabels(photo, tagNames)) {
      if (excludedLabels.includes(label)) continue;

      const chip = chipsByLabel.get(label);
      if (chip) {
        chip.photoCount += 1;
        chip.thumbnail ??= photo.image;
      } else {
        chipsByLabel.set(label, { label, photoCount: 1, thumbnail: photo.image });
      }
    }
  }

  // 모든 사진에 다 붙은 이름은 눌러도 결과가 줄지 않으므로 칩으로 보여 줄 필요가 없다
  return [...chipsByLabel.values()]
    .filter((chip) => chip.photoCount < visiblePhotos.length)
    .sort((left, right) => right.photoCount - left.photoCount)
    .slice(0, RELATED_CHIP_LIMIT);
}
