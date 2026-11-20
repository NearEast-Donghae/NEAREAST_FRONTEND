import { SLOW_REQUEST_TIMEOUT_MS, apiClient } from "./api-client";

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
};

export type ItineraryGeneration = {
  status: "feasible" | "infeasible" | string;
  itinerary: Itinerary | null;
  plan: { reason?: string } | null;
};

type PlanningRequestDto = {
  id: string;
};

/** 일정 요청을 만들고 바로 일정을 생성한다. 생성된 일정은 백엔드가 그 자리에서 보관함에 저장한다. */
export async function generateItineraryFromChat(
  conversationId: string,
  conditions: PlanningConditions,
): Promise<ItineraryGeneration> {
  const planningRequest = await apiClient.post<PlanningRequestDto>("/planning-requests", {
    source: "chat",
    conversationId,
    conditions,
  });

  return apiClient.post<ItineraryGeneration>(
    `/planning-requests/${encodeURIComponent(planningRequest.id)}/generations`,
    undefined,
    { timeoutMs: SLOW_REQUEST_TIMEOUT_MS },
  );
}
