"use client";
import { useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, Plus } from "lucide-react";
import type { Photo } from "@/lib/neareast-data";
import type { NearyCard, PhotoCardItem, RouteLegCard, SpotCardItem } from "@/lib/api/neary-api";
import s from "./neary-cards.module.css";

const COLLAPSED_PHOTO_COUNT = 6;
const COLLAPSED_SPOT_COUNT = 4;
const TRAVEL_LABELS: Record<RouteLegCard["mode"], string> = { walk: "도보", car: "차", public_transit: "대중교통" };

/** 일정 제안이 지금 어떤 상태인지. 값이 없으면 지나간 제안이다. */
export type ProposalState = "making" | "ready" | "confirmed" | "stale" | "failed";
// 앞은 새 일정 제안, 뒤는 확정해 둔 일정의 수정안일 때의 문장이다.
const PROPOSAL_TEXT: Record<ProposalState, [string, string]> = {
  making: ["일정을 만들고 있어요. 완성되면 바로 보여 드릴게요.", "수정안을 만들고 있어요. 완성되면 바로 보여 드릴게요."],
  ready: ["일정 제안이 준비됐어요.", "수정안이 준비됐어요."],
  confirmed: ["확정해서 보관함에 저장한 일정이에요.", "이 수정안으로 일정을 바꿨어요."],
  stale: ["만든 지 오래돼 확정할 수 없는 제안이에요. 다시 짜 달라고 말해 주세요.", "만든 지 오래돼 받아들일 수 없는 수정안이에요. 다시 요청해 주세요."],
  failed: ["일정을 만들지 못했어요.", "수정안을 만들지 못했어요."],
};
const PAST_PROPOSAL_TEXT: [string, string] = ["이때 일정 제안을 만들었어요.", "이때 수정안을 만들었어요."];

type NearyCardsProps = {
  cards: NearyCard[];
  photos: Photo[];
  tripPhotoIds: string[];
  disabled: boolean;
  proposalStates: Record<string, ProposalState>;
  onOpenPhoto: (photo: Photo) => void;
  onToggleTrip: (photo: Photo) => void;
  onAsk: (text: string) => void;
};

function photoImage(photoId: string): string {
  return `/api/backend/photos/${photoId}/image`;
}

// 기준 장소 자체의 사진에는 "0m"를 붙이지 않는다
const MIN_SHOWN_DISTANCE_METERS = 50;
function isAway(meters: number | null): boolean {
  return meters != null && meters >= MIN_SHOWN_DISTANCE_METERS;
}

export function formatDistance(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)}km` : `${Math.round(meters / 10) * 10}m`;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes}분`;
  return minutes % 60 ? `${Math.floor(minutes / 60)}시간 ${minutes % 60}분` : `${minutes / 60}시간`;
}

