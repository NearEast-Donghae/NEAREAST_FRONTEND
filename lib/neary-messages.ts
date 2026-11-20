import { ApiError, NetworkError } from "./api/api-client";
import type { ItineraryGeneration } from "./api/itinerary-api";

export const NEARY_WELCOME_MESSAGE =
  "안녕하세요, 동해 여행 플래너 Neary예요.\n언제, 어느 역에서 출발해 어떤 장면을 보고 싶은지 편하게 말해 주세요. 조건이 모이면 하루 일정을 짜 드릴게요.";

export const NEARY_LOGIN_REQUIRED_MESSAGE = "Neary와의 대화와 일정은 계정에 저장돼요. 로그인하면 바로 이어서 이야기할 수 있어요.";

export const NEARY_STARTER_PROMPTS = [
  "내일 묵호역에서 10시부터 17시까지 바다 여행",
  "동해역에서 출발하는 철도 여행 짜줘",
  "많이 걷지 않는 일정으로 부탁해",
];

const GENERATION_FAILURE_MESSAGES: Record<string, string> = {
  walking_limit_exceeded: "말씀하신 도보 시간 안에는 들를 수 없는 곳이 있어요. 걷는 시간을 조금 늘리거나 장소를 줄여 볼까요?",
};

export function getChatErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401:
        return "로그인이 만료됐어요. 다시 로그인한 뒤 이어서 이야기해 주세요.";
      case 429:
        return "질문이 너무 많아요. 잠시 후 다시 보내 주세요.";
      case 503:
        return "Neary가 잠시 답할 수 없어요. 잠시 후 다시 보내 주세요.";
      default:
        return "답변을 받지 못했어요. 잠시 후 다시 보내 주세요.";
    }
  }
  if (error instanceof NetworkError && error.isTimeout) return "답변이 늦어지고 있어요. 잠시 후 다시 보내 주세요.";
  if (error instanceof NetworkError) return "서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.";
  return "알 수 없는 오류가 생겼어요. 잠시 후 다시 보내 주세요.";
}

export function getGenerationErrorMessage(error: unknown): string {
  const isUnsupportedPlace = error instanceof ApiError && error.status === 422;
  if (isUnsupportedPlace) return "아직 도보 경로 정보가 없는 장소가 있어서 일정을 만들지 못했어요. 다른 장소로 바꿔 볼까요?";

  const isRouteServiceDown = error instanceof ApiError && error.status === 503;
  if (isRouteServiceDown) return "지금은 도보 경로를 계산할 수 없어요. 잠시 후 다시 시도해 주세요.";

  return getChatErrorMessage(error);
}

export function getInfeasibleMessage(generation: ItineraryGeneration): string {
  const reason = generation.plan?.reason ?? "";
  return GENERATION_FAILURE_MESSAGES[reason]
    ?? "말씀하신 시간 안에 모든 장소를 둘러보기 어려워요. 시간을 늘리거나 장소를 줄여 볼까요?";
}
