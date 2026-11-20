import { SLOW_REQUEST_TIMEOUT_MS, apiClient } from "./api-client";
import type { PlanningConditions } from "./itinerary-api";

const MAX_TITLE_LENGTH = 30;

export type ChatResponseDto = {
  reply: string;
  intent: string;
  action: { type: "plan_request"; payload: PlanningConditions } | null;
  chips: string[];
};

type ConversationDto = {
  id: string;
  title: string;
};

type MessageDto = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: string;
  response: ChatResponseDto | null;
};

function createConversationTitle(firstMessage: string): string {
  const title = firstMessage.trim().replace(/\s+/g, " ");
  return title.length > MAX_TITLE_LENGTH ? `${title.slice(0, MAX_TITLE_LENGTH)}…` : title;
}

export async function createConversation(firstMessage: string): Promise<string> {
  const conversation = await apiClient.post<ConversationDto>("/conversations", {
    title: createConversationTitle(firstMessage),
  });
  return conversation.id;
}

/** 백엔드는 requestId가 같은 요청을 한 번만 처리하므로, 다시 보내도 답이 두 번 생기지 않는다. */
export async function sendConversationMessage(conversationId: string, message: string): Promise<ChatResponseDto> {
  const sentMessage = await apiClient.post<MessageDto>(
    `/conversations/${encodeURIComponent(conversationId)}/messages`,
    { clientRequestId: crypto.randomUUID(), content: message },
    { timeoutMs: SLOW_REQUEST_TIMEOUT_MS },
  );

  const response = await apiClient.post<MessageDto>(
    `/conversations/${encodeURIComponent(conversationId)}/responses`,
    { messageId: sentMessage.id }, { timeoutMs: SLOW_REQUEST_TIMEOUT_MS },
  );
  return response.response ?? { reply: response.content, intent: "smalltalk", action: null, chips: [] };
}
