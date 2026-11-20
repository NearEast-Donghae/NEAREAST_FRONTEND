"use client";

import { Fragment, useEffect, useRef } from "react";
import Image from "next/image";
import { ArrowRight, Check, X } from "lucide-react";
import { photos } from "@/lib/neareast-data";
import type { Itinerary, RouteLeg, TimelineItem } from "@/lib/api/itinerary-api";
import styles from "./itinerary-popup.module.css";

const DEFAULT_COVER_PHOTO_ID = "2907618";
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
  onClose: () => void;
  onOpenSaved: () => void;
};

// 일정 장소와 이름이 겹치는 사진을 대표 사진으로 쓰고, 없으면 동해 풍경 사진을 쓴다
function findCoverPhoto(itinerary: Itinerary) {
  const placeNames = itinerary.timeline.map((item) => item.description);
  const matchingPhoto = photos.find((photo) => photo.image && placeNames.some(
    (placeName) => placeName.includes(photo.location) || photo.location.includes(placeName),
  ));

  return matchingPhoto ?? photos.find((photo) => photo.id === DEFAULT_COVER_PHOTO_ID);
}

function sumWalkingMinutes(legs: RouteLeg[]): number {
  return legs
    .filter((leg) => leg.mode === "walk")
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
  if (nextLeg?.durationMinutes) details.push(`다음 장소까지 도보 ${nextLeg.durationMinutes}분`);

  return details.join(" · ");
}

export function ItineraryPopup({ itinerary, onClose, onOpenSaved }: ItineraryPopupProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const coverPhoto = findCoverPhoto(itinerary);
  const visitCount = itinerary.timeline.filter((item) => item.type === "visit").length;
  const departureName = itinerary.timeline[0]?.description ?? "";

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  return (
    <dialog ref={dialogRef} className={styles.popup} aria-labelledby="itinerary-popup-title" onClose={onClose}>
      <header className={styles.popupHeader}>
        <span>당신의 동해 여정</span>
        <span className={styles.notice}>도보 경로 기반 예시 일정</span>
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
          <div><dt>예시 도보 시간</dt><dd>{sumWalkingMinutes(itinerary.legs)}분</dd></div>
          <div><dt>둘러볼 장소</dt><dd>{visitCount}곳</dd></div>
          <div><dt>여행 기간</dt><dd>당일</dd></div>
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
                <small>{describeTimelineItem(item, itinerary.legs[index])}</small>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <footer className={styles.actions}>
        <span className={styles.savedState} role="status">
          <Check size={16} aria-hidden="true" /> 보관함에 저장됐어요
        </span>
        <button type="button" className={styles.savedLink} onClick={onOpenSaved}>
          보관함 <ArrowRight size={16} aria-hidden="true" />
        </button>
      </footer>
    </dialog>
  );
}
