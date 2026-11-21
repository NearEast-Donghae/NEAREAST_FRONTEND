import {
  photos as referencePhotos,
  type Photo,
  type PhotoCategory,
} from "./neareast-data";
import type { TripPlan } from "./neareast-trip";

export type User = {
  id: string;
  email: string;
  nickname: string;
  onboardingCompletedAt: string | null;
};
export type Place = {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  description: string | null;
  kind: string;
  address?: string | null;
};
export type ApiPhoto = {
  id: string;
  externalId: string | null;
  ownerId: string | null;
  title: string;
  description: string | null;
  photographer: string | null;
  capturedAt: string | null;
  capturedAtText: string | null;
  capturedDate?: string | null;
  capturedTime?: string | null;
  capturedTimezone?: string | null;
  aiMetadata?: { timeOfDay?: string; timeEvidence?: string; caption?: string; reviewStatus?: string };
  licenseName: string | null;
  licenseUrl: string | null;
  attribution: string | null;
  cameraLatitude: number | null;
  cameraLongitude: number | null;
  locationText: string | null;
  publicationStatus: string;
  tagIds: string[];
  places: { placeId: string; relation: string }[];
  liked: boolean;
  saved: boolean;
  likeCount: number;
  saveCount?: number;
  source: { title: string; url: string | null; provider: string } | null;
};
export type PlanStop = {
  placeId: string;
  photoId?: string | null;
  /** 제안 단계에서 그 장소를 대표하는 사진. 확정하면 photoId가 된다. */
  representativePhotoId?: string | null;
  name?: string;
  arrivalAt: string;
  departureAt: string;
  placeSnapshot?: { name: string };
};
export type Proposal = {
  feasible: boolean;
  title?: string;
  explanation?: string;
  needsInput?: string[];
  assumptions?: string[];
  /** 일정을 맞추려고 양보하거나 뺀 것. 사용자가 먼저 알아야 하는 내용이다. */
  adjustments?: string[];
  notice?: string;
  conditions?: Record<string, unknown>;
  totalTravelSeconds?: number;
  /** 확정해 둔 일정을 고친 제안이면 그 일정. */
  basePlanId?: string | null;
  days?: {
    feasible: boolean;
    date?: string;
    stops?: PlanStop[];
    reasons?: string[];
    /** 식사 시간처럼 일정을 비워 둔 구간. */
    breaks?: { label: string; startsAt: string; endsAt: string; suggestions?: { placeId: string; name: string; straightMeters: number }[] }[];
    legs?: PlanLeg[];
  }[];
};
export type PlanLeg = {
  originId: string;
  destinationId: string;
  mode: "walk" | "train" | "car" | "transit" | "public_transit" | "unknown";
  durationSeconds?: number;
  distanceMeters?: number;
  departureAt?: string;
  arrivalAt?: string;
  /** 경로 API가 준 길. 선 하나이거나 이어진 선 여러 개이고, 좌표는 [경도, 위도] 순서다. */
  geometry?: { type: string; coordinates: number[][] | number[][][] } | null;
};
export type Job = {
  id: string;
  status: string;
  errorCode?: string;
  result: Proposal;
  completedAt?: string | null;
  /** 이미 확정해 보관함에 저장한 제안이면 그 일정. */
  confirmedPlanId?: string | null;
};
export type ApiPlan = {
  id: string;
  /** Neary와의 대화에서 만든 일정이면 그 대화. 수정 요청은 이 대화로 이어 간다. */
  conversationId?: string | null;
  revision: number;
  title: string;
  startsAt: string | null;
  transportMode: string;
  conditions: Record<string, unknown>;
  stops?: PlanStop[];
  aiProposal?: Proposal | null;
  explanation?: string | null;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** 서버가 보낸 오류 본문. 사유 코드처럼 문장으로 옮길 수 없는 값이 들어 있다. */
    public detail?: unknown,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api/backend${path}`, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers:
      options.body instanceof FormData
        ? options.headers
        : { "Content-Type": "application/json", ...options.headers },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const detail = payload.detail;
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail
              .map((item) => `${item.loc?.slice(1).join(".")}: ${item.msg}`)
              .join(" / ")
          : "요청을 처리하지 못했어요. 입력과 서버 상태를 확인해 주세요.";
    if (response.status === 401)
      window.dispatchEvent(new Event("neareast-auth-expired"));
    throw new ApiError(response.status, message, detail);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
export const jsonRequest = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
export async function allItems<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  for (let offset = 0; ; offset += 100) {
    const page = await api<{ items: T[] }>(
      `${path}${path.includes("?") ? "&" : "?"}limit=100&offset=${offset}`,
    );
    items.push(...page.items);
    if (page.items.length < 100) return items;
  }
}
export function mapPhoto(photo: ApiPhoto, places: Place[]): Photo {
  const estimates = photo.aiMetadata?.reviewStatus === "rejected" ? undefined : photo.aiMetadata;
  const timeLabels: Record<string, string> = {
    morning: "아침", daytime: "낮", evening: "저녁", night: "밤",
    low_sun: "해가 낮은 시간대 · 아침/저녁 구분 불가", twilight: "박명 · 새벽/저녁 구분 불가",
    indoor: "실내 · 시간대 판단 어려움",
  };
  const reference = referencePhotos.find(
    (item) =>
      item.id === photo.externalId ||
      item.id === photo.id ||
      item.id === `commons:${photo.externalId}`,
  );
  const place =
    places.find(
      (item) =>
        item.id ===
        photo.places.find((relation) => relation.relation === "subject")
          ?.placeId,
    ) ?? places.find((item) => item.id === photo.places[0]?.placeId);
  const category: PhotoCategory =
    reference?.category ??
    (photo.tagIds.includes("rail")
      ? "철도"
      : photo.tagIds.includes("snow") || photo.tagIds.includes("winter")
        ? "겨울"
        : photo.tagIds.includes("sea") || photo.tagIds.includes("harbor")
          ? "바다"
          : "마을");
  return {
    id: photo.id,
    title: photo.title,
    displayTitle: reference?.displayTitle ?? photo.title,
    image: `/api/backend/photos/${photo.id}/image`,
    category,
    location: place?.name ?? photo.locationText ?? "장소 정보 미등록",
    description:
      photo.description ??
      estimates?.caption ??
      place?.description ??
      "추가 소개가 아직 등록되지 않았어요.",
    latitude: photo.cameraLatitude ?? place?.latitude ?? Number.NaN,
    longitude: photo.cameraLongitude ?? place?.longitude ?? Number.NaN,
    tags: reference?.tags ?? photo.tagIds,
    aspect: reference?.aspect ?? "landscape",
    photographer: photo.photographer ?? "이름 미등록",
    provider: photo.source?.provider ?? "사용자 업로드",
    photographedAt:
      photo.capturedDate ?? photo.capturedAtText ?? photo.capturedAt?.slice(0, 10) ?? "",
    captureTimeLabel: photo.capturedTime
      ? `${photo.capturedTime}${photo.capturedTimezone ? ` (${photo.capturedTimezone})` : " · 시간대 정보 미제공"}`
      : undefined,
    estimatedTimeLabel: !photo.capturedTime && estimates?.timeOfDay
      ? timeLabels[estimates.timeOfDay] : undefined,
    descriptionIsEstimated: !photo.description && !!estimates?.caption,
    sourceUrl: photo.source?.url ?? "",
    licenseName: photo.licenseName ?? "이용 조건 별도 확인",
    licenseUrl: photo.licenseUrl ?? "",
    attribution: photo.attribution ?? "",
    placeId: place?.id,
    routeCoordinatesAvailable: place?.latitude != null && place?.longitude != null,
    apiSaveCount: photo.saveCount,
    publicationStatus: photo.publicationStatus,
    ...(photo.ownerId
      ? {
          userScene: {
            placeId: photo.id,
            hasCoordinates: photo.cameraLatitude !== null,
          },
        }
      : {}),
  };
}
export function mapPlan(plan: ApiPlan): TripPlan {
  const starts = plan.startsAt ? new Date(plan.startsAt) : null;
  const stops =
    plan.stops ??
    plan.aiProposal?.days?.flatMap((day) => day.stops ?? []) ??
    [];
  return {
    id: plan.id,
    title: plan.title,
    date: starts?.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }) ?? "",
    origin:
      (
        {
          station_mukho: "묵호역",
          station_donghae: "동해역",
          station_chuam: "추암역",
        } as Record<string, string>
      )[String(plan.conditions.startPlaceId)] ?? "출발 장소",
    pace: plan.transportMode === "car" ? "자동차" : "대중교통",
    start: "09:00",
    hours: 6,
    photoIds: stops.flatMap((stop) => (stop.photoId ? [stop.photoId] : [])),
    stays: {},
    revision: plan.revision,
    serverPlan: plan,
  };
}
