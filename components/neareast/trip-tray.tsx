import Image from "next/image";
import { ArrowRight, X } from "lucide-react";
import type { Photo } from "@/lib/neareast-data";
import styles from "./trip-tray.module.css";

const MAX_VISIBLE_THUMBNAILS = 3;

type TripTrayProps = {
  photos: Photo[];
  onPlan: () => void;
  onClear: () => void;
};

/** 사진을 담아도 화면을 옮기지 않고, 다 고른 뒤 여기서 Neary에게 넘긴다. */
export function TripTray({ photos, onPlan, onClear }: TripTrayProps) {
  if (photos.length === 0) return null;

  const visiblePhotos = photos.slice(-MAX_VISIBLE_THUMBNAILS);

  return (
    <aside className={styles.tray} aria-label="여행에 담은 장소">
      <div className={styles.thumbnails} aria-hidden="true">
        {visiblePhotos.map((photo) => (
          <span key={photo.id} className={styles.thumbnail}>
            <Image src={photo.image!} alt="" fill sizes="40px" />
          </span>
        ))}
      </div>
      <p className={styles.count} role="status">
        <strong>{photos.length}곳</strong> 담았어요
      </p>
      <button type="button" className={styles.planButton} onClick={onPlan}>
        이대로 계획 맡겨보기 <ArrowRight aria-hidden="true" />
      </button>
      <button type="button" className={styles.clearButton} onClick={onClear} aria-label="담은 장소 모두 비우기">
        <X aria-hidden="true" />
      </button>
    </aside>
  );
}
