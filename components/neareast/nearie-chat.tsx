"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUp, Plus, Sparkles } from "lucide-react";
import type { Photo } from "@/lib/neareast-data";
import type { TripPlan } from "@/lib/neareast-trip";
import {
  api,
  jsonRequest,
  mapPlan,
  type ApiPlan,
  type Job,
  type Proposal,
} from "@/lib/neareast-api";
import s from "./nearie.module.css";
import { ItineraryPopup } from "./itinerary-popup";
import { toItinerary } from "@/lib/api/itinerary-api";
import { newTrip } from "@/lib/neareast-trip";

type Turn = { user: string; answer: string; userSentAt?: string; answeredAt?: string };
const missingLabels: Record<string, string> = {
  startsAt: "출발 날짜와 시간",
  endsAt: "종료 날짜와 시간",
  transportMode: "이동 방법(자차 또는 대중교통)",
};
const failureLabels: Record<string, string> = {
  openai_quota_or_rate_limit:
    "AI 요청 한도에 도달했어요. 잠시 후 다시 요청해 주세요.",
  tmap_http_403: "교통 API 권한을 확인해야 해요.",
  transit_route_unavailable: "현재 조건에 맞는 대중교통 경로를 찾지 못했어요.",
  route_call_budget_exhausted:
    "경로 비교 한도에 도달했어요. 방문 장소나 기간을 줄여 주세요.",
};