export function NearyCards({ cards, photos, tripPhotoIds, disabled, proposalStates, onOpenPhoto, onToggleTrip, onAsk }: NearyCardsProps) {
  const findPhoto = (photoId: string) => photos.find((photo) => photo.id === photoId);

  return (
    <>
      {cards.map((card, index) => {
        const key = `${card.type}-${index}`;
        if (card.type === "photos")
          return <PhotosCard key={key} title={card.title} items={card.items} widened={card.widenedFromMeters != null}
            findPhoto={findPhoto} tripPhotoIds={tripPhotoIds} onOpenPhoto={onOpenPhoto} onToggleTrip={onToggleTrip} />;
        if (card.type === "spots")
          return <SpotsCard key={key} title={card.title} items={card.items} widened={card.widenedFromMeters != null}
            findPhoto={findPhoto} tripPhotoIds={tripPhotoIds} disabled={disabled} onToggleTrip={onToggleTrip} onAsk={onAsk} />;
        if (card.type === "place")
          return (
            <section key={key} className={s.card} aria-label={`${card.name} 정보`}>
              <h3 className={s.title}>{card.name}</h3>
              {card.description && <p className={s.description}>{card.description}</p>}
              {card.light && (
                <p className={s.meta}>
                  일출 {card.light.sunrise} · 일몰 {card.light.sunset} · 빛 좋은 시간 {card.light.morningGolden.join("–")}, {card.light.eveningGolden.join("–")}
                </p>
              )}
              {card.photoIds.length > 0 && (
                <div className={s.strip}>
                  {card.photoIds.map((photoId) => {
                    const photo = findPhoto(photoId);
                    return (
                      <button key={photoId} type="button" className={s.thumb} disabled={!photo} onClick={() => photo && onOpenPhoto(photo)} aria-label={`${card.name} 사진 보기`}>
                        <Image src={photoImage(photoId)} alt="" fill sizes="120px" />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        if (card.type === "trip")
          return (
            <section key={key} className={s.card} aria-label="담은 사진">
              <h3 className={s.title}>담은 사진 {card.photoIds.length}장</h3>
              <p className={s.meta}>{card.places.length ? card.places.map((place) => place.name).join(" · ") : "아직 담은 곳이 없어요"}</p>
            </section>
          );
        if (card.type === "route") return <RouteCard key={key} card={card} />;
        if (card.type === "plan_proposal") {
          const state = proposalStates[card.jobId];
          return (
            <section key={key} className={s.card} aria-label="일정 제안">
              <p className={s.meta}>{(state ? PROPOSAL_TEXT[state] : PAST_PROPOSAL_TEXT)[card.basePlanId ? 1 : 0]}</p>
            </section>
          );
        }
        return null;
      })}
    </>
  );
}

/**
 * 여행에 담는 버튼. 사진 저장(보관함)과 헷갈리지 않게 무엇을 하는 버튼인지 글자로 적는다.
 * 담긴 뒤에는 한 번 더 누르면 빠진다.
 */
function TripButton({ name, isInTrip, isInline = false, onToggle }: { name: string; isInTrip: boolean; isInline?: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={`${s.addButton} ${isInline ? s.addInline : ""} ${isInTrip ? s.isAdded : ""}`} onClick={onToggle}
      aria-pressed={isInTrip} aria-label={isInTrip ? `${name} 여행에 담김, 누르면 빼요` : `${name} 여행에 담기`}>
      {isInTrip ? <Check size={13} aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
      {isInTrip ? "담김" : "담기"}
    </button>
  );
}

type PhotoListProps = {
  title: string;
  widened: boolean;
  findPhoto: (photoId: string) => Photo | undefined;
  tripPhotoIds: string[];
  onToggleTrip: (photo: Photo) => void;
};

function PhotosCard({ title, items, widened, findPhoto, tripPhotoIds, onOpenPhoto, onToggleTrip }: PhotoListProps & { items: PhotoCardItem[]; onOpenPhoto: (photo: Photo) => void }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const visibleItems = isExpanded ? items : items.slice(0, COLLAPSED_PHOTO_COUNT);

  return (
    <section className={s.card} aria-label={title}>
      <h3 className={s.title}>{title} <span>{items.length}장</span></h3>
      {widened && <p className={s.meta}>가까운 곳에 사진이 적어 범위를 넓혀 찾았어요.</p>}
      <div className={s.photoGrid}>
        {visibleItems.map((item) => {
          const photo = findPhoto(item.photoId);
          const isInTrip = tripPhotoIds.includes(item.photoId);
          return (
            <div key={item.photoId} className={s.photo}>
              <button type="button" className={s.photoOpen} disabled={!photo} onClick={() => photo && onOpenPhoto(photo)}
                aria-label={`${item.placeName ?? item.title} 사진 자세히 보기`}>
                <Image src={photoImage(item.photoId)} alt="" fill sizes="(max-width: 700px) 30vw, 180px" />
              </button>
              {(item.placeName || item.distanceMeters != null) && (
                <span className={s.photoLabel}>{[item.placeName, isAway(item.distanceMeters) ? formatDistance(item.distanceMeters!) : null].filter(Boolean).join(" · ")}</span>
              )}
              {photo && <TripButton name={item.placeName ?? item.title} isInTrip={isInTrip} onToggle={() => onToggleTrip(photo)} />}
            </div>
          );
        })}
      </div>
      {items.length > COLLAPSED_PHOTO_COUNT && !isExpanded && (
        <button type="button" className={s.moreButton} onClick={() => setIsExpanded(true)}>{items.length - COLLAPSED_PHOTO_COUNT}장 더 보기</button>
      )}
    </section>
  );
}

function SpotsCard({ title, items, widened, findPhoto, tripPhotoIds, disabled, onToggleTrip, onAsk }: PhotoListProps & { items: SpotCardItem[]; disabled: boolean; onAsk: (text: string) => void }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const visibleItems = isExpanded ? items : items.slice(0, COLLAPSED_SPOT_COUNT);

  return (
    <section className={s.card} aria-label={title}>
      <h3 className={s.title}>{title} <span>{items.length}곳</span></h3>
      {widened && <p className={s.meta}>가까운 곳에 결과가 적어 범위를 넓혀 찾았어요.</p>}
      <ul className={s.spotList}>
        {visibleItems.map((item) => {
          // 장소는 그 장소의 대표 사진으로 담는다
          const photo = item.photoIds.map(findPhoto).find(Boolean);
          const isInTrip = item.photoIds.some((photoId) => tripPhotoIds.includes(photoId));
          const facts = [
            item.photoCount > 0 ? `사진 ${item.photoCount}장` : null,
            item.distanceMeters != null ? formatDistance(item.distanceMeters) : null,
            item.walkSeconds != null ? `도보 ${formatDuration(item.walkSeconds)}` : null,
          ].filter(Boolean);
          return (
            <li key={item.placeId} className={s.spot}>
              <span className={s.spotThumb}>{item.photoIds[0] && <Image src={photoImage(item.photoIds[0])} alt="" fill sizes="64px" />}</span>
              <span className={s.spotBody}>
                <strong>{item.name}</strong>
                {facts.length > 0 && <small>{facts.join(" · ")}</small>}
              </span>
              {item.photoCount > 0 && (
                <button type="button" className={s.textButton} disabled={disabled} onClick={() => onAsk(`${item.name} 사진 보여줘`)}>
                  사진 <ArrowRight size={12} aria-hidden="true" />
                </button>
              )}
              {photo && <TripButton name={item.name} isInTrip={isInTrip} isInline onToggle={() => onToggleTrip(photo)} />}
            </li>
          );
        })}
      </ul>
      {items.length > COLLAPSED_SPOT_COUNT && !isExpanded && (
        <button type="button" className={s.moreButton} onClick={() => setIsExpanded(true)}>{items.length - COLLAPSED_SPOT_COUNT}곳 더 보기</button>
      )}
    </section>
  );
}

function describeLeg(leg: RouteLegCard): string {
  // 직선거리는 경로가 아니므로 시간을 붙이지 않는다
  if (leg.source === "straight_line")
    return `${leg.travelHint === "drive" ? "차로 이동 · " : ""}직선 ${formatDistance(leg.distanceMeters)} (경로 아님)`;
  const duration = leg.durationSeconds != null ? ` ${formatDuration(leg.durationSeconds)}` : "";
  return `${TRAVEL_LABELS[leg.mode]}${duration} · ${formatDistance(leg.distanceMeters)}`;
}

function RouteCard({ card }: { card: Extract<NearyCard, { type: "route" }> }) {
  const names = new Map(card.places.map((place) => [place.placeId, place.name]));

  return (
    <section className={s.card} aria-label="이동 경로">
      <h3 className={s.title}>이동 경로 <span>{card.places.length}곳</span></h3>
      <ol className={s.legs}>
        {card.legs.map((leg) => (
          <li key={`${leg.fromPlaceId}-${leg.toPlaceId}`}>
            <span>{names.get(leg.fromPlaceId)} → {names.get(leg.toPlaceId)}</span>
            <small>{describeLeg(leg)}</small>
          </li>
        ))}
      </ol>
      <p className={s.meta}>
        {card.totalDurationSeconds != null
          ? `전체 ${formatDuration(card.totalDurationSeconds)} · ${formatDistance(card.totalDistanceMeters)}`
          : `전체 ${formatDistance(card.totalDistanceMeters)} · 직선거리 구간은 시간에서 뺐어요`}
      </p>
      {card.onTheWay && card.onTheWay.length > 0 && (
        <p className={s.meta}>가는 길에 들르기 좋은 곳: {card.onTheWay.map((spot) => spot.name).join(" · ")}</p>
      )}
    </section>
  );
}
