import type { Photo } from "./neareast-data";

export function countPhotoLikes(photoId: string, photos: Photo[]): number {
  return photos.find((photo) => photo.id === photoId)?.apiLikeCount ?? 0;
}
