import Image from "next/image";
import type { Photo } from "@/lib/neareast-data";
import styles from "./similar-photos.module.css";

type SimilarPhotosProps = {
  title: string;
  photos: Photo[];
  layout: "grid" | "row";
  onOpen: (photo: Photo) => void;
};

export function SimilarPhotos({ title, photos, layout, onOpen }: SimilarPhotosProps) {
  if (photos.length === 0) return null;

  return (
    <section className={styles.section} aria-label={title}>
      <h3 className={styles.title}>{title}</h3>
      <div className={layout === "grid" ? styles.grid : styles.row}>
        {photos.map((photo) => (
          <button key={photo.id} type="button" className={styles.item} onClick={() => onOpen(photo)} aria-label={`${photo.displayTitle} 사진 보기`}>
            <Image src={photo.image!} alt="" fill sizes="(max-width: 700px) 45vw, 220px" />
          </button>
        ))}
      </div>
    </section>
  );
}
