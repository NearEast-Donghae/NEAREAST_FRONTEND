import { api, ApiError, jsonRequest } from "../neareast-api";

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
  userMessageId?: string;
  message: NearyMessage | null;
  suggestions: string[];
  degraded: boolean;
  tripPhotoIds: string[];
};

const TURN_POLL_INTERVAL_MS = 800;
const TURN_POLL_ATTEMPTS = 100;
const MESSAGE_PAGE_SIZE = 100;
const MAX_MESSAGE_PAGES = 10;
const RETRY_DELAY_MS = 800;
/** 조회가 이만큼 잇달아 실패하면 연결이 끊긴 것으로 본다. 한두 번 끊긴 것으로는 답을 버리지 않는다. */
export const MAX_POLL_FAILURES = 5;

/** crypto.randomUUID는 https와 localhost에만 있다. 같은 공유기의 다른 기기에서 http로 열어도 동작해야 한다. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** 다시 해 보면 될 수 있는 실패인지. 응답을 못 받았거나 서버가 잠깐 죽은 경우다. */
export function isTransientFailure(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status >= 500;
}

/** 서버가 오류 본문에 담아 보낸 사유 코드. */
export function failureCode(error: unknown): string | null {
  if (!(error instanceof ApiError) || typeof error.detail !== "object" || error.detail === null) return null;
  const code = (error.detail as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

/** 앞선 말에 아직 답하고 있어서 거절됐다면, 그 답을 만들고 있는 턴. */
export function turnInProgress(error: unknown): string | null {
  if (failureCode(error) !== "turn_in_progress") return null;
  const turnId = ((error as ApiError).detail as { turnId?: unknown }).turnId;
  return typeof turnId === "string" ? turnId : null;
}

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

export type NearyConversationState = {
  /** 그 대화에 담아 둔 사진. 이 값을 주지 않는 예전 백엔드에서는 null이다. */
  tripPhotoIds: string[] | null;
  /** 아직 답하고 있는 턴. */
  activeTurnId: string | null;
};

/** 대화를 다시 열 때 필요한 상태. */
export async function getConversationState(conversationId: string): Promise<NearyConversationState> {
  const detail = await api<{ tripPhotoIds?: string[]; activeTurnId?: string | null }>(`/conversations/${conversationId}`);
  return { tripPhotoIds: detail.tripPhotoIds ?? null, activeTurnId: detail.activeTurnId ?? null };
}

/** 대화의 메시지를 처음부터 끝까지 읽는다. 한 번에 100개씩만 오므로 긴 대화는 이어서 읽는다. */
export async function listMessages(conversationId: string): Promise<NearyMessage[]> {
  const messages: NearyMessage[] = [];
  for (let page = 0; page < MAX_MESSAGE_PAGES; page++) {
    const { items } = await api<{ items: NearyMessage[] }>(
      `/conversations/${conversationId}/messages?limit=${MESSAGE_PAGE_SIZE}&offset=${page * MESSAGE_PAGE_SIZE}`,
    );
    messages.push(...items);
    if (items.length < MESSAGE_PAGE_SIZE) break;
  }
  return messages.filter((message) => message.role !== "tool");
}

export async function sendTurn(conversationId: string, content: string, tripPhotoIds: string[]): Promise<NearyTurn> {
  const path = `/conversations/${conversationId}/turns`;
  const request = jsonRequest("POST", { clientRequestId: newId(), content, tripPhotoIds });
  try {
    return await api<NearyTurn>(path, request);
  } catch (error) {
    if (!isTransientFailure(error)) throw error;
    // 응답만 못 받았을 뿐 서버에는 닿았을 수 있다. 같은 요청 번호로 다시 보내면 서버가 같은 턴을 돌려준다.
    await wait(RETRY_DELAY_MS);
    return api<NearyTurn>(path, request);
  }
}

export async function getTurn(conversationId: string, turnId: string): Promise<NearyTurn> {
  return api<NearyTurn>(`/conversations/${conversationId}/turns/${turnId}`);
}

/** 턴은 서버에서 백그라운드로 실행된다. 끝날 때까지 조회한다. 화면을 떠나면 null을 돌려준다. */
export async function waitForTurn(conversationId: string, turnId: string, isAlive: () => boolean): Promise<NearyTurn | null> {
  let failures = 0;
  for (let attempt = 0; attempt < TURN_POLL_ATTEMPTS; attempt++) {
    await wait(TURN_POLL_INTERVAL_MS);
    if (!isAlive()) return null;
    try {
      const turn = await getTurn(conversationId, turnId);
      if (turn.status !== "running") return turn;
      failures = 0;
    } catch (error) {
      failures += 1;
      if (!isTransientFailure(error) || failures >= MAX_POLL_FAILURES) throw error;
    }
  }
  throw new Error("답이 늦어지고 있어요. 이 화면을 다시 열면 이어서 보여 드릴게요.");
}
