"use client"

import { useEffect, useRef } from "react"
import Image from "next/image"
import { ArrowDownRight, ArrowUpRight, Bookmark, MapPin, Plus, X } from "lucide-react"
import type { Photo } from "@/lib/neareast-data"
import { dateForPhoto } from "@/lib/neareast-data"
import { SimilarPhotos } from "./similar-photos"

type PhotoDetailDialogProps = {
  actionError?: string
  photo: Photo | null
  saved: boolean
  /** 이 사진을 저장한 사람 수. 모르면 보여 주지 않는다. */
  saveCount?: number
  savedIds: string[]
  selected: boolean
  onClose: () => void
  onSave: (photo: Photo) => void
  onAdd: (photo: Photo) => void
  onMap: (photo: Photo) => void
  onCredits: () => void
  similarPhotos: Photo[]
  onOpenPhoto: (photo: Photo) => void
}

export function PhotoDetailDialog({ photo, saved, saveCount, savedIds, selected, onClose, onSave, onAdd, onMap, onCredits, actionError, similarPhotos, onOpenPhoto }: PhotoDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (photo && !dialog.open) dialog.showModal()
    if (!photo && dialog.open) dialog.close()
  }, [photo])

  // 비슷한 사진으로 넘어가면 새 사진의 처음부터 보이게 한다
  useEffect(() => {
    dialogRef.current?.scrollTo(0, 0)
    dialogRef.current?.querySelector(".detail-info")?.scrollTo(0, 0)
  }, [photo?.id])

  return (
    <dialog ref={dialogRef} className="photo-dialog" aria-label="사진과 촬영 장소 상세" onClose={onClose} onClick={(event) => { if (event.target === dialogRef.current) onClose() }}>
      {photo ? (
        <div className="photo-dialog-layout">
          <div className="detail-image-wrap">
            <Image src={photo.image!} alt={`${photo.displayTitle}의 원본 사진`} fill sizes="(max-width: 760px) 100vw, 55vw" />
            <button className="detail-close" onClick={onClose} aria-label="사진 상세 닫기"><X aria-hidden="true" /></button>
            <span className="detail-image-label">{photo.provider} · {photo.photographer}</span>
          </div>
          <section className="detail-info">
            <div className="detail-eyebrow">NEAREAST / PHOTO JOURNAL</div>
            <span className="detail-category">{photo.category}의 장면</span>
            <h2>{photo.displayTitle}</h2>
            <p className="detail-description">{photo.description}</p>
            <button className="detail-location" onClick={() => onMap(photo)}><MapPin aria-hidden="true" /><span><small>장소 둘러보기</small>{photo.location}</span><ArrowUpRight aria-hidden="true" /></button>
            <div className="detail-tags">{photo.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div>
            <div className="credit-panel">
              <span>사진 출처</span>
              <strong>{photo.photographer}</strong>
              <p>{photo.provider} · {photo.photographedAt ? `촬영 ${dateForPhoto(photo.photographedAt)}` : "촬영일 미등록"}</p>
              {photo.captureTimeLabel && <p>원본 촬영 시각: {photo.captureTimeLabel}</p>}
              <p>{photo.licenseName}</p>
              {photo.userScene ? (
                <small>{photo.userScene.hasCoordinates ? `입력한 촬영 좌표: ${photo.latitude}, ${photo.longitude} · 지도는 대표 장소를 표시합니다.` : "촬영 좌표를 입력하지 않아 지도에는 대표 장소가 표시됩니다."}</small>
              ) : (
                <>
                  <div className="credit-links">
                    {photo.sourceUrl && <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer">원본 자료 <ArrowUpRight aria-hidden="true" /></a>}
                    {photo.licenseUrl && <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">이용 조건 <ArrowUpRight aria-hidden="true" /></a>}
                  </div>
                </>
              )}
            </div>
            <div className="detail-actions" style={{flexWrap:'wrap'}}>
              <button className="button-quiet" onClick={() => onSave(photo)} aria-pressed={saved}><Bookmark aria-hidden="true" />{saved ? "보관함에 저장됨" : "사진 저장"}{saveCount != null && saveCount > 0 && <span aria-label={`${saveCount}명이 저장`}> · {saveCount}</span>}</button>
              <button className="button-primary" onClick={() => onAdd(photo)}><Plus aria-hidden="true" />{selected ? "여행 계획에서 빼기" : "여행 계획에 넣기"}<ArrowDownRight aria-hidden="true" /></button>
            </div>
            {!photo.placeId && <p role="note">이 사진은 장소를 확인 중이라 아직 일정에 넣을 수 없어요. 사진 보관함에는 저장할 수 있어요.</p>}
            {actionError && <p role="alert">{actionError}</p>}
            <SimilarPhotos title="이런 장면은 어떠세요?" photos={similarPhotos} savedIds={savedIds} onOpen={onOpenPhoto} onToggleSave={onSave} />
            <button className="all-credits-link" onClick={onCredits}>전체 사진 출처와 이용조건 보기 <ArrowUpRight aria-hidden="true" /></button>
          </section>
        </div>
      ) : null}
    </dialog>
  )
}
