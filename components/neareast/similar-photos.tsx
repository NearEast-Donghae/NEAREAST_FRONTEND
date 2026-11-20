import Image from "next/image";
import { Bookmark } from "lucide-react";
import type { Photo } from "@/lib/neareast-data";
import styles from "./similar-photos.module.css";

type SimilarPhotosProps = {
  title: string;
  photos: Photo[];
  savedIds: string[];
  onOpen: (photo: Photo) => void;
  onToggleSave: (photo: Photo) => void;
};

/** 보고 있는 사진과 닮은 장면. 열어 보지 않고도 바로 보관함에 저장할 수 있다. */
export function SimilarPhotos({ title, photos, savedIds, onOpen, onToggleSave }: SimilarPhotosProps) {
  if (photos.length === 0) return null;

  return (
    <section className={styles.section} aria-label={title}>
      <h3 className={styles.title}>{title}</h3>
      <div className={styles.grid}>
        {photos.map((photo) => {
          const isSaved = savedIds.includes(photo.id);
          return (
            <div key={photo.id} className={styles.item}>
              <button type="button" className={styles.open} onClick={() => onOpen(photo)} aria-label={`${photo.displayTitle} 사진 보기`}>
                <Image src={photo.image!} alt="" fill sizes="(max-width: 700px) 45vw, 220px" />
              </button>
              <button type="button" className={`${styles.save} ${isSaved ? styles.isSaved : ""}`} onClick={() => onToggleSave(photo)}
                aria-pressed={isSaved} aria-label={`${photo.displayTitle} ${isSaved ? "보관함에서 빼기" : "보관함에 저장"}`}>
                <Bookmark size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
