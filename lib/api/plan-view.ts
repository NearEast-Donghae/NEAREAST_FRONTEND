import type { ApiPlan, PlanLeg, PlanStop, Proposal } from "../neareast-api";

/** 일정 화면이 그리는 모양. 제안과 확정한 일정을 같은 모양으로 맞춘다. */
export type PlanStopView = {
  placeId: string;
  name: string;
  arrivalAt: string;
  departureAt: string;
  photoId: string | null;
  /** 일정 전체에서 몇 번째로 들르는 곳인지(1부터). 지도의 번호와 같다. */
  order: number;
};
export type PlanLegView = {
  fromPlaceId: string;
  toPlaceId: string;
  mode: "walk" | "car" | "transit" | "unknown";
  durationSeconds: number | null;
  distanceMeters: number | null;
  departureAt: string | null;
  arrivalAt: string | null;
  /** 경로 API가 준 길. 이어진 선 여러 개이고 점은 [위도, 경도]다. 없으면 지도에 두 장소를 점선으로 잇는다. */
  path: [number, number][][] | null;
};
export type PlanBreakView = {
  label: string;
  startsAt: string;
  endsAt: string;
  /** 그 시각에 있는 곳에서 걸어갈 만한 식당. 거리는 경로가 아니라 직선거리다. */
  suggestions?: { placeId: string; name: string; straightMeters: number }[];
};
export type PlanDayView = { stops: PlanStopView[]; legs: PlanLegView[]; breaks: PlanBreakView[] };
export type PlanView = {
  title: string;
  startsAt: string | null;
  endsAt: string | null;
  transportMode: string | null;
  days: PlanDayView[];
  stopCount: number;
  travelSeconds: number;
  distanceMeters: number;
  explanation: string | null;
  notice: string | null;
  assumptions: string[];
  /** 일정을 맞추려고 뺀 곳이나 줄인 시간. 접어 두지 않고 바로 보여 준다. */
  adjustments: string[];
};

function legMode(mode: PlanLeg["mode"]): PlanLegView["mode"] {
  if (mode === "walk" || mode === "car") return mode;
  return mode === "unknown" ? "unknown" : "transit";
}

function isPoint(value: unknown): value is number[] {
  return Array.isArray(value) && value.length >= 2 && Number.isFinite(value[0]) && Number.isFinite(value[1]);
}

/**
 * 경로 API의 길을 지도에 그릴 선들로 옮긴다.
 * 자동차·도보 경로는 구간별 선의 묶음(MultiLineString)으로, 예전 자료는 선 하나(LineString)로 온다.
 */
