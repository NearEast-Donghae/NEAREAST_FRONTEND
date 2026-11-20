"use client"

import Image from "next/image"
import { ArrowRight, ArrowUpRight, Bookmark, CalendarDays, MapPin, Plus, Trash2 } from "lucide-react"
import type { Photo } from "@/lib/neareast-data"
import type { TripPlan } from "@/lib/neareast-trip"

import { PersonalPhotos, type PersonalPhoto } from "./personal-photos"

export type SavedTab = "photos" | "personal" | "trips"

type SavedViewProps = {
  photos: Photo[]
  allPhotos: Photo[]
  personalPhotos: PersonalPhoto[]
  onAddPersonalPhoto: (file: File) => Promise<void>
  onRemovePersonalPhoto: (src: string) => void
  onRenamePersonalPhoto: (photoId: string, name: string) => Promise<void>
  plans: TripPlan[]
  tab: SavedTab
  onTabChange: (tab: SavedTab) => void
  onOpenPhoto: (photo: Photo) => void
  onToggleSave: (photo: Photo) => void
  onOpenPlan: (plan: TripPlan) => void
  onDeletePlan: (plan: TripPlan) => void
  onDiscover: () => void
  onCreateTrip: () => void
}

export function SavedView({ photos, allPhotos, personalPhotos, onAddPersonalPhoto, onRemovePersonalPhoto, onRenamePersonalPhoto, plans, tab, onTabChange, onOpenPhoto, onToggleSave, onOpenPlan, onDeletePlan, onDiscover, onCreateTrip }: SavedViewProps) {
  const folders = [
    { id: "photos", label: "저장한 사진", count: photos.length },
    { id: "personal", label: "내가 찍은 사진", count: personalPhotos.length },
    { id: "trips", label: "여행 계획", count: plans.length },
  ] as const

  return (
    <main className="saved-page page-shell">
      <div className="page-intro saved-intro"><div><h1>마음에 담아둔 것들.</h1><p>마음에 든 장소, 직접 찍은 사진, 다시 꺼내볼 여행 계획을 모았어요.</p></div><button className="button-text" onClick={onDiscover}><Plus aria-hidden="true" />새 장면 발견하기</button></div>
      <div className="saved-toolbar">
        <div className="saved-tabs" role="group" aria-label="보관함 유형">
          {folders.map(({ id, label, count }) => (
            <button key={id} type="button" aria-pressed={tab === id} className={tab === id ? "is-active" : ""} onClick={() => onTabChange(id)}>{label} <span>{count.toString().padStart(2, "0")}</span></button>
          ))}
        </div>
        <span className="saved-private-note"><Bookmark aria-hidden="true" />내 계정에 저장되는 보관함</span>
      </div>
      {tab === "personal" ? <PersonalPhotos photos={personalPhotos} onAdd={onAddPersonalPhoto} onRemove={onRemovePersonalPhoto} onRename={onRenamePersonalPhoto} /> : (
      tab === "photos" ? photos.length ? <div className="saved-photo-grid">{photos.map((photo) => <article className="saved-photo-card" key={photo.id}><button className="saved-photo-image" onClick={() => onOpenPhoto(photo)} aria-label={`${photo.displayTitle} 상세 보기`}><Image src={photo.image!} alt={`${photo.displayTitle} 사진`} fill sizes="(max-width: 700px) 88vw, 29vw" /><span>{photo.category}</span></button><div className="saved-photo-copy"><div><small>{photo.location}</small><strong>{photo.displayTitle}</strong></div><button onClick={() => onToggleSave(photo)} aria-label="사진 보관함에서 제거"><Trash2 aria-hidden="true" /></button></div></article>)}</div> : <EmptyState title="아직 간직한 사진이 없어요." description="마음에 드는 장면을 발견하면 보관함에 담아보세요." action="사진 발견하기" onClick={onDiscover} /> : plans.length ? <div className="saved-trip-grid">{plans.map((plan) => {
        const cover = allPhotos.find((photo) => plan.photoIds.includes(photo.id))
        return <article className="saved-trip-card" key={plan.id}><button className="saved-trip-cover" onClick={() => onOpenPlan(plan)}>{cover ? <Image src={cover.image!} alt="" fill sizes="(max-width: 700px) 90vw, 35vw" /> : null}<span><CalendarDays aria-hidden="true" /> {plan.date}</span><ArrowUpRight aria-hidden="true" /></button><div className="saved-trip-copy"><div><span className="eyebrow">{plan.origin} 출발 · {plan.photoIds.length}개의 장면</span><h2>{plan.title}</h2><p><MapPin aria-hidden="true" />{plan.pace} 여행 · 저장된 출사 일정</p></div><button onClick={() => onDeletePlan(plan)} aria-label="여행 계획 삭제"><Trash2 aria-hidden="true" /></button></div></article>
      })}</div> : <EmptyState title="저장한 여행이 없어요." description="사진을 고르고 Nearie와 하루의 초안을 만들어보세요." action="여행 만들기" onClick={onCreateTrip} />)}
      {tab==='trips'&&plans.length>0&&<button className="button-quiet" onClick={onCreateTrip}>새 여행 계획 시작</button>}<div className="saved-note"><p>사진과 확정한 여행 계획은 로그인한 계정에 저장돼요.</p></div>
    </main>
  )
}

function EmptyState({ title, description, action, onClick }: { title: string; description: string; action: string; onClick: () => void }) {
  return <div className="saved-empty"><span className="saved-empty-icon"><Bookmark aria-hidden="true" /></span><h2>{title}</h2><p>{description}</p><button className="button-primary" onClick={onClick}>{action}<ArrowRight aria-hidden="true" /></button></div>
}
