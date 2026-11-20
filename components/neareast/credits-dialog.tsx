"use client"

import { useEffect, useRef } from "react"
import Image from "next/image"
import { ArrowUpRight, X } from "lucide-react"
import { type Photo, dateForPhoto } from "@/lib/neareast-data"

type CreditsDialogProps = { photos: Photo[]; open: boolean; onClose: () => void }

export function CreditsDialog({ open, onClose, photos }: CreditsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog ref={dialogRef} className="credits-dialog" onClose={onClose} onClick={(event) => { if (event.target === dialogRef.current) onClose() }}>
      <div className="credits-heading">
        <div><span className="detail-eyebrow">IMAGE CREDITS</span><h2>사진을 남긴 사람들</h2><p>사진별 원본 자료와 라이선스를 확인할 수 있어요.</p></div>
        <button className="detail-close credits-close" onClick={onClose} aria-label="출처 창 닫기"><X aria-hidden="true" /></button>
      </div>
      <div className="credits-list">
        {photos.map((photo) => (
          <article className="credits-row" key={photo.id}>
            <div className="credits-thumb"><Image src={photo.image!} alt="" fill sizes="80px" /></div>
            <div className="credits-copy"><strong>{photo.displayTitle}</strong><p>{photo.photographer} · {photo.provider} · {dateForPhoto(photo.photographedAt)}</p><span>{photo.licenseName}</span></div>
            <div className="credits-links">{photo.sourceUrl && <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`${photo.displayTitle} 원본 자료 새 창`}><ArrowUpRight aria-hidden="true" /></a>}{photo.licenseUrl && <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer" className="license-link">이용조건</a>}</div>
          </article>
        ))}
      </div>
      <p className="credits-footnote">사진과 출처는 서버의 등록 정보를 사용합니다. 사진 저작자와 출처는 원본 메타데이터를 그대로 표시합니다. 사진은 제공된 대표 장소 권역을 연결하며 실제 촬영 지점은 별도 확인이 필요합니다.</p>
    </dialog>
  )
}