function legPath(leg: PlanLeg): [number, number][][] | null {
  const coordinates: unknown[] = leg.geometry?.coordinates ?? [];
  const lines = (coordinates.every(isPoint) ? [coordinates] : coordinates)
    .map((line) => (Array.isArray(line) ? line.filter(isPoint).map((point): [number, number] => [point[1], point[0]]) : []))
    .filter((line) => line.length >= 2);
  return lines.length > 0 ? lines : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

/**
 * 제안(또는 확정한 일정)을 화면이 그릴 모양으로 옮긴다.
 * 확정한 일정은 확정 때의 제안을 그대로 갖고 있으므로 그것을 먼저 쓰고, 없으면 저장된 장소 목록만으로 그린다.
 */
export function toPlanView(proposal: Proposal | undefined, plan: ApiPlan | undefined, placeName: (placeId: string) => string | undefined): PlanView | null {
  const source = proposal ?? plan?.aiProposal ?? undefined;
  const days = source?.days?.length ? source.days : plan?.stops?.length ? [{ feasible: true, stops: plan.stops }] : [];
  if (days.length === 0) return null;
  let order = 0;
  const toStop = (stop: PlanStop): PlanStopView => ({
    placeId: stop.placeId,
    name: stop.name ?? stop.placeSnapshot?.name ?? placeName(stop.placeId) ?? "이름 없는 장소",
    arrivalAt: stop.arrivalAt,
    departureAt: stop.departureAt,
    photoId: stop.photoId ?? stop.representativePhotoId ?? null,
    order: ++order,
  });
  const dayViews = days.map((day): PlanDayView => ({
    stops: (day.stops ?? []).map(toStop),
    legs: (day.legs ?? []).map((leg) => ({
      fromPlaceId: leg.originId,
      toPlaceId: leg.destinationId,
      mode: legMode(leg.mode),
      durationSeconds: leg.durationSeconds ?? null,
      distanceMeters: leg.distanceMeters ?? null,
      departureAt: leg.departureAt ?? null,
      arrivalAt: leg.arrivalAt ?? null,
      path: legPath(leg),
    })),
    breaks: day.breaks ?? [],
  }));
  const legs = dayViews.flatMap((day) => day.legs);
  const conditions = source?.conditions ?? plan?.conditions ?? {};
  return {
    title: source?.title ?? plan?.title ?? "여행 일정",
    startsAt: text(conditions.startsAt) ?? plan?.startsAt ?? null,
    endsAt: text(conditions.endsAt),
    transportMode: text(conditions.transportMode) ?? plan?.transportMode ?? null,
    days: dayViews,
    stopCount: order,
    travelSeconds: legs.reduce((total, leg) => total + (leg.durationSeconds ?? 0), 0),
    distanceMeters: legs.reduce((total, leg) => total + (leg.distanceMeters ?? 0), 0),
    explanation: source?.explanation ?? plan?.explanation ?? null,
    notice: source?.notice ?? null,
    // 서버는 양보한 내용을 확인할 점 앞에도 넣어 준다. 화면에서는 한 번만 보여 준다.
    assumptions: (source?.assumptions ?? []).filter((assumption) => !(source?.adjustments ?? []).includes(assumption)),
    adjustments: source?.adjustments ?? [],
  };
}

export type PlanChange = { kind: "added" | "removed" | "time"; text: string };

/** 수정안이 확정해 둔 일정과 무엇이 다른지. 사용자가 바뀌는 점만 보고 받아들일지 정할 수 있게 한다. */
export function planChanges(before: PlanView, after: PlanView, clock: (time: string) => string): PlanChange[] {
  const beforeStops = before.days.flatMap((day) => day.stops);
  const afterStops = after.days.flatMap((day) => day.stops);
  const changes: PlanChange[] = [];
  for (const stop of afterStops)
    if (!beforeStops.some((earlier) => earlier.placeId === stop.placeId)) changes.push({ kind: "added", text: `${stop.name} 추가` });
  for (const stop of beforeStops)
    if (!afterStops.some((later) => later.placeId === stop.placeId)) changes.push({ kind: "removed", text: `${stop.name} 빠짐` });
  for (const stop of afterStops) {
    const earlier = beforeStops.find((candidate) => candidate.placeId === stop.placeId);
    if (!earlier) continue;
    const stay = (target: PlanStopView) => Math.round((Date.parse(target.departureAt) - Date.parse(target.arrivalAt)) / 60000);
    const details = [
      clock(earlier.arrivalAt) !== clock(stop.arrivalAt) ? `도착 ${clock(earlier.arrivalAt)} → ${clock(stop.arrivalAt)}` : null,
      stay(earlier) !== stay(stop) ? `머무는 시간 ${stay(earlier)}분 → ${stay(stop)}분` : null,
    ].filter(Boolean);
    if (details.length > 0) changes.push({ kind: "time", text: `${stop.name}: ${details.join(", ")}` });
  }
  const sameOrder = (stops: PlanStopView[], kept: PlanStopView[]) => stops.filter((stop) => kept.some((other) => other.placeId === stop.placeId)).map((stop) => stop.placeId).join();
  if (changes.every((change) => change.kind !== "time") && sameOrder(beforeStops, afterStops) !== sameOrder(afterStops, beforeStops))
    changes.push({ kind: "time", text: "들르는 순서가 바뀜" });
  return changes;
}
