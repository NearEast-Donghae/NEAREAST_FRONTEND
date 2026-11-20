"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUp, History, Plus } from "lucide-react";
import MarbleSprite from "@/components/ui/marble-sprite";
import type { Photo } from "@/lib/neareast-data";
import type { TripPlan } from "@/lib/neareast-trip";
import {
  api,
  ApiError,
  jsonRequest,
  mapPlan,
  type ApiPlan,
  type Job,
  type Proposal,
} from "@/lib/neareast-api";
import {
  createConversation,
  isNearyAvailable,
  listConversations,
  listMessages,
  sendTurn,
  waitForTurn,
  type NearyCard,
  type NearyConversation,
  type NearyMessage,
} from "@/lib/api/neary-api";
import s from "./nearie.module.css";
import { ItineraryPopup } from "./itinerary-popup";
import { NearyCards } from "./neary-cards";
import { NearySessions } from "./neary-sessions";
import sessionStyles from "./neary-sessions.module.css";
import { toItinerary } from "@/lib/api/itinerary-api";
import { newTrip } from "@/lib/neareast-trip";

type Turn = { user: string; answer: string; userSentAt?: string; answeredAt?: string };
type Entry = { id: string; author: "user" | "neary"; text: string; sentAt?: string; cards?: NearyCard[] };
// agent: 대화 API(사진·스팟 검색, 담기, 경로, 일정). legacy: 그 API가 없는 백엔드에서 쓰는 예전 일정 전용 흐름.
type ChatMode = "checking" | "agent" | "legacy";
const missingLabels: Record<string, string> = {
  startsAt: "출발 날짜와 시간",
  endsAt: "종료 날짜와 시간",
  transportMode: "이동 방법(자차, 대중교통, 도보)",
};
const failureLabels: Record<string, string> = {
  openai_quota_or_rate_limit:
    "AI 요청 한도에 도달했어요. 잠시 후 다시 요청해 주세요.",
  tmap_http_403: "교통 API 권한을 확인해야 해요.",
  tmap_http_429: "교통 API 한도에 도달했어요. 잠시 후 다시 요청해 주세요.",
  transit_route_unavailable: "현재 조건에 맞는 대중교통 경로를 찾지 못했어요.",
  route_call_budget_exhausted:
    "경로 비교 한도에 도달했어요. 방문 장소나 기간을 줄여 주세요.",
};
const WELCOME_TEXT: Record<ChatMode, string> = {
  checking: "보고 싶은 장면이나 가고 싶은 곳을 편하게 말해 주세요.",
  agent: "사진을 찾거나 갈 만한 곳을 물어보세요. 마음에 드는 곳을 담아 두면 날짜와 이동 방법에 맞춰 일정도 짜 드려요.",
  legacy: "보고 싶은 장면과 여행 날짜, 이동 방법을 알려 주세요. 담아 둔 장소를 포함해 출사 일정을 제안할게요.",
};

