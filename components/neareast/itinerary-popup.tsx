"use client";

import { Fragment, useEffect, useRef } from "react";
import Image from "next/image";
import { ArrowRight, Bookmark, Check, X } from "lucide-react";
import type { Photo } from "@/lib/neareast-data";
import type { Itinerary, RouteLeg, TimelineItem } from "@/lib/api/itinerary-api";
import styles from "./itinerary-popup.module.css";

const MINUTE_MS = 60000;

const TIMELINE_TYPE_LABELS: Record<NonNullable<TimelineItem["type"]>, string> = {
  start: "출발",
  train: "열차",
  visit: "둘러보기",
  watch: "열차 보기",
  meal: "식사",
  break: "쉬어가기",
  end: "도착",
};

type ItineraryPopupProps = {
  itinerary: Itinerary;
  photos: Photo[];
  isSaved: boolean;
  notice?: string;
  assumptions?: string[];
  accepted: boolean;
  onAcceptedChange: (accepted: boolean) => void;
  onConfirm?: () => void;
  busy: boolean;
  error: string;
  onClose: () => void;
  onOpenSaved: () => void;
};

function findCoverPhoto(itinerary: Itinerary, photos: Photo[]) {
  return photos.find((photo) => itinerary.photoIds.includes(photo.id))
    ?? photos.find((photo) => photo.placeId && itinerary.timeline.some((item) => item.placeId === photo.placeId));
}

function sumTravelMinutes(legs: RouteLeg[]): number {
  return legs
    .reduce((totalMinutes, leg) => totalMinutes + (leg.durationMinutes ?? 0), 0);
}

function getStayMinutes(item: TimelineItem): number | null {
  if (!item.startsAt || !item.endsAt) return null;

  const stayMinutes = Math.round((Date.parse(item.endsAt) - Date.parse(item.startsAt)) / MINUTE_MS);
  return stayMinutes > 0 ? stayMinutes : null;
}

function describeTimelineItem(item: TimelineItem, nextLeg: RouteLeg | undefined): string {
  const details: string[] = [];
  const stayMinutes = getStayMinutes(item);

  if (item.type) details.push(TIMELINE_TYPE_LABELS[item.type]);
  if (stayMinutes !== null) details.push(`약 ${stayMinutes}분 머무르기`);
  if (nextLeg?.durationMinutes) {
    const mode = {walk:"도보",train:"열차",car:"자동차",transit:"대중교통",unknown:"이동"}[nextLeg.mode];
    details.push(`다음 장소까지 ${mode} ${nextLeg.durationMinutes}분`);
  }

  return details.join(" · ");
}

export function ItineraryPopup({ itinerary, photos, onClose, onOpenSaved, isSaved, notice, assumptions, accepted, onAcceptedChange, onConfirm, busy, error }: ItineraryPopupProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const coverPhoto = findCoverPhoto(itinerary, photos);
  const visitCount = itinerary.timeline.filter((item) => item.type === "visit").length;
  const departureName = itinerary.timeline[0]?.description ?? "";

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  return (
    <dialog ref={dialogRef} className={styles.popup} aria-labelledby="itinerary-popup-title" onClose={onClose}>
      <header className={styles.popupHeader}>
        <span>당신의 동해 여정</span>
        <span className={styles.notice}>{isSaved ? "저장된 일정" : "확정 전 일정 제안"}</span>
        <button type="button" className={styles.closeButton} aria-label="일정 창 닫기" onClick={() => dialogRef.current?.close()}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className={styles.popupBody}>
        <h2 id="itinerary-popup-title">{itinerary.title}</h2>
        <p className={styles.meta}>
          {[itinerary.travelDateLabel, departureName && `${departureName} 출발`, itinerary.timeRange].filter(Boolean).join(" · ")}
        </p>

        {coverPhoto?.image && (
          <div className={styles.cover}>
            <Image src={coverPhoto.image} alt={coverPhoto.displayTitle} fill sizes="(max-width: 760px) 100vw, 680px" />
          </div>
        )}

        <dl className={styles.stats}>
          <div><dt>예상 이동 시간</dt><dd>{sumTravelMinutes(itinerary.legs)}분</dd></div>
          <div><dt>둘러볼 장소</dt><dd>{visitCount}곳</dd></div>
          <div><dt>여행 기간</dt><dd>{itinerary.dayCount}일</dd></div>
        </dl>

        <ol className={styles.route} aria-label="이동 순서">
          {itinerary.timeline.map((item, index) => (
            <Fragment key={`${item.placeId ?? item.description}-${index}`}>
              {index > 0 && <ArrowRight size={14} aria-hidden="true" />}
              <li>{item.description}</li>
            </Fragment>
          ))}
        </ol>

        <ol className={styles.timeline}>
          {itinerary.timeline.map((item, index) => (
            <li key={`${item.time}-${index}`}>
              <time>{item.time}</time>
              <div>
                <strong>{item.description}</strong>
                <small>{describeTimelineItem(item, itinerary.legs.find((leg) => leg.fromPlaceId === item.placeId))}</small>
              </div>
            </li>
          ))}
        </ol>
        {notice && <p>{notice}</p>}
        {assumptions?.map((assumption) => <p key={assumption}>{assumption}</p>)}
        {/* 저장 여부는 누르는 버튼이 아니라 안내라서, 버튼 줄이 아닌 정보 쪽(확인 체크 바로 위)에 둔다 */}
        <p className={`${styles.saveNotice} ${isSaved ? styles.saveNoticeDone : ""}`} role="status">
          {isSaved
            ? <><Check size={15} aria-hidden="true" /> 보관함에 저장됐어요</>
            : <><Bookmark size={15} aria-hidden="true" /> 확정하면 보관함에 저장돼요</>}
        </p>
        {onConfirm && <label className="integration-consent"><input type="checkbox" checked={accepted} onChange={(event) => onAcceptedChange(event.target.checked)} />예상 이동 시간과 날씨·출입·주차 등 미확인 조건을 확인했어요.</label>}
        {error && <p role="alert">{error}</p>}
      </div>

      <footer className={styles.actions}>
        {onConfirm && <button type="button" className="button-primary" disabled={!accepted || busy} onClick={onConfirm}>{busy ? "저장 중…" : "이 일정으로 할게"}</button>}
        <button type="button" className={styles.savedLink} onClick={onOpenSaved}>
          보관함 <ArrowRight size={16} aria-hidden="true" />
        </button>
      </footer>
    </dialog>
  );
}
