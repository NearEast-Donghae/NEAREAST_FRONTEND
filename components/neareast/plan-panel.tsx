"use client";
import { useState } from "react";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Bookmark, Check, Navigation, X } from "lucide-react";
import { eventAt } from "@/lib/promotions";
import type { Place } from "@/lib/neareast-api";
import { planChanges, type PlanDayView, type PlanLegView, type PlanStopView, type PlanView } from "@/lib/api/plan-view";
import { formatDistance, formatDuration } from "./neary-cards";
import { PlanMap, type MapPath, type MapPoint } from "./plan-map";
import s from "./plan-panel.module.css";

/** proposal: 처음 받은 제안. revision: 확정해 둔 일정을 고친 제안. confirmed: 확정해 보관함에 있는 일정. */
export type PlanKind = "proposal" | "revision" | "confirmed";

const KIND_LABELS: Record<PlanKind, string> = { proposal: "일정 제안", revision: "수정안", confirmed: "확정한 일정" };
const TRAVEL_LABELS: Record<PlanLegView["mode"], string> = { walk: "도보", car: "차", transit: "대중교통", unknown: "이동" };
const TRANSPORT_LABELS: Record<string, string> = { walk: "도보", car: "자동차", public_transit: "대중교통" };
const LONGER_STAY_MINUTES = 30;

type PlanPanelProps = {
  kind: PlanKind;
  view: PlanView;
  /** 수정안일 때, 지금 확정돼 있는 일정. 무엇이 바뀌는지 견주어 보여 준다. */
  confirmedView: PlanView | null;
  places: Place[];
  accepted: boolean;
  onAcceptedChange: (accepted: boolean) => void;
  onConfirm: () => void;
  /** 수정안을 받아들이지 않고 확정해 둔 일정으로 돌아간다. */
  onKeepConfirmed: () => void;
  /** 수정 요청에 답하고 있거나 수정안을 만드는 중이다. */
  isRevising: boolean;
  busy: boolean;
  error: string;
  onClose: () => void;
  onOpenSaved: () => void;
  /** Neary에게 바로 보낼 요청. */
  onAsk: (text: string) => void;
  /** 입력창에 채워 두고 사용자가 이어 쓰게 할 문장. */
  onDraft: (text: string) => void;
};

function clock(time: string): string {
  if (Number.isNaN(Date.parse(time))) return "";
  return new Date(time).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false });
}

function dayLabel(time: string): string {
  if (Number.isNaN(Date.parse(time))) return "";
  return new Date(time).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short" });
}

function stayMinutes(stop: PlanStopView): number {
  return Math.max(0, Math.round((Date.parse(stop.departureAt) - Date.parse(stop.arrivalAt)) / 60000));
}

function describeLeg(leg: PlanLegView): string {
  return [
    TRAVEL_LABELS[leg.mode],
    leg.durationSeconds != null ? formatDuration(leg.durationSeconds) : null,
    leg.distanceMeters != null ? formatDistance(leg.distanceMeters) : null,
  ].filter(Boolean).join(" · ");
}

type Row =
  | { type: "endpoint"; key: string; label: "출발" | "도착"; name: string; time: string }
  | { type: "leg"; key: string; leg: PlanLegView }
  | { type: "stop"; key: string; stop: PlanStopView }
  | { type: "break"; key: string; label: string; time: string; restaurants: string[] };

/**
 * 하루의 일정을 시간순의 줄로 편다: 출발 → 이동 → 장소 → … → 도착. 비워 둔 식사 시간은 그 시각의 자리에 끼운다.
 * 구간은 [출발지→첫 장소, 장소→장소 …, 마지막 장소→도착지] 순서로 온다. 출발·도착 구간이 있는지는 개수로 안다.
 */
