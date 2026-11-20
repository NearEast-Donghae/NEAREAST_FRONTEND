import { api, jsonRequest } from "../neareast-api";

/** Neary가 답과 함께 돌려주는 결과 카드. 문장에는 목록이 없으므로 카드를 그려야 결과가 보인다. */
export type PhotoCardItem = {
  photoId: string;
  title: string;
  placeId: string | null;
  placeName: string | null;
  distanceMeters: number | null;
};
export type SpotCardItem = {
  placeId: string;
  name: string;
  category: string;
  distanceMeters: number | null;
  walkSeconds: number | null;
  photoCount: number;
  photoIds: string[];
};
export type RouteLegCard = {
  fromPlaceId: string;
  toPlaceId: string;
  mode: "walk" | "car" | "public_transit";
  source: "tmap" | "straight_line";
  travelHint: "walk" | "drive" | "transit";
  distanceMeters: number;
  durationSeconds: number | null;
};
export type NearyCard =
  | { type: "photos"; title: string; widenedFromMeters?: number | null; items: PhotoCardItem[] }
  | { type: "spots"; title: string; widenedFromMeters?: number | null; items: SpotCardItem[] }
  | {
      type: "place";
      placeId: string;
      name: string;
      description: string;
      photoIds: string[];
      light: { sunrise: string; sunset: string; morningGolden: string[]; eveningGolden: string[] } | null;
    }
  | { type: "trip"; photoIds: string[]; places: { placeId: string; name: string }[]; added: string[]; removed: string[] }
  | {
      type: "route";
      legs: RouteLegCard[];
      places: { placeId: string; name: string }[];
      totalDistanceMeters: number;
      totalDurationSeconds: number | null;
      onTheWay?: { placeId: string; name: string; between: string[]; photoCount: number }[];
    }
  | { type: "plan_proposal"; jobId: string; status: string; basePlanId?: string };

export type NearyMessage = {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  attachments: NearyCard[];
  createdAt: string;
};
export type NearyTurn = {
  turnId: string;
  status: "running" | "completed" | "failed";
  errorCode: string | null;
  message: NearyMessage | null;
  suggestions: string[];
  degraded: boolean;
  tripPhotoIds: string[];
};

const TURN_POLL_INTERVAL_MS = 800;
const TURN_POLL_ATTEMPTS = 100;

/** 새 대화 API가 있는 백엔드인지 확인한다. 없으면 화면은 예전 일정 API로 동작한다. */
export async function isNearyAvailable(): Promise<boolean> {
  try {
    const capabilities = await api<Record<string, unknown>>("/capabilities");
    return "nearyConfigured" in capabilities;
  } catch {
    return false;
  }
}

export async function createConversation(): Promise<string> {
  const conversation = await api<{ id: string }>("/conversations", jsonRequest("POST", {}));
  return conversation.id;
}

export type NearyConversation = { id: string; title: string; updatedAt: string };

/** 이전 대화 목록. 최근에 이어 간 대화가 먼저 온다. */
export async function listConversations(): Promise<NearyConversation[]> {
  const page = await api<{ items: NearyConversation[] }>("/conversations?limit=30");
  return page.items;
}

export async function listMessages(conversationId: string): Promise<NearyMessage[]> {
  const page = await api<{ items: NearyMessage[] }>(`/conversations/${conversationId}/messages?limit=100`);
  return page.items.filter((message) => message.role !== "tool");
}

export async function sendTurn(conversationId: string, content: string, tripPhotoIds: string[]): Promise<NearyTurn> {
  return api<NearyTurn>(
    `/conversations/${conversationId}/turns`,
    jsonRequest("POST", { clientRequestId: crypto.randomUUID(), content, tripPhotoIds }),
  );
}

/** 턴은 서버에서 백그라운드로 실행된다. 끝날 때까지 조회한다. */
export async function waitForTurn(conversationId: string, turnId: string, isAlive: () => boolean): Promise<NearyTurn | null> {
  for (let attempt = 0; attempt < TURN_POLL_ATTEMPTS; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, TURN_POLL_INTERVAL_MS));
    if (!isAlive()) return null;
    const turn = await api<NearyTurn>(`/conversations/${conversationId}/turns/${turnId}`);
    if (turn.status !== "running") return turn;
  }
  throw new Error("답이 늦어지고 있어요. 잠시 후 다시 말해 주세요.");
}
