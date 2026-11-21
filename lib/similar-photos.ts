import { useEffect, useState } from "react";
import type { Photo } from "./neareast-data";
import { api, mapPhoto, type ApiPhoto, type Place } from "./neareast-api";

type SimilarPhotosResponse = { items: { photo: ApiPhoto }[] };

/** 한 사진과 장면이 닮은 공개 사진을 닮은 순서로 가져온다. */
export async function fetchSimilarPhotos(photoId: string, places: Place[], limit: number): Promise<Photo[]> {
  const query = new URLSearchParams({ photoId, limit: String(limit) });
  const response = await api<SimilarPhotosResponse>(`/similar-photos?${query}`);
  return response.items.map((item) => mapPhoto(item.photo, places));
}

/** 기준 사진들과 장면(피사체·구도·분위기)이 닮은 공개 사진. 장소가 달라도 추천된다. */
export function useSimilarPhotos(seedPhotoIds: string[], places: Place[], limit: number): Photo[] {
  const [similarPhotos, setSimilarPhotos] = useState<Photo[]>([]);
  const seedKey = seedPhotoIds.join(",");

  useEffect(() => {
    if (!seedKey) {
      setSimilarPhotos([]);
      return;
    }

    let isCurrent = true;
    const query = new URLSearchParams(seedKey.split(",").map((photoId) => ["photoId", photoId]));
    query.set("limit", String(limit));

    api<SimilarPhotosResponse>(`/similar-photos?${query}`)
      .then((response) => {
        if (isCurrent) setSimilarPhotos(response.items.map((item) => mapPhoto(item.photo, places)));
      })
      // 추천은 부가 영역이라, 실패하면 영역만 숨기고 화면은 그대로 둔다
      .catch(() => {
        if (isCurrent) setSimilarPhotos([]);
      });

    return () => {
      isCurrent = false;
    };
  }, [seedKey, places, limit]);

  return similarPhotos;
}
