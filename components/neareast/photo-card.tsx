import { useState, type CSSProperties, type SyntheticEvent } from "react"
import Image from "next/image"
import { ArrowUpRight, Bookmark, Heart, MapPin, Plus } from "lucide-react"
import type { Photo } from "@/lib/neareast-data"

// 사진이 아직 안 불러와졌을 때 쓰는 대략 비율(가로 ÷ 세로) — 불러오면 실제 비율로 바뀐다
const ESTIMATED_RATIOS: Record<Photo["aspect"], number> = { portrait: 0.8, landscape: 1.33, wide: 1.6 }
// 아주 긴 파노라마·세로 사진이 화면을 다 차지하지 않게 이 범위 안에서만 원본 비율을 따른다
const MIN_PHOTO_RATIO = 0.5
const MAX_PHOTO_RATIO = 2.2

type PhotoCardProps = {
  photo: Photo
  index?: number
  saved: boolean
  selected: boolean
  liked: boolean
  likeCount: number
  onLike: () => void
  onOpen: (photo: Photo) => void
  onSave: (photo: Photo) => void
  onAdd: (photo: Photo) => void
}

export function PhotoCard({ photo, index = 0, saved, selected, liked, likeCount, onLike, onOpen, onSave, onAdd }: PhotoCardProps) {
  const [photoRatio, setPhotoRatio] = useState(ESTIMATED_RATIOS[photo.aspect])

  const measureOriginalRatio = (event: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = event.currentTarget
    if (naturalWidth === 0 || naturalHeight === 0) return
    setPhotoRatio(Math.min(MAX_PHOTO_RATIO, Math.max(MIN_PHOTO_RATIO, naturalWidth / naturalHeight)))
  }

  return (
    <article
      className={`photo-card photo-card-${photo.aspect} ${index === 0 ? "photo-card-featured" : ""}`}
      style={{ "--photo-ratio": photoRatio } as CSSProperties}
    >
      <button className="photo-card-image" onClick={() => onOpen(photo)} aria-label={`${photo.displayTitle} 사진과 장소 정보 보기`}>
        <Image src={photo.image!} alt={`${photo.displayTitle} — ${photo.location}`} fill sizes="(max-width: 700px) 92vw, (max-width: 1100px) 45vw, 30vw" loading={index === 0 ? "eager" : "lazy"} onLoad={measureOriginalRatio} />
        <span className="photo-card-shade" aria-hidden="true" />
        <span className="photo-category">{photo.userScene ? "나의 장면" : photo.category}</span>
        {selected ? <span className="photo-selected"><span />여행에 담김</span> : null}
        <span className="photo-card-copy">
          <span className="photo-location"><MapPin aria-hidden="true" />{photo.location}</span>
          <strong>{photo.displayTitle}</strong>
          <span className="photo-caption">{photo.description}</span>
          <span className="photo-open-label">장면 살펴보기 <ArrowUpRight aria-hidden="true" /></span>
        </span>
      </button>
      <div className="photo-card-actions" aria-label={`${photo.displayTitle} 좋아요·저장`}>
        <button className="photo-like-button" type="button" onClick={onLike} aria-pressed={liked} aria-label={`${photo.displayTitle} 좋아요 ${likeCount}개`}>
          <Heart aria-hidden="true" /> <span>{likeCount}</span>
        </button>
        <button type="button" className={`photo-icon-button ${saved ? "is-saved" : ""}`} onClick={() => onSave(photo)} aria-label={saved ? "보관함에서 제거" : "사진 보관함에 저장"} aria-pressed={saved}>
          <Bookmark aria-hidden="true" />
        </button>
      </div>
      <button type="button" className={`photo-add-button ${selected ? "is-selected" : ""}`} onClick={() => onAdd(photo)} aria-label={selected ? "여행에서 장소 제거" : "여행에 장소 담기"} aria-pressed={selected}>
        {selected ? <span>담김</span> : <><Plus aria-hidden="true" /><span>여행에 담기</span></>}
      </button>
    </article>
  )
}