function dayRows(day: PlanDayView, dayIndex: number, placeName: (placeId: string) => string): Row[] {
  const { stops, legs } = day;
  const rows: Row[] = [];
  const endLegCount = legs.length - (stops.length - 1);
  const hasKnownShape = stops.length > 0 && endLegCount >= 0 && endLegCount <= 2;
  const hasStartLeg = hasKnownShape && (endLegCount === 2 || (endLegCount === 1 && legs[0].toPlaceId === stops[0].placeId));
  const hasEndLeg = hasKnownShape && (endLegCount === 2 || (endLegCount === 1 && !hasStartLeg));
  let legIndex = 0;
  const pushLeg = () => {
    rows.push({ type: "leg", key: `leg-${dayIndex}-${legIndex}`, leg: legs[legIndex] });
    legIndex += 1;
  };
  if (hasStartLeg) {
    const leg = legs[0];
    // 출발지가 곧 첫 장소면 따로 적지 않는다.
    if (leg.fromPlaceId === leg.toPlaceId) legIndex += 1;
    else {
      rows.push({ type: "endpoint", key: `start-${dayIndex}`, label: "출발", name: placeName(leg.fromPlaceId), time: leg.departureAt ? clock(leg.departureAt) : "" });
      pushLeg();
    }
  }
  stops.forEach((stop, index) => {
    // 구간 수가 맞지 않는 일정은 이동 구간을 어디에 둘지 알 수 없다. 장소만 빠짐없이 보여 준다.
    if (index > 0 && hasKnownShape) pushLeg();
    rows.push({ type: "stop", key: `stop-${dayIndex}-${stop.order}`, stop });
  });
  if (hasEndLeg) {
    const leg = legs[legIndex];
    if (leg.fromPlaceId !== leg.toPlaceId) {
      pushLeg();
      rows.push({ type: "endpoint", key: `end-${dayIndex}`, label: "도착", name: placeName(leg.toPlaceId), time: leg.arrivalAt ? clock(leg.arrivalAt) : "" });
    }
  }
  for (const pause of day.breaks) {
    const restaurants = (pause.suggestions ?? []).map((restaurant) => `${restaurant.name} (직선 ${formatDistance(restaurant.straightMeters)})`);
    const row: Row = { type: "break", key: `break-${dayIndex}-${pause.startsAt}`, label: pause.label, time: `${clock(pause.startsAt)}–${clock(pause.endsAt)}`, restaurants };
    const after = rows.findIndex((candidate) => candidate.type === "stop" && Date.parse(candidate.stop.arrivalAt) >= Date.parse(pause.endsAt));
    if (after === -1) rows.push(row);
    else rows.splice(rows[after - 1]?.type === "leg" ? after - 1 : after, 0, row);
  }
  return rows;
}

function mapData(view: PlanView, places: Place[]): { points: MapPoint[]; paths: MapPath[] } {
  const located = new Map(places.filter((place) => place.latitude != null && place.longitude != null).map((place) => [place.id, place]));
  const points = new Map<string, MapPoint>();
  const paths: MapPath[] = [];
  const stopIds = new Set(view.days.flatMap((day) => day.stops.map((stop) => stop.placeId)));
  for (const stop of view.days.flatMap((day) => day.stops)) {
    const place = located.get(stop.placeId);
    if (place && !points.has(stop.placeId))
      points.set(stop.placeId, { key: stop.placeId, label: String(stop.order), name: stop.name, latitude: place.latitude!, longitude: place.longitude!, kind: "stop" });
  }
  // 출발·도착 지점은 들르는 장소가 아니므로 번호 대신 표시만 한다. 같은 곳에서 떠나고 돌아오면 한 핀에 함께 적는다.
  const markEndpoint = (placeId: string, label: "출발" | "도착") => {
    const place = located.get(placeId);
    if (!place || stopIds.has(placeId)) return;
    const marked = points.get(placeId);
    if (!marked) points.set(placeId, { key: placeId, label, name: place.name, latitude: place.latitude!, longitude: place.longitude!, kind: "endpoint" });
    else if (!marked.label.includes(label)) marked.label = "출발·도착";
  };
  view.days.forEach((day, dayIndex) => {
    day.legs.forEach((leg, index) => {
      // 제자리 구간(출발지가 곧 첫 장소인 경우)은 그릴 길이 없다.
      if (leg.fromPlaceId === leg.toPlaceId) return;
      const isLast = index === day.legs.length - 1;
      if (index === 0) markEndpoint(leg.fromPlaceId, "출발");
      if (isLast) markEndpoint(leg.toPlaceId, "도착");
      const from = located.get(leg.fromPlaceId),
        to = located.get(leg.toPlaceId);
      const isReturn = isLast && !stopIds.has(leg.toPlaceId) && day.stops.length > 0;
      if (leg.path) paths.push({ key: `${dayIndex}-${index}`, lines: leg.path, isStraight: false, isReturn });
      else if (from && to) paths.push({ key: `${dayIndex}-${index}`, lines: [[[from.latitude!, from.longitude!], [to.latitude!, to.longitude!]]], isStraight: true, isReturn });
    });
  });
  return { points: [...points.values()], paths };
}

