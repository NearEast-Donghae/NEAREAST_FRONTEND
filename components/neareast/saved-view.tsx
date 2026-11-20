"use client"

import Image from "next/image"
import { ArrowRight, ArrowUpRight, Bookmark, CalendarDays, CalendarPlus, MapPin, Plus, Trash2 } from "lucide-react"
import type { Photo } from "@/lib/neareast-data"
import type { TripPlan } from "@/lib/neareast-trip"

import { PersonalPhotos, type PersonalPhoto } from "./personal-photos"
import { SavedSectionHeading } from "./saved-section-heading"
import styles from "./journal.module.css"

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
      <div className="page-intro saved-intro">
        <div>
          <h1>마음에 담아둔 것들.</h1>
          <p>마음에 든 장소, 직접 찍은 사진, 다시 꺼내볼 여행 계획을 모았어요.</p>
        </div>
        <button className="button-text" onClick={onDiscover}><Plus aria-hidden="true" />새 장면 발견하기</button>
      </div>
      <div className="saved-toolbar">
        <div className="saved-tabs" role="group" aria-label="보관함 유형">
          {folders.map(({ id, label, count }) => (
            <button key={id} type="button" aria-pressed={tab === id} className={tab === id ? "is-active" : ""} onClick={() => onTabChange(id)}>
              {label} <span>{count}</span>
            </button>
          ))}
        </div>
      </div>
      {tab === "photos" && <SavedPhotos photos={photos} onOpenPhoto={onOpenPhoto} onToggleSave={onToggleSave} onDiscover={onDiscover} />}
      {tab === "personal" && <PersonalPhotos photos={personalPhotos} onAdd={onAddPersonalPhoto} onRemove={onRemovePersonalPhoto} onRename={onRenamePersonalPhoto} />}
      {tab === "trips" && <TripPlans plans={plans} allPhotos={allPhotos} onOpenPlan={onOpenPlan} onDeletePlan={onDeletePlan} onCreateTrip={onCreateTrip} />}
      <div className="saved-note"><p>사진과 확정한 여행 계획은 로그인한 계정에 저장돼요.</p></div>
    </main>
  )
}

type SavedPhotosProps = Pick<SavedViewProps, "photos" | "onOpenPhoto" | "onToggleSave" | "onDiscover">

function SavedPhotos({ photos, onOpenPhoto, onToggleSave, onDiscover }: SavedPhotosProps) {
  if (!photos.length) {
    return <EmptyState title="아직 간직한 사진이 없어요." description="마음에 드는 장면을 발견하면 보관함에 담아보세요." action={{ label: "사진 발견하기", onClick: onDiscover }} />
  }

  return (
    <div className="saved-photo-grid">
      {photos.map((photo) => (
        <article className="saved-photo-card" key={photo.id}>
          <button className="saved-photo-image" onClick={() => onOpenPhoto(photo)} aria-label={`${photo.displayTitle} 상세 보기`}>
            <Image src={photo.image!} alt={`${photo.displayTitle} 사진`} fill sizes="(max-width: 700px) 88vw, 29vw" />
            <span>{photo.category}</span>
          </button>
          <div className="saved-photo-copy">
            <div><small>{photo.location}</small><strong>{photo.displayTitle}</strong></div>
            <button onClick={() => onToggleSave(photo)} aria-label="사진 보관함에서 제거"><Trash2 aria-hidden="true" /></button>
          </div>
        </article>
      ))}
    </div>
  )
}

type TripPlansProps = Pick<SavedViewProps, "plans" | "allPhotos" | "onOpenPlan" | "onDeletePlan" | "onCreateTrip">

/** 여행 계획: '내가 찍은 사진'과 같은 머리줄 — 새 여행 계획 버튼이 오른쪽 끝에 있다 */
function TripPlans({ plans, allPhotos, onOpenPlan, onDeletePlan, onCreateTrip }: TripPlansProps) {
  return (
    <section className={styles.savedSection} aria-labelledby="trip-plans-title">
      <SavedSectionHeading
        titleId="trip-plans-title"
        title="여행 계획"
        description="Neary와 함께 만든 하루 일정을 모았어요. 계획을 누르면 이어서 다듬을 수 있어요."
        action={
          <button type="button" className="button-primary" onClick={onCreateTrip}>
            <CalendarPlus size={16} aria-hidden="true" /> 새 여행 계획
          </button>
        }
      />
      {plans.length ? (
        <div className="saved-trip-grid">
          {plans.map((plan) => <TripPlanCard key={plan.id} plan={plan} allPhotos={allPhotos} onOpenPlan={onOpenPlan} onDeletePlan={onDeletePlan} />)}
        </div>
      ) : (
        <EmptyState title="저장한 여행이 없어요." description="사진을 고르고 Neary와 하루의 초안을 만들어보세요." />
      )}
    </section>
  )
}

type TripPlanCardProps = Pick<SavedViewProps, "allPhotos" | "onOpenPlan" | "onDeletePlan"> & { plan: TripPlan }

function TripPlanCard({ plan, allPhotos, onOpenPlan, onDeletePlan }: TripPlanCardProps) {
  const cover = allPhotos.find((photo) => plan.photoIds.includes(photo.id))

  return (
    <article className="saved-trip-card">
      <button className="saved-trip-cover" onClick={() => onOpenPlan(plan)}>
        {cover ? <Image src={cover.image!} alt="" fill sizes="(max-width: 700px) 90vw, 35vw" /> : null}
        <span><CalendarDays aria-hidden="true" /> {plan.date}</span>
        <ArrowUpRight aria-hidden="true" />
      </button>
      <div className="saved-trip-copy">
        <div>
          <span className="eyebrow">{plan.origin} 출발 · {plan.photoIds.length}개의 장면</span>
          <h2>{plan.title}</h2>
          <p><MapPin aria-hidden="true" />{plan.pace} 여행 · 저장된 출사 일정</p>
        </div>
        <button onClick={() => onDeletePlan(plan)} aria-label="여행 계획 삭제"><Trash2 aria-hidden="true" /></button>
      </div>
    </article>
  )
}

type EmptyStateProps = {
  title: string
  description: string
  // 머리줄에 이미 주요 버튼이 있는 칸(여행 계획)에서는 버튼을 또 두지 않는다
  action?: { label: string; onClick: () => void }
}

function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="saved-empty">
      <span className="saved-empty-icon"><Bookmark aria-hidden="true" /></span>
      <h2>{title}</h2>
      <p>{description}</p>
      {action && <button className="button-primary" onClick={action.onClick}>{action.label}<ArrowRight aria-hidden="true" /></button>}
    </div>
  )
}
