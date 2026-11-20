// 시연용 기본 좋아요 수 — 사진 탐색과 지도에서 같은 숫자를 보여 준다
const BASE_LIKE_COUNTS: Record<string, number> = {
  "2907618": 128, "3544334": 86, "2943782": 104, "commons:93862411": 73,
  "3544320": 92, "3544333": 67, "commons:3759143": 51, "3544318": 143,
  "commons:131648425": 42, "commons:89070800": 38, "2563881": 116, "1928064": 63,
};

export function countPhotoLikes(photoId: string, likedPhotoIds: Set<string>): number {
  return (BASE_LIKE_COUNTS[photoId] ?? 0) + Number(likedPhotoIds.has(photoId));
}