export function NearieChat({
  trip,
  apply,
  onSave,
  saved,
  photos,
  userId,
  onOpenSaved,
  onOpenPhoto,
  onToggleTrip,
}: {
  onOpenSaved: () => void;
  trip: TripPlan;
  apply: (trip: TripPlan) => void;
  preferred: string[];
  onSave: () => void;
  saved: boolean;
  photos: Photo[];
  userId: string;
  onOpenPhoto: (photo: Photo) => void;
  onToggleTrip: (photo: Photo) => void;
}) {
  const [text, setText] = useState(""),
    [history, setHistory] = useState<Turn[]>([]);
  const [mode, setMode] = useState<ChatMode>("checking");
  const [entries, setEntries] = useState<Entry[]>([]),
    [suggestions, setSuggestions] = useState<string[]>([]);
  const [pending, setPending] = useState<{
    id: string;
    result: Proposal;
  } | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [isItineraryOpen, setIsItineraryOpen] = useState(false);
  const [activeRequest, setActiveRequest] = useState("");
  const [isSessionsOpen, setIsSessionsOpen] = useState(false),
    [conversations, setConversations] = useState<NearyConversation[] | null>(null);
  const transcript = useRef<HTMLDivElement>(null),
    alive = useRef(true);
  const requestStartedAt = useRef<string | undefined>(undefined);
  const conversationId = useRef<string | null>(null);
  const historyKey = `neareast-history:${userId}`,
    jobKey = `neareast-job:${userId}`,
    conversationKey = `neareast-conversation:${userId}`;
  // 저장해 둔 일정을 열면 그 일정이 만들어진 대화를 이어 간다. 그래야 "등대는 빼줘"가 그 일정을 고친다.
  const planConversationId = trip.serverPlan?.conversationId ?? null;
  const usesAgent = mode === "agent" && (!trip.id || !!planConversationId);
  useEffect(() => {
    alive.current = true;
    void start();
    return () => {
      alive.current = false;
    };
  }, [userId, planConversationId]);
  useEffect(() => {
    const box = transcript.current;
    if (!box) return;
    const last = entries.at(-1);
    const rows = box.querySelectorAll<HTMLElement>(`.${s.nearyRow}`);
    const lastRow = rows[rows.length - 1];
    // 카드가 붙은 답은 길다. 맨 아래로 내리면 답의 첫 줄이 가려지므로 답이 시작하는 곳에 맞춘다.
    if (!busy && mode === "agent" && last?.author === "neary" && last.cards?.length && lastRow)
      box.scrollTop += lastRow.getBoundingClientRect().top - box.getBoundingClientRect().top - 16;
    else box.scrollTop = box.scrollHeight;
  }, [history, entries, busy]);
  async function start() {
    const isAgent = await isNearyAvailable();
    if (!alive.current) return;
    if (!isAgent) {
      setMode("legacy");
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
      return;
    }
    setMode("agent");
    const stored = planConversationId ?? localStorage.getItem(conversationKey);
    if (!stored) return;
    try {
      const messages = await listMessages(stored);
      if (!alive.current) return;
      conversationId.current = stored;
      setEntries(messages.map(toEntry));
      // 마지막 답이 일정 제안이었다면, 그 제안이 다 만들어졌는지 다시 확인해 버튼을 되살린다.
      const proposal = messages.at(-1)?.attachments.find((card) => card.type === "plan_proposal");
      if (proposal?.type === "plan_proposal" && !trip.id)
        void poll(proposal.jobId, "", false).catch(() => undefined);
    } catch {
      // 지워진 대화이거나 다른 계정의 대화다. 다음에 말할 때 새 대화를 만든다.
      localStorage.removeItem(conversationKey);
    }
  }
  function toggleSessions() {
    setIsSessionsOpen((isOpen) => !isOpen);
    if (isSessionsOpen) return;
    setConversations(null);
    void listConversations()
      .then((items) => alive.current && setConversations(items))
      .catch(() => alive.current && setConversations([]));
  }
  /** 이전 대화를 고르면 그 대화의 내용을 불러오고, 다음 말은 그 대화에 이어진다. */
  async function openConversation(selectedId: string) {
    setIsSessionsOpen(false);
    if (selectedId === conversationId.current) return;
    setError("");
    try {
      const messages = await listMessages(selectedId);
      if (!alive.current) return;
      conversationId.current = selectedId;
      localStorage.setItem(conversationKey, selectedId);
      setEntries(messages.map(toEntry));
      setSuggestions([]);
      setPending(null);
      setIsItineraryOpen(false);
      sessionStorage.removeItem(jobKey);
    } catch {
      setError("그 대화를 불러오지 못했어요.");
    }
  }
  function nearySays(response: string, cards?: NearyCard[]) {
    setEntries((current) => [
      ...current,
      { id: crypto.randomUUID(), author: "neary", text: response, sentAt: new Date().toISOString(), cards },
    ]);
  }
  function answer(user: string, response: string) {
    if (!alive.current) return;
    if (mode === "agent" && usesAgent) {
      nearySays(response);
      return;
    }
    setHistory((current) => {
      const next = [...current.slice(-9), { user, answer: response, userSentAt: requestStartedAt.current, answeredAt: new Date().toISOString() }];
      sessionStorage.setItem(historyKey, JSON.stringify(next));
      return next;
    });
  }
  async function poll(jobId: string, userText = "진행 중인 요청", openWhenReady = true) {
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
          if (openWhenReady)
            answer(
              userText,
              `${job.result.needsInput.map((key) => missingLabels[key] ?? key).join(", ")}을 알려 주세요.`,
            );
        } else if (!job.result.feasible) {
          sessionStorage.removeItem(jobKey);
          if (openWhenReady)
            answer(
              userText,
              "이 조건으로 이동 시간과 촬영 시간대를 맞추기 어려워요. 시간 범위를 늘리거나 필수 장소를 줄여 주세요.",
            );
        } else {
          setPending({ id: job.id, result: job.result });
          setAccepted(false);
          if (openWhenReady) {
            setIsItineraryOpen(true);
            answer(
              userText,
              job.result.explanation ??
                job.result.title ??
                "실제 이동 경로를 확인한 출사 제안이에요.",
            );
          }
        }
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    throw new Error(
      "계획을 계속 계산 중이에요. 이 화면을 다시 열면 진행 상황을 확인할 수 있어요.",
    );
  }
  async function askNeary(userText: string) {
    if (!conversationId.current) {
      conversationId.current = await createConversation();
      localStorage.setItem(conversationKey, conversationId.current);
    }
    const conversation = conversationId.current;
    setEntries((current) => [
      ...current,
      { id: crypto.randomUUID(), author: "user", text: userText, sentAt: requestStartedAt.current },
    ]);
    setActiveRequest("");
    const started = await sendTurn(conversation, userText, trip.photoIds);
    const turn = started.status === "running" ? await waitForTurn(conversation, started.turnId, () => alive.current) : started;
    if (!turn || !alive.current) return;
    if (turn.status !== "completed" || !turn.message)
      throw new Error("답을 만들지 못했어요. 다시 한 번 말해 주세요.");
    nearySays(turn.message.content, turn.message.attachments);
    setSuggestions(turn.suggestions);
    // Neary가 담거나 뺐다면 화면의 담은 목록도 같이 바꾼다. 저장된 일정을 보고 있을 때는 건드리지 않는다.
    if (!trip.id && turn.tripPhotoIds.join() !== trip.photoIds.join())
      apply({ ...newTrip(), photoIds: turn.tripPhotoIds });
    const proposal = turn.message.attachments.find((card) => card.type === "plan_proposal");
    if (proposal?.type === "plan_proposal") {
      sessionStorage.setItem(jobKey, proposal.jobId);
      await poll(proposal.jobId, userText);
    }
  }
  async function askPlanner(userText: string) {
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
  }
  async function send(value: string) {
    const userText = value.trim();
    if (!userText || busy || mode === "checking") return;
    setBusy(true);
    setError("");
    setText("");
    setSuggestions([]);
    setActiveRequest(userText);
    requestStartedAt.current = new Date().toISOString();
    setPending(null);
    try {
      await (usesAgent ? askNeary(userText) : askPlanner(userText));
    } catch (error) {
      if (error instanceof ApiError && error.status === 409)
        setError("앞선 요청에 답하고 있어요. 잠시만 기다려 주세요.");
      else if (error instanceof ApiError && error.status === 429)
        setError("잠시 쉬었다가 다시 말해 주세요.");
      else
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
  const defaultPrompts = trip.id
    ? [
        "같은 장소에서 촬영 시간을 60분으로 늘려줘",
        "필수 장소는 유지하고 이동이 적게 수정해줘",
      ]
    : !usesAgent
      ? [
          "내일 10시부터 17시까지 묵호역 출발·도착, 자차로 바다 출사 한 곳 추천해줘",
          "내일 10시부터 17시까지 동해역 출발·도착, 대중교통으로 담은 장소를 여행할게",
        ]
      : trip.photoIds.length > 0
        ? [
            "담은 곳들 걸어서 돌면 얼마나 걸려?",
            "내일 10시부터 17시까지 대중교통으로 담은 곳 일정 짜줘",
          ]
        : ["묵호역 주변 사진 스팟 알려줘", "노을 지는 바다 사진 보여줘"];
  const prompts = usesAgent && suggestions.length > 0 ? suggestions : defaultPrompts;
  const shown: Entry[] = usesAgent
    ? entries
    : history.flatMap((turn, index) => [
        { id: `user-${index}`, author: "user" as const, text: turn.user, sentAt: turn.userSentAt },
        { id: `neary-${index}`, author: "neary" as const, text: turn.answer, sentAt: turn.answeredAt },
      ]);
  const itinerary = toItinerary(pending?.result, trip.serverPlan, photos);
  function startNewConversation() {
    setHistory([]);
    setEntries([]);
    setSuggestions([]);
    setPending(null);
    setError("");
    setIsItineraryOpen(false);
    setIsSessionsOpen(false);
    conversationId.current = null;
    localStorage.removeItem(conversationKey);
    sessionStorage.removeItem(historyKey);
    sessionStorage.removeItem(jobKey);
    apply(newTrip());
  }
  return (
    <section className={s.chat} aria-label="Neary와 여행 대화">
      <header className={s.chatHeader}>
        <NearyProfile />
        <div><h1>Neary</h1><p>취향에서 일정까지, 하나의 대화로</p></div>
        <div className={sessionStyles.actions}>
          {mode === "agent" && (
            <button type="button" className={s.newChatButton} aria-label="이전 대화 보기" aria-expanded={isSessionsOpen} onClick={toggleSessions} disabled={busy}>
              <History size={18} aria-hidden="true" />
            </button>
          )}
          <button type="button" className={s.newChatButton} aria-label="새 대화 시작" onClick={startNewConversation} disabled={busy}>
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
      </header>
      {isSessionsOpen && <NearySessions conversations={conversations} currentId={conversationId.current} onSelect={(selectedId) => void openConversation(selectedId)} />}
      <div ref={transcript} className={s.messages} role="log" aria-label="대화 기록" tabIndex={0}>
        <MessageBubble message={{id:"welcome", author:"neary", text:WELCOME_TEXT[usesAgent ? "agent" : mode === "checking" ? "checking" : "legacy"]}} hideTime />
        {trip.photoIds.length > 0 && <div className={s.inlineCard}><p>담아 둔 장소: {[...new Set(photos.filter((photo) => trip.photoIds.includes(photo.id)).map((photo) => photo.location))].join(" · ")}</p></div>}
        {shown.flatMap((entry) => [
          <MessageBubble key={entry.id} message={{id:entry.id,author:entry.author,text:entry.text,sentAt:entry.sentAt ? new Date(entry.sentAt) : undefined}} hideTime={!entry.sentAt} />,
          entry.cards && entry.cards.length > 0
            ? <NearyCards key={`${entry.id}-cards`} cards={entry.cards} photos={photos} tripPhotoIds={trip.photoIds}
                disabled={busy} onOpenPhoto={onOpenPhoto} onToggleTrip={onToggleTrip} onAsk={(question) => void send(question)} />
            : null,
        ])}
        {busy && activeRequest && <MessageBubble message={{id:"active",author:"user",text:activeRequest}} hideTime />}
        {busy && <TypingIndicator />}
        {error && <div role="alert" className={s.inlineCard}><p>{error}</p></div>}
        {itinerary && !isItineraryOpen && !busy && <button type="button" className={s.reopenButton} onClick={() => setIsItineraryOpen(true)}>
          {pending ? "제안된 일정 확인하기" : "저장된 일정 다시 보기"} <ArrowRight size={14} aria-hidden="true" />
        </button>}
        {!busy && mode !== "checking" && <div className={s.quickReplies} aria-label="추천 질문">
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
function toEntry(message: NearyMessage): Entry {
  return {
    id: message.id,
    author: message.role === "user" ? "user" : "neary",
    text: message.content,
    sentAt: message.createdAt,
    cards: message.role === "assistant" ? message.attachments : undefined,
  };
}
type ChatMessage = { id: string; author: "user" | "neary"; text: string; sentAt?: Date; isError?: boolean };
function formatSentTime(sentAt?: Date) { return sentAt?.toLocaleTimeString("ko-KR", {hour:"numeric",minute:"2-digit"}) ?? ""; }
// 대화창 머리의 Neary 프로필: 커서를 따라 보는 유리 캡슐 캐릭터.
// WebGL 화면을 하나씩 쓰므로(브라우저당 16개 안팎) 메시지마다가 아니라 머리 한 곳에만 둔다
const NEARY_PROFILE_BACKGROUND = "#141613";

function NearyProfile() {
  return (
    <span className={s.profileSprite} aria-hidden="true">
      <MarbleSprite background={NEARY_PROFILE_BACKGROUND} scale={138} follow="page" float={8} />
    </span>
  );
}

function MessageBubble({ message, hideTime = false }: { message: ChatMessage; hideTime?: boolean }) {
  const isUser = message.author === "user";

  return (
    <div className={`${s.messageRow} ${isUser ? s.userRow : s.nearyRow}`}>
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