export function NearieChat({
  trip,
  apply,
  onSave,
  saved,
  photos,
  userId,
  onOpenSaved,
}: {
  onOpenSaved: () => void;
  trip: TripPlan;
  apply: (trip: TripPlan) => void;
  preferred: string[];
  onSave: () => void;
  saved: boolean;
  photos: Photo[];
  userId: string;
}) {
  const [text, setText] = useState(""),
    [history, setHistory] = useState<Turn[]>([]);
  const [pending, setPending] = useState<{
    id: string;
    result: Proposal;
  } | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [isItineraryOpen, setIsItineraryOpen] = useState(false);
  const [activeRequest, setActiveRequest] = useState("");
  const transcript = useRef<HTMLDivElement>(null),
    alive = useRef(true);
  const requestStartedAt = useRef<string | undefined>(undefined);
  const historyKey = `neareast-history:${userId}`,
    jobKey = `neareast-job:${userId}`;
  useEffect(() => {
    alive.current = true;
    try {
      setHistory(JSON.parse(sessionStorage.getItem(historyKey) ?? "[]"));
    } catch {
      setHistory([]);
    }
    const jobId = sessionStorage.getItem(jobKey);
    if (jobId) {
      setBusy(true);
      void poll(jobId)
        .catch((error) => setError(error.message))
        .finally(() => setBusy(false));
    }
    return () => {
      alive.current = false;
    };
  }, [userId]);
  useEffect(() => {
    if (transcript.current)
      transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [history, busy]);
  function answer(user: string, response: string) {
    if (!alive.current) return;
    setHistory((current) => {
      const next = [...current.slice(-9), { user, answer: response, userSentAt: requestStartedAt.current, answeredAt: new Date().toISOString() }];
      sessionStorage.setItem(historyKey, JSON.stringify(next));
      return next;
    });
  }
  async function poll(jobId: string, userText = "진행 중인 요청") {
    for (let attempt = 0; attempt < 180; attempt++) {
      const job = await api<Job>(`/plan-proposals/${jobId}`);
      if (!alive.current) return;
      if (job.status === "failed") {
        sessionStorage.removeItem(jobKey);
        throw new Error(
          failureLabels[job.errorCode ?? ""] ??
            `계획을 만들지 못했어요. 조건을 조정해 주세요. (${job.errorCode ?? "unknown"})`,
        );
      }
      if (job.status === "completed") {
        if (job.result.needsInput?.length) {
          sessionStorage.removeItem(jobKey);
          answer(
            userText,
            `${job.result.needsInput.map((key) => missingLabels[key] ?? key).join(", ")}을 알려 주세요.`,
          );
        } else if (!job.result.feasible) {
          sessionStorage.removeItem(jobKey);
          answer(
            userText,
            "이 조건으로 이동 시간과 촬영 시간대를 맞추기 어려워요. 시간 범위를 늘리거나 필수 장소를 줄여 주세요.",
          );
        } else {
          setPending({ id: job.id, result: job.result });
          setIsItineraryOpen(true);
          setAccepted(false);
          answer(
            userText,
            job.result.explanation ??
              job.result.title ??
              "실제 이동 경로를 확인한 출사 제안이에요.",
          );
        }
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    throw new Error(
      "계획을 계속 계산 중이에요. 이 화면을 다시 열면 진행 상황을 확인할 수 있어요.",
    );
  }
  async function send(value: string) {
    const userText = value.trim();
    if (!userText || busy) return;
    setBusy(true);
    setError("");
    setText("");
    setActiveRequest(userText);
    requestStartedAt.current = new Date().toISOString();
    setPending(null);
    try {
      const clientRequestId = crypto.randomUUID();
      const job = trip.id
        ? await api<Job>(
            `/plans/${trip.id}/revision-proposals`,
            jsonRequest("POST", {
              clientRequestId,
              expectedRevision: trip.revision,
              instruction: userText,
            }),
          )
        : await api<Job>(
            "/plan-proposals",
            jsonRequest("POST", {
              clientRequestId,
              conditions: {
                selectedPhotoIds: trip.photoIds,
                requiredPlaceIds: [
                  ...new Set(
                    photos
                      .filter((photo) => trip.photoIds.includes(photo.id))
                      .flatMap((photo) =>
                        photo.placeId ? [photo.placeId] : [],
                      ),
                  ),
                ],
              },
              instruction: [
                ...history
                  .slice(-8)
                  .map((turn) => `사용자: ${turn.user}\n안내: ${turn.answer}`),
                `현재 사용자 요청: ${userText}`,
              ]
                .join("\n")
                .slice(-4000),
            }),
          );
      sessionStorage.setItem(jobKey, job.id);
      await poll(job.id, userText);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "요청을 처리하지 못했어요.",
      );
    } finally {
      if (alive.current) { setBusy(false); setActiveRequest(""); }
    }
  }
  async function confirm() {
    if (!pending || !accepted || busy) return;
    setBusy(true);
    setError("");
    try {
      const plan = await api<ApiPlan>(
        `/plan-proposals/${pending.id}/confirmations`,
        jsonRequest("POST", { acceptAssumptions: true }),
      );
      apply(mapPlan(plan));
      setPending(null);
      sessionStorage.removeItem(jobKey);
      onSave();
      answer(
        "이 일정으로 할게",
        "확정한 여행을 내 계정의 보관함에 저장했어요. 변경하고 싶은 부분을 말하면 수정안을 제안할게요.",
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : "저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }
  const prompts = trip.id
    ? [
        "같은 장소에서 촬영 시간을 60분으로 늘려줘",
        "필수 장소는 유지하고 이동이 적게 수정해줘",
      ]
    : [
        "내일 10시부터 17시까지 묵호역 출발·도착, 자차로 바다 출사 한 곳 추천해줘",
        "내일 10시부터 17시까지 동해역 출발·도착, 대중교통으로 담은 장소를 여행할게",
      ];
  const itinerary = toItinerary(pending?.result, trip.serverPlan, photos);
  function startNewConversation() {
    setHistory([]);
    setPending(null);
    setError("");
    setIsItineraryOpen(false);
    sessionStorage.removeItem(historyKey);
    sessionStorage.removeItem(jobKey);
    apply(newTrip());
  }
  return (
    <section className={s.chat} aria-label="Neary와 여행 대화">
      <header className={s.chatHeader}>
        <NearyAvatar size="large" />
        <div><h1>Neary</h1><p>취향에서 일정까지, 하나의 대화로</p></div>
        <button type="button" className={s.newChatButton} aria-label="새 대화 시작" onClick={startNewConversation} disabled={busy}>
          <Plus size={18} aria-hidden="true" />
        </button>
      </header>
      <div ref={transcript} className={s.messages} role="log" aria-label="대화 기록" tabIndex={0}>
        <MessageBubble message={{id:"welcome", author:"neary", text:"보고 싶은 장면과 여행 날짜, 이동 방법을 알려 주세요. 담아 둔 장소를 포함해 출사 일정을 제안할게요."}} hideTime />
        {trip.photoIds.length > 0 && <div className={s.inlineCard}><p>담아 둔 장소: {[...new Set(photos.filter((photo) => trip.photoIds.includes(photo.id)).map((photo) => photo.location))].join(" · ")}</p></div>}
        {history.flatMap((turn, index) => [
          <MessageBubble key={`user-${index}`} message={{id:`user-${index}`,author:"user",text:turn.user,sentAt:turn.userSentAt ? new Date(turn.userSentAt) : undefined}} hideTime={!turn.userSentAt} />,
          <MessageBubble key={`neary-${index}`} message={{id:`neary-${index}`,author:"neary",text:turn.answer,sentAt:turn.answeredAt ? new Date(turn.answeredAt) : undefined}} hideTime={!turn.answeredAt} />,
        ])}
        {busy && activeRequest && <MessageBubble message={{id:"active",author:"user",text:activeRequest}} hideTime />}
        {busy && <TypingIndicator />}
        {error && <div role="alert" className={s.inlineCard}><p>{error}</p></div>}
        {itinerary && !isItineraryOpen && !busy && <button type="button" className={s.reopenButton} onClick={() => setIsItineraryOpen(true)}>
          {pending ? "제안된 일정 확인하기" : "저장된 일정 다시 보기"} <ArrowRight size={14} aria-hidden="true" />
        </button>}
        {!busy && <div className={s.quickReplies} aria-label="추천 질문">
          {prompts.map((prompt) => <button type="button" key={prompt} onClick={() => void send(prompt)}>{prompt} <ArrowRight size={14} aria-hidden="true" /></button>)}
        </div>}
      </div>
      <form className={s.composer} onSubmit={(event) => {event.preventDefault(); void send(text);}}>
        <textarea aria-label="Neary에게 여행 요청" placeholder="어떤 장면을 보고 싶은지, 편하게 이야기해 주세요."
          value={text} maxLength={1000} rows={2} onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
            event.preventDefault(); void send(text);
          }} />
        <div className={s.composerFooter}>
          <small>AI 답변은 틀릴 수 있어요 · 열차 시간과 경로는 출발 전에 한 번 더 확인해 주세요</small>
          <button type="submit" disabled={!text.trim() || busy} aria-label="메시지 보내기"><ArrowUp size={18} aria-hidden="true" /></button>
        </div>
      </form>
      {itinerary && isItineraryOpen && <ItineraryPopup itinerary={itinerary} photos={photos}
        onClose={() => setIsItineraryOpen(false)} onOpenSaved={onOpenSaved}
        isSaved={!pending && saved} notice={pending?.result.notice} assumptions={pending?.result.assumptions}
        accepted={accepted} onAcceptedChange={setAccepted} busy={busy} error={error}
        onConfirm={pending ? () => void confirm() : undefined} />}
    </section>
  );
}
type ChatMessage = { id: string; author: "user" | "neary"; text: string; sentAt?: Date; isError?: boolean };
function formatSentTime(sentAt?: Date) { return sentAt?.toLocaleTimeString("ko-KR", {hour:"numeric",minute:"2-digit"}) ?? ""; }
function NearyAvatar({ size = "small" }: { size?: "small" | "large" }) {
  const isLarge = size === "large";

  return (
    <span className={`${s.avatar} ${isLarge ? s.avatarLarge : ""}`} aria-hidden="true">
      <Sparkles size={isLarge ? 18 : 15} />
    </span>
  );
}

function MessageBubble({ message, hideTime = false }: { message: ChatMessage; hideTime?: boolean }) {
  const isUser = message.author === "user";

  return (
    <div className={`${s.messageRow} ${isUser ? s.userRow : s.nearyRow}`}>
      {!isUser && <NearyAvatar />}
      <div className={s.messageBody}>
        {!isUser && <span className={s.author}>NEARY</span>}
        <p className={`${s.bubble} ${message.isError ? s.errorBubble : ""}`}>
          <span className="sr-only">{isUser ? "나: " : "Neary: "}</span>
          {message.text}
        </p>
        {!hideTime && <time className={s.time}>{formatSentTime(message.sentAt)}</time>}
      </div>
    </div>
  );
}

// 계획을 만드는 동안 Neary가 하고 있을 법한 일을 차례로 보여 준다
const THINKING_LINES = [
  "Neary가 주변을 둘러보고 있어요",
  "Neary가 바다 쪽으로 총총 걸어가 보고 있어요",
  "Neary가 빛이 예쁜 시간을 손꼽아 세고 있어요",
  "Neary가 기차 시간표를 뒤적이고 있어요",
  "Neary가 걷기 좋은 길을 골라 보고 있어요",
  "Neary가 지도 위에 동선을 그려 보고 있어요",
];
const THINKING_LINE_INTERVAL_MS = 3200;

function TypingIndicator() {
  const [lineIndex, setLineIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(
      () => setLineIndex((current) => (current + 1) % THINKING_LINES.length),
      THINKING_LINE_INTERVAL_MS,
    );
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className={`${s.messageRow} ${s.nearyRow}`}>
      <span className={s.lookingAround}><NearyAvatar /></span>
      <div className={s.messageBody}>
        <span className={s.author}>NEARY</span>
        {/* 문구가 바뀔 때마다 다시 읽지 않도록, 화면 낭독기에는 한 번만 알린다 */}
        <span className="sr-only" role="status">Neary가 일정을 준비하고 있어요</span>
        <div className={`${s.bubble} ${s.typing}`} aria-hidden="true">
          <span key={lineIndex} className={s.thinkingLine}>{THINKING_LINES[lineIndex]}</span>
          <i /><i /><i />
        </div>
      </div>
    </div>
  );
}