/** 대화 옆에 놓이는 일정. 제안일 때는 확정을, 확정한 뒤에는 고치기와 길 안내를 여기서 시작한다. */
export function PlanPanel({ kind, view, confirmedView, places, accepted, onAcceptedChange, onConfirm, onKeepConfirmed, isRevising, busy, error, onClose, onOpenSaved, onAsk, onDraft }: PlanPanelProps) {
  const [isDirectionNoticeShown, setIsDirectionNoticeShown] = useState(false);
  const placeName = (placeId: string) => places.find((place) => place.id === placeId)?.name ?? "출발 장소";
  const { points, paths } = mapData(view, places);
  const hasStraightPath = paths.some((path) => path.isStraight);
  const hasReturnPath = paths.some((path) => path.isReturn && !path.isStraight);
  const changes = kind === "revision" && confirmedView ? planChanges(confirmedView, view, clock) : [];
  const canEdit = !busy && !isRevising;
  const meta = [
    view.startsAt ? dayLabel(view.startsAt) : null,
    view.startsAt && view.endsAt ? `${clock(view.startsAt)}–${clock(view.endsAt)}` : null,
    view.transportMode ? TRANSPORT_LABELS[view.transportMode] ?? null : null,
  ].filter(Boolean);

  return (
    <aside className={s.panel} aria-labelledby="plan-panel-title">
      <header className={s.header}>
        <div className={s.headerTop}>
          <span className={`${s.badge} ${kind === "confirmed" ? s.badgeConfirmed : ""}`}>{kind === "confirmed" && <Check size={12} aria-hidden="true" />}{KIND_LABELS[kind]}</span>
          <button type="button" className={s.closeButton} aria-label="일정 접기" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </div>
        <h2 id="plan-panel-title">{view.title}</h2>
        {meta.length > 0 && <p className={s.meta}>{meta.join(" · ")}</p>}
      </header>

      <div className={s.body}>
        {isRevising && <p className={s.revising} role="status">요청하신 대로 일정을 다시 짜고 있어요. 다 되면 여기에 수정안을 보여 드릴게요.</p>}
        <PlanMap points={points} paths={paths} />
        {(hasReturnPath || hasStraightPath) && (
          <p className={s.mapNote}>
            {[hasReturnPath ? "옅은 점선은 마지막 장소에서 돌아가는 길" : null, hasStraightPath ? "굵은 점선은 길을 확인하지 못해 곧게 이은 선" : null].filter(Boolean).join(", ")}이에요.
          </p>
        )}

        <dl className={s.stats}>
          <div><dt>들르는 곳</dt><dd>{view.stopCount}곳</dd></div>
          <div><dt>이동 시간</dt><dd>{view.travelSeconds > 0 ? formatDuration(view.travelSeconds) : "–"}</dd></div>
          <div><dt>이동 거리</dt><dd>{view.distanceMeters > 0 ? formatDistance(view.distanceMeters) : "–"}</dd></div>
        </dl>

        {view.adjustments.length > 0 && (
          <section className={s.adjustments} aria-label="일정을 맞추며 바꾼 점">
            {view.adjustments.map((adjustment) => <p key={adjustment}>{adjustment}</p>)}
          </section>
        )}

        {kind === "revision" && (
          <section className={s.changes} aria-label="바뀌는 점">
            <h3>바뀌는 점</h3>
            {changes.length > 0
              ? <ul>{changes.map((change) => <li key={change.text} className={s[change.kind]}>{change.text}</li>)}</ul>
              : <p>들르는 곳과 시각은 그대로예요. 아래 시간표에서 이동 구간을 확인해 주세요.</p>}
          </section>
        )}

        {view.days.map((day, dayIndex) => (
          <section key={dayIndex} aria-label={view.days.length > 1 ? `${dayIndex + 1}일차 시간표` : "시간표"}>
            {view.days.length > 1 && <h3 className={s.dayTitle}>{dayIndex + 1}일차{day.stops[0] ? ` · ${dayLabel(day.stops[0].arrivalAt)}` : ""}</h3>}
            <ol className={s.timeline}>
              {dayRows(day, dayIndex, placeName).map((row) => {
                if (row.type === "leg") return <li key={row.key} className={s.leg}><span aria-hidden="true" /><small>{describeLeg(row.leg)}</small></li>;
                if (row.type === "break") return <li key={row.key} className={s.pause}><time>{row.time}</time><div><strong>{row.label}</strong><small>일정을 비워 뒀어요</small>{row.restaurants.length > 0 && <small>가까운 식당: {row.restaurants.join(" · ")}</small>}</div></li>;
                if (row.type === "endpoint") return <li key={row.key} className={s.endpoint}><time>{row.time}</time><div><strong>{row.name}</strong><small>{row.label}</small></div></li>;
                const { stop } = row;
                const event = eventAt(stop.placeId, stop.arrivalAt);
                return (
                  <li key={row.key} className={s.stop}>
                    <time>{clock(stop.arrivalAt)}</time>
                    <div>
                      <strong><span className={s.order} aria-hidden="true">{stop.order}</span>{stop.name}</strong>
                      <small>{stayMinutes(stop)}분 머물기 · {clock(stop.departureAt)}에 출발</small>
                      {event && <a className={s.event} href={event.href} target="_blank" rel="noopener noreferrer">이날 여기서 {event.title} <ArrowUpRight size={12} aria-hidden="true" /></a>}
                      <span className={s.stopActions}>
                        <button type="button" disabled={!canEdit} onClick={() => onAsk(`${stop.name}에서 ${LONGER_STAY_MINUTES}분 더 머물게 해줘`)}>{LONGER_STAY_MINUTES}분 더</button>
                        <button type="button" disabled={!canEdit} onClick={() => onAsk(`${stop.name} 빼줘`)}>빼기</button>
                      </span>
                    </div>
                    {stop.photoId && <span className={s.thumb}><Image src={`/api/backend/photos/${stop.photoId}/image`} alt="" fill sizes="56px" /></span>}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}

        <section className={s.edits} aria-label="일정 고치기">
          <h3>바꾸고 싶은 곳이 있나요?</h3>
          <p>왼쪽 대화에 말로 적어도 되고, 아래에서 골라도 돼요.{kind === "confirmed" ? " 수정안을 먼저 보여 드리고, 받아들이기 전에는 지금 일정이 그대로예요." : ""}</p>
          <div className={s.chips}>
            <button type="button" disabled={!canEdit} onClick={() => onAsk("이동이 적게 순서를 다시 짜줘")}>이동 줄이기</button>
            <button type="button" disabled={!canEdit} onClick={() => onAsk("전체적으로 여유 있게 다시 짜줘")}>여유 있게</button>
            <button type="button" disabled={!canEdit} onClick={() => onDraft("출발 시간을 ")}>출발 시간 바꾸기</button>
            <button type="button" disabled={!canEdit} onClick={() => onDraft("일정에 넣고 싶은 곳: ")}>장소 더 넣기</button>
          </div>
        </section>

        {(view.notice || view.assumptions.length > 0) && (
          <details className={s.notes}>
            <summary>가기 전에 확인할 점</summary>
            {view.notice && <p>{view.notice}</p>}
            {view.assumptions.map((assumption) => <p key={assumption}>{assumption}</p>)}
          </details>
        )}
      </div>

      <footer className={s.footer}>
        {error && <p className={s.error} role="alert">{error}</p>}
        {kind === "confirmed" ? (
          <>
            {isDirectionNoticeShown && <p className={s.status} role="status">길 안내는 준비 중이에요. 곧 이 일정 그대로 길을 안내해 드릴게요.</p>}
            <div className={s.actions}>
              <button type="button" className={s.primary} onClick={() => setIsDirectionNoticeShown(true)}>
                <Navigation size={16} aria-hidden="true" /> 길 안내 시작 <span className={s.soon}>준비 중</span>
              </button>
              <button type="button" className={s.secondary} onClick={onOpenSaved}>보관함 <ArrowRight size={15} aria-hidden="true" /></button>
            </div>
          </>
        ) : (
          <>
            {/* 확정이 곧 저장이라는 것을 누르기 전에 알린다 */}
            <p className={s.saveNote}><Bookmark size={14} aria-hidden="true" /> {kind === "revision" ? "바꾸면 보관함의 일정이 이 수정안으로 바뀌어요" : "확정하면 보관함에 저장돼요"}</p>
            <label className={s.consent}>
              <input type="checkbox" checked={accepted} onChange={(event) => onAcceptedChange(event.target.checked)} />
              예상 이동 시간과 날씨·출입·주차 등 미확인 조건을 확인했어요.
            </label>
            <div className={s.actions}>
              <button type="button" className={s.primary} disabled={!accepted || busy} onClick={onConfirm}>
                {busy && !isRevising ? "저장 중…" : kind === "revision" ? "이 수정안으로 바꾸기" : "이 일정으로 확정"}
              </button>
              {kind === "revision" && <button type="button" className={s.secondary} disabled={busy} onClick={onKeepConfirmed}>원래 일정 유지</button>}
            </div>
          </>
        )}
      </footer>
    </aside>
  );
}
