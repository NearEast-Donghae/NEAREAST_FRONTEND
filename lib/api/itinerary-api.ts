import type { ApiPlan, Proposal } from "../neareast-api";
import type { Photo } from "../neareast-data";

/** 챗봇 답변의 action.payload를 그대로 일정 요청에 넘기므로, 안의 값은 화면에서 해석하지 않는다. */
export type PlanningConditions = Record<string, unknown>;

export type TimelineItem = {
  time: string;
  description: string;
  type: "start" | "train" | "visit" | "watch" | "meal" | "break" | "end" | null;
  placeId: string | null;
  startsAt: string | null;
  endsAt: string | null;
};

export type RouteLeg = {
  fromPlaceId: string;
  toPlaceId: string;
  mode: "walk" | "train" | "car" | "transit" | "unknown";
  durationMinutes: number | null;
  distanceMeters: number | null;
};

export type Itinerary = {
  id: string;
  title: string;
  travelDate: string | null;
  travelDateLabel: string;
  timeRange: string;
  activities: string[];
  timeline: TimelineItem[];
  legs: RouteLeg[];
  photoIds: string[];
  dayCount: number;
};

export type ItineraryGeneration = {
  status: "feasible" | "infeasible" | string;
  itinerary: Itinerary | null;
  plan: { reason?: string } | null;
};


export function toItinerary(proposal: Proposal | undefined, plan: ApiPlan | undefined, photos: Photo[]): Itinerary | null {
  if (!proposal && !plan) return null;
  const current = proposal ?? plan?.aiProposal;
  const stops = current?.days?.flatMap((day) => day.stops ?? []) ?? plan?.stops ?? [];
  const startsAt = String(current?.conditions?.startsAt ?? plan?.startsAt ?? "");
  const endsAt = String(current?.conditions?.endsAt ?? plan?.conditions?.endsAt ?? "");
  const clock = (value: string) => Number.isNaN(Date.parse(value)) ? "" : new Date(value).toLocaleTimeString("ko-KR", {timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit"});
  return {
    id: plan?.id ?? "proposal", title: current?.title ?? plan?.title ?? "여행 제안",
    travelDate: startsAt || null,
    travelDateLabel: Number.isNaN(Date.parse(startsAt)) ? "" : new Date(startsAt).toLocaleDateString("ko-KR", {timeZone:"Asia/Seoul"}),
    timeRange: [clock(startsAt), clock(endsAt)].filter(Boolean).join(" – "),
    activities: [],
    timeline: stops.map((stop) => ({time:clock(stop.arrivalAt), description:stop.name ?? stop.placeSnapshot?.name ?? photos.find((photo) => photo.placeId === stop.placeId)?.location ?? stop.placeId,
      type:"visit", placeId:stop.placeId, startsAt:stop.arrivalAt, endsAt:stop.departureAt})),
    legs: (current?.days?.flatMap((day) => day.legs ?? []) ?? []).map((leg) => ({
      fromPlaceId:leg.originId, toPlaceId:leg.destinationId, mode:leg.mode === "public_transit" ? "transit" : leg.mode,
      durationMinutes:leg.durationSeconds != null ? Math.round(leg.durationSeconds / 60) : null,
      distanceMeters:leg.distanceMeters ?? null,
    })),
    photoIds: stops.flatMap((stop) => stop.photoId ? [stop.photoId] : []),
    dayCount: current?.days?.length ?? Math.max(1, new Set(stops.map((stop) => new Date(stop.arrivalAt).toLocaleDateString("sv-SE",{timeZone:"Asia/Seoul"}))).size),
  };
}
