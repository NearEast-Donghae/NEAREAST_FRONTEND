"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUp, Check, History, Plus } from "lucide-react";
import MarbleSprite from "@/components/ui/marble-sprite";
import type { Photo } from "@/lib/neareast-data";
import { newTrip, type TripOrigin, type TripPlan } from "@/lib/neareast-trip";
import {
  api,
  ApiError,
  jsonRequest,
  mapPlan,
  type ApiPlan,
  type Job,
  type Place,
  type Proposal,
} from "@/lib/neareast-api";
import {
  createConversation,
  failureCode,
  getConversationState,
  getTurn,
  isNearyAvailable,
  isTransientFailure,
  listConversations,
  listMessages,
  MAX_POLL_FAILURES,
  newId,
  sendTurn,
  turnInProgress,
  waitForTurn,
  type NearyCard,
  type NearyConversation,
  type NearyMessage,
  type NearyTurn,
} from "@/lib/api/neary-api";
import { readStored, removeStored, writeStored } from "@/lib/browser-storage";
import s from "./nearie.module.css";
import { PlanPanel, type PlanKind } from "./plan-panel";
import { NearyCards, type ProposalState } from "./neary-cards";
import { NearySessions } from "./neary-sessions";
import sessionStyles from "./neary-sessions.module.css";
import { toPlanView } from "@/lib/api/plan-view";

type Turn = { user: string; answer: string; userSentAt?: string; answeredAt?: string };
type Entry = { id: string; author: "user" | "neary"; text: string; sentAt?: string; cards?: NearyCard[] };
// agent: 대화 API(사진·스팟 검색, 담기, 경로, 일정). legacy: 그 API가 없는 백엔드에서 쓰는 예전 일정 전용 흐름.
type ChatMode = "checking" | "agent" | "legacy";
/** 답을 기다리다 화면을 떠나도 돌아와서 이어 받을 수 있게 남겨 두는 기록. */
type TurnRecord = { conversationId: string; turnId: string; sentPhotoIds: string[] };
// always: 만들어지면 일정 창을 바로 연다. ifWaited: 화면에 돌아왔을 때 이미 끝나 있던 제안은 버튼만 되살린다.
type OpenWhen = "always" | "ifWaited";
type IsCurrent = () => boolean;

// 백엔드가 제안을 확정해 주는 시간과 같다. 이보다 오래된 제안은 다시 만들어야 한다.
const PROPOSAL_VALID_MS = 30 * 60 * 1000;
const PLAN_POLL_INTERVAL_MS = 2000;
const PLAN_POLL_ATTEMPTS = 180;
const TRIP_NOTICE_MS = 2600;
// 이보다 좁으면 일정이 대화 옆이 아니라 대화 위를 덮는다. nearie.module.css의 기준과 같다.
const SIDE_BY_SIDE_QUERY = "(min-width: 961px)";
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
const REJECTION_TEXT: Record<string, string> = {
  turn_in_progress: "앞선 질문에 아직 답하고 있어요. 답이 오면 다시 보내 주세요.",
  agent_rate_limited: "조금 빠르게 말씀하셨어요. 잠시 뒤에 다시 보내 주세요.",
  agent_daily_limit_reached: "오늘 Neary와 나눌 수 있는 대화를 모두 썼어요. 내일 다시 이야기해요.",
};
const WELCOME_TEXT: Record<ChatMode, string> = {
  checking: "보고 싶은 장면이나 가고 싶은 곳을 편하게 말해 주세요.",
  agent: "사진을 찾거나 갈 만한 곳을 물어보세요. 마음에 드는 곳을 담아 두면 날짜와 이동 방법에 맞춰 일정도 짜 드려요.",
  legacy: "보고 싶은 장면과 여행 날짜, 이동 방법을 알려 주세요. 담아 둔 장소를 포함해 출사 일정을 제안할게요.",
};

/** 실패를 사용자가 읽을 문장으로 옮긴다. 서버의 영어 문장이나 브라우저의 오류 문구를 그대로 보여 주지 않는다. */
function failureText(error: unknown): string {
  const rejection = REJECTION_TEXT[failureCode(error) ?? ""];
  if (rejection) return rejection;
  if (error instanceof ApiError) {
    if (error.status === 401) return "로그인이 만료됐어요. 다시 로그인해 주세요.";
    if (error.status === 409) return "앞선 요청에 답하고 있어요. 잠시만 기다려 주세요.";
    if (error.status === 429) return "잠시 쉬었다가 다시 말해 주세요.";
    if (error.status >= 500) return "서버가 잠시 응답하지 않아요. 조금 뒤에 다시 보내 주세요.";
    return "요청을 처리하지 못했어요. 다시 한 번 말해 주세요.";
  }
  // 요청이 서버에 닿지 못했을 때 브라우저가 던지는 오류다.
  if (error instanceof TypeError) return "연결이 불안정해요. 인터넷을 확인하고 다시 보내 주세요.";
  return error instanceof Error ? error.message : "요청을 처리하지 못했어요.";
}

/** 일정을 짤 수 없을 때, 왜 안 되는지와 어떻게 말하면 되는지를 알려 준다. */
function infeasibleText(proposal: Proposal): string {
  const reasons = new Set((proposal.days ?? []).flatMap((day) => day.reasons ?? []));
  if (reasons.has("walking_limit_exceeded"))
    return "걸어서 가기에는 먼 곳이 있어요. \"대중교통으로 다시 짜줘\"처럼 이동 방법을 바꾸거나, 먼 곳은 빼 달라고 말해 주세요.";
  if (reasons.has("trip_end_exceeded") || reasons.has("return_after_trip_end"))
    return "꼭 가려는 곳만으로도 시간이 모자라요. 시간을 늘리거나 \"갈 수 있는 만큼만 넣어서 짜줘\"라고 말해 주세요.";
  return "이 조건으로는 일정을 맞추기 어려워요. 시간 범위를 늘리거나 이동 방법을 바꿔 주세요.";
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function NearieChat({
  trip,
  apply,
  onSave,
  saved,
  photos,
  places,
  userId,
  onOpenSaved,
  onOpenPhoto,
  onToggleTrip,
  tripOrigin,
  onTripBound,
}: {
  onOpenSaved: () => void;
  trip: TripPlan;
  apply: (trip: TripPlan) => void;
  preferred: string[];
  onSave: () => void;
  saved: boolean;
  photos: Photo[];
  places: Place[];
  userId: string;
  onOpenPhoto: (photo: Photo) => void;
  onToggleTrip: (photo: Photo) => void;
  tripOrigin: TripOrigin;
  /** 담은 사진 묶음이 이제 열려 있는 대화의 것임을 알린다. */
  onTripBound: () => void;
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
  // 보관함에서 일정을 열고 들어왔으면 그 일정부터 보여 준다.
  const [isPlanOpen, setIsPlanOpen] = useState(!!trip.id),
    [planError, setPlanError] = useState("");
  const composer = useRef<HTMLTextAreaElement>(null);
  const [isPlanRequest, setIsPlanRequest] = useState(false);
  const [activeRequest, setActiveRequest] = useState("");
  const [isSessionsOpen, setIsSessionsOpen] = useState(false),
    [conversations, setConversations] = useState<NearyConversation[] | null>(null),
    [hasSessionsFailed, setHasSessionsFailed] = useState(false);
  // 대화를 불러오는 동안에는 보내지 못하게 한다. 그 사이 보낸 말은 엉뚱한 대화에 들어간다.
  const [isLoading, setIsLoading] = useState(true),
    [hasLoadFailed, setHasLoadFailed] = useState(false);
  const [proposalStates, setProposalStates] = useState<Record<string, ProposalState>>({});
  // 담거나 뺐을 때 Neary가 잠깐 알려 준다. 버튼 색만 바뀌면 무슨 일이 일어났는지 알기 어렵다.
  const [tripNotice, setTripNotice] = useState<{ id: number; text: string } | null>(null);
  const transcript = useRef<HTMLDivElement>(null),
    alive = useRef(true);
  const requestStartedAt = useRef<string | undefined>(undefined);
  const conversationId = useRef<string | null>(null);
  // 보여 주는 대화가 바뀔 때마다 올린다. 그 전에 시작한 조회가 늦게 끝나도 지금 화면을 건드리지 못한다.
  const viewVersion = useRef(0),
    hasStarted = useRef(false);
  const isSending = useRef(false),
    wasDelivered = useRef(false);
  // 답을 기다리는 동안에도 사진을 담거나 뺄 수 있다. 보낼 때의 값이 아니라 지금 값을 봐야 한다.
  const latestTrip = useRef(trip);
  const noticedCount = useRef(trip.photoIds.length),
    isQuietTripChange = useRef(false);
  const historyKey = `neareast-history:${userId}`,
    jobKey = `neareast-job:${userId}`,
    conversationKey = `neareast-conversation:${userId}`,
    turnKey = `neareast-turn:${userId}`;
  // 저장해 둔 일정을 열면 그 일정이 만들어진 대화를 이어 간다. 그래야 "등대는 빼줘"가 그 일정을 고친다.
  const planConversationId = trip.serverPlan?.conversationId ?? null;
  const usesAgent = mode === "agent" && (!trip.id || !!planConversationId);
  useEffect(() => {
    latestTrip.current = trip;
  });
  useEffect(() => {
    const count = trip.photoIds.length,
      previous = noticedCount.current,
      isQuiet = isQuietTripChange.current;
    noticedCount.current = count;
    isQuietTripChange.current = false;
    // 대화를 열면서 되살린 사진이나 새 대화로 비운 것은 사용자가 방금 담고 뺀 일이 아니다.
    if (count === previous || isQuiet || trip.id) return;
    const text = count > previous ? `여행에 담았어요. 지금 ${count}장이에요.` : count === 0 ? "담은 사진을 모두 뺐어요." : `여행에서 뺐어요. 지금 ${count}장이에요.`;
    setTripNotice({ id: Date.now(), text });
    const timer = window.setTimeout(() => setTripNotice(null), TRIP_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [trip.photoIds.length, trip.id]);
  useEffect(() => {
    alive.current = true;
    // 이 대화에서 방금 확정한 일정이거나 화면이 이미 맞는 대화를 보여 주고 있으면 다시 불러오지 않는다.
    // 다시 불러오면 화면에만 있던 안내 문장이 사라진다.
    const isAlreadyOpen = hasStarted.current && (!planConversationId || planConversationId === conversationId.current);
    if (!isAlreadyOpen) void start();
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

  /** 보여 주는 대화를 바꾸고, 지금부터의 작업이 아직 이 화면의 것인지 묻는 함수를 돌려준다. */
  function changeView(): IsCurrent {
    const version = ++viewVersion.current;
    return () => alive.current && version === viewVersion.current;
  }
  function currentView(): IsCurrent {
    const version = viewVersion.current;
    return () => alive.current && version === viewVersion.current;
  }
  /** 화면에 들어왔을 때 어느 대화를 보여 줄지 정한다. */
  async function start() {
    const isCurrent = changeView();
    let hasFailed = false;
    setIsLoading(true);
    setHasLoadFailed(false);
    try {
      const isAgent = await isNearyAvailable();
      if (!isCurrent()) return;
      // 대화 밖에서 새로 담아 온 여행이다. 이전 대화에 섞지 않고 새 대화로 맞는다.
      const startsNew = tripOrigin === "new" && !planConversationId;
      if (!isAgent) {
        startLegacy(startsNew);
        return;
      }
      setMode("agent");
      if (startsNew) {
        resetConversation();
        return;
      }
      const stored = planConversationId ?? readStored("local", conversationKey);
      if (!stored) return;
      try {
        // 페이지를 새로 연 뒤라면 그 대화에 담아 둔 사진도 되살린다. 손댄 뒤라면 화면의 것이 더 새롭다.
        await load(stored, tripOrigin === "untouched" ? "adopt" : "keep", isCurrent);
      } catch (error) {
        if (!isCurrent()) return;
        // 지워진 대화이거나 다른 계정의 대화다. 다음에 말할 때 새 대화를 만든다.
        if (error instanceof ApiError && (error.status === 403 || error.status === 404))
          removeStored("local", conversationKey);
        else {
          hasFailed = true;
          setHasLoadFailed(true);
        }
      }
    } finally {
      if (isCurrent()) {
        hasStarted.current = true;
        setIsLoading(false);
        // 다시 불러오기를 누르면 담아 둔 사진도 그때 되살려야 하므로, 실패했을 때는 출처를 그대로 둔다.
        if (!hasFailed) onTripBound();
      }
    }
  }
  function startLegacy(startsNew: boolean) {
    setMode("legacy");
    if (startsNew) {
      removeStored("session", historyKey);
      removeStored("session", jobKey);
      setHistory([]);
      return;
    }
    try {
      const stored: unknown = JSON.parse(readStored("session", historyKey) ?? "[]");
      setHistory(Array.isArray(stored) ? stored : []);
    } catch {
      setHistory([]);
    }
    const jobId = readStored("session", jobKey);
    if (jobId) {
      setBusy(true);
      void poll(jobId, (response) => recordLegacy("진행 중인 요청", response))
        .catch((error) => setError(failureText(error)))
        .finally(() => setBusy(false));
    }
  }
  /** 대화 하나를 화면에 연다. 끊겼던 답과 만들던 일정도 이어 받는다. */
  async function load(target: string, basket: "adopt" | "keep", isCurrent: IsCurrent) {
    const [messages, state] = await Promise.all([
      listMessages(target),
      // 담아 둔 사진과 진행 중인 턴을 몰라도 대화는 열 수 있다.
      getConversationState(target).catch(() => ({ tripPhotoIds: null, activeTurnId: null })),
    ]);
    if (!isCurrent()) return;
    conversationId.current = target;
    writeStored("local", conversationKey, target);
    removeStored("session", jobKey);
    setEntries(messages.map(toEntry));
    setSuggestions([]);
    setPending(null);
    setProposalStates({});
    setPlanError("");
    // 저장된 일정을 열고 들어온 대화면 그 일정을 계속 보여 준다. 다른 대화로 옮기면 접는다.
    setIsPlanOpen(basket === "keep" && !!latestTrip.current.id);
    setError("");
    if (basket === "adopt") adoptBasket(state.tripPhotoIds);
    const record = readTurnRecord();
    const waited = record?.conversationId === target ? record : null;
    // 다른 대화에서 기다리던 답은 그 대화에 남아 있다. 이 대화의 담은 사진에 섞지 않는다.
    if (record && !waited) removeStored("session", turnKey);
    const turnId = waited?.turnId ?? state.activeTurnId;
    if (turnId) void resumeTurn(target, turnId, waited?.sentPhotoIds ?? null, isCurrent);
    else restoreProposal(messages, isCurrent);
  }
  function readTurnRecord(): TurnRecord | null {
    try {
      const record = JSON.parse(readStored("session", turnKey) ?? "null") as Partial<TurnRecord> | null;
      if (record && typeof record.conversationId === "string" && typeof record.turnId === "string" && Array.isArray(record.sentPhotoIds))
        return record as TurnRecord;
    } catch {
      // 읽을 수 없는 기록은 없는 것으로 본다.
    }
    return null;
  }
  /** 그 대화에 담아 둔 사진을 화면의 담은 목록으로 삼는다. 열려 있던 저장 일정은 닫힌다. */
  function adoptBasket(storedIds: string[] | null) {
    const current = latestTrip.current;
    // 그 사이 지워졌거나 이 화면이 모르는 사진은 담은 것으로 세지 않는다.
    const knownIds = new Set(photos.map((photo) => photo.id));
    const photoIds = (storedIds ?? []).filter((photoId) => knownIds.has(photoId));
    if (current.id || photoIds.join() !== current.photoIds.join()) {
      isQuietTripChange.current = true;
      apply({ ...newTrip(), photoIds });
    }
  }
  /** Neary가 답하면서 담거나 뺀 것을 화면의 담은 목록에 반영한다. */
  function syncBasket(answeredIds: string[], sentPhotoIds: string[] | null) {
    const current = latestTrip.current;
    // 저장된 일정을 보고 있을 때는 건드리지 않는다.
    if (current.id) return;
    let photoIds = answeredIds;
    if (sentPhotoIds) {
      // 답을 기다리는 동안 사용자가 직접 담거나 뺀 것은 남기고, Neary가 바꾼 것만 옮긴다.
      const removedIds = sentPhotoIds.filter((photoId) => !answeredIds.includes(photoId));
      const addedIds = answeredIds.filter((photoId) => !sentPhotoIds.includes(photoId));
      const keptIds = current.photoIds.filter((photoId) => !removedIds.includes(photoId));
      photoIds = [...keptIds, ...addedIds.filter((photoId) => !keptIds.includes(photoId))];
    }
    if (photoIds.join() !== current.photoIds.join()) apply({ ...newTrip(), photoIds });
  }
  function toggleSessions() {
    setIsSessionsOpen((isOpen) => !isOpen);
    if (isSessionsOpen) return;
    setConversations(null);
    setHasSessionsFailed(false);
    void listConversations()
      .then((items) => alive.current && setConversations(items))
      .catch(() => alive.current && setHasSessionsFailed(true));
  }
  /** 이전 대화를 고르면 그 대화의 내용을 불러오고, 다음 말은 그 대화에 이어진다. */
  async function openConversation(selectedId: string) {
    setIsSessionsOpen(false);
    if (selectedId === conversationId.current || busy || isLoading) return;
    const isCurrent = changeView();
    const current = latestTrip.current;
    // 보관함에서 연 일정은 그 일정의 대화에 속하므로, 다른 대화로 옮기면 닫고 그 대화에 담아 둔 사진을 보여 준다.
    // 직접 담아 둔 사진이 있으면 그대로 둔다. 말없이 바꾸면 고른 사진을 잃는다.
    const basket = current.id || current.photoIds.length === 0 ? "adopt" : "keep";
    setIsLoading(true);
    setHasLoadFailed(false);
    setError("");
    try {
      await load(selectedId, basket, isCurrent);
    } catch {
      if (isCurrent()) setError("그 대화를 불러오지 못했어요. 잠시 후 다시 골라 주세요.");
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
  }
  function nearySays(response: string, showTime = true) {
    setEntries((current) => [
      ...current,
      { id: newId(), author: "neary", text: response, sentAt: showTime ? new Date().toISOString() : undefined },
    ]);
  }
  function recordLegacy(user: string, response: string) {
    if (!alive.current) return;
    setHistory((current) => {
      const next = [...current.slice(-9), { user, answer: response, userSentAt: requestStartedAt.current, answeredAt: new Date().toISOString() }];
      writeStored("session", historyKey, JSON.stringify(next));
      return next;
    });
  }
  function markProposal(jobId: string, state: ProposalState) {
    setProposalStates((current) => (current[jobId] === state ? current : { ...current, [jobId]: state }));
  }
  /** 일정 제안이 다 만들어질 때까지 기다렸다가, 결과를 report로 대화에 붙인다. 기다려서 받은 결과면 isFresh가 true다. */
  async function poll(jobId: string, report: (response: string, isFresh: boolean) => void, openWhen: OpenWhen = "always", isCurrent: IsCurrent = () => alive.current) {
    let hasWaited = openWhen === "always",
      failures = 0;
    if (hasWaited) markProposal(jobId, "making");
    for (let attempt = 0; attempt < PLAN_POLL_ATTEMPTS; attempt++) {
      let job: Job | null = null;
      try {
        job = await api<Job>(`/plan-proposals/${jobId}`);
        failures = 0;
      } catch (error) {
        // 한두 번 끊긴 것으로 만들고 있는 일정을 버리지 않는다.
        failures += 1;
        if (!isTransientFailure(error) || failures >= MAX_POLL_FAILURES) throw error;
      }
      if (!isCurrent()) return;
      if (job?.status === "failed") {
        removeStored("session", jobKey);
        markProposal(jobId, "failed");
        throw new Error(
          failureLabels[job.errorCode ?? ""] ??
            `계획을 만들지 못했어요. 조건을 조정해 주세요. (${job.errorCode ?? "unknown"})`,
        );
      }
      if (job?.status === "completed") {
        const isStale = !!job.completedAt && Date.now() - new Date(job.completedAt).getTime() > PROPOSAL_VALID_MS;
        if (job.confirmedPlanId) {
          removeStored("session", jobKey);
          markProposal(jobId, "confirmed");
        } else if (job.result.needsInput?.length) {
          removeStored("session", jobKey);
          setProposalStates({});
          report(`${job.result.needsInput.map((key) => missingLabels[key] ?? key).join(", ")}을 알려 주세요.`, hasWaited);
        } else if (!job.result.feasible) {
          removeStored("session", jobKey);
          setProposalStates({});
          report(infeasibleText(job.result), hasWaited);
        } else if (!hasWaited && isStale) {
          // 오래전에 만든 제안은 서버가 확정해 주지 않는다. 확인 버튼을 되살리지 않는다.
          removeStored("session", jobKey);
          markProposal(jobId, "stale");
        } else {
          setPending({ id: job.id, result: job.result });
          setAccepted(false);
          markProposal(jobId, "ready");
          setPlanError("");
          // 대화 옆에 나란히 놓일 때는 바로 보여 준다. 대화를 덮는 좁은 화면에서는 기다리던 일정일 때만 연다.
          if (hasWaited || window.matchMedia(SIDE_BY_SIDE_QUERY).matches) setIsPlanOpen(true);
          report(job.result.explanation ?? job.result.title ?? "실제 이동 경로를 확인한 출사 제안이에요.", hasWaited);
        }
        return;
      }
      if (job) {
        hasWaited = true;
        markProposal(jobId, "making");
      }
      await wait(PLAN_POLL_INTERVAL_MS);
    }
    throw new Error(
      "계획을 계속 계산 중이에요. 이 화면을 다시 열면 진행 상황을 확인할 수 있어요.",
    );
  }
  /** 마지막 답이 일정 제안이었다면 그 제안이 어떻게 됐는지 확인해, 확인 버튼이나 실패 안내를 되살린다. */
  function restoreProposal(messages: NearyMessage[], isCurrent: IsCurrent) {
    const proposal = messages.at(-1)?.attachments.find((card) => card.type === "plan_proposal");
    if (proposal?.type !== "plan_proposal") return;
    // 돌아와 보니 이미 끝나 있던 제안의 안내에는 지금 시각을 붙이지 않는다.
    void poll(proposal.jobId, nearySays, "ifWaited", isCurrent).catch((error) => {
      if (isCurrent()) setError(failureText(error));
    });
  }
  /** 끝난 턴의 답, Neary가 바꾼 담은 사진, 이어서 만들고 있는 일정을 화면에 반영한다. */
  async function finishTurn(turn: NearyTurn, sentPhotoIds: string[] | null, openWhen: OpenWhen, isCurrent: IsCurrent) {
    removeStored("session", turnKey);
    const reply = turn.message;
    if (turn.status !== "completed" || !reply)
      throw new Error("답을 만들지 못했어요. 다시 한 번 말해 주세요.");
    // 화면을 떠난 사이 끝난 답은 대화를 불러올 때 이미 들어와 있다.
    setEntries((current) => (current.some((entry) => entry.id === reply.id) ? current : [...current, toEntry(reply)]));
    setSuggestions(turn.suggestions);
    syncBasket(turn.tripPhotoIds, sentPhotoIds);
    const proposal = reply.attachments.find((card) => card.type === "plan_proposal");
    if (proposal?.type === "plan_proposal") {
      writeStored("session", jobKey, proposal.jobId);
      await poll(proposal.jobId, nearySays, openWhen, isCurrent);
    }
  }
  /** 답을 기다리다 화면을 떠났던 턴을 이어 받는다. 그 사이 끝났다면 결과만 반영한다. */
  async function resumeTurn(conversation: string, turnId: string, sentPhotoIds: string[] | null, isCurrent: IsCurrent) {
    setBusy(true);
    try {
      let turn: NearyTurn | null = await getTurn(conversation, turnId);
      if (turn.status === "running") turn = await waitForTurn(conversation, turnId, isCurrent);
      if (!turn || !isCurrent()) return;
      await finishTurn(turn, sentPhotoIds, "ifWaited", isCurrent);
    } catch (error) {
      if (!isCurrent()) return;
      // 없어진 턴은 기다릴 것이 없다. 조용히 잊는다.
      if (error instanceof ApiError && error.status === 404) removeStored("session", turnKey);
      else setError(failureText(error));
    } finally {
      if (isCurrent()) setBusy(false);
    }
  }
  async function openNewConversation(): Promise<string> {
    const created = await createConversation();
    conversationId.current = created;
    writeStored("local", conversationKey, created);
    return created;
  }
  async function askNeary(userText: string, isCurrent: IsCurrent) {
    let conversation = conversationId.current ?? (await openNewConversation());
    const sentPhotoIds = [...latestTrip.current.photoIds];
    let started: NearyTurn;
    try {
      started = await sendTurn(conversation, userText, sentPhotoIds);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
      // 그 사이 지워진 대화다. 새 대화를 만들어 같은 말을 한 번 더 보낸다.
      conversation = await openNewConversation();
      started = await sendTurn(conversation, userText, sentPhotoIds);
    }
    wasDelivered.current = true;
    const record: TurnRecord = { conversationId: conversation, turnId: started.turnId, sentPhotoIds };
    writeStored("session", turnKey, JSON.stringify(record));
    if (!isCurrent()) return;
    // 서버가 받은 뒤에야 대화에 올린다. 거절된 말이 보낸 것처럼 남으면 안 된다.
    setEntries((current) => [
      ...current,
      { id: started.userMessageId ?? newId(), author: "user", text: userText, sentAt: requestStartedAt.current },
    ]);
    setActiveRequest("");
    // 보고 있던 제안은 그대로 둔다. 고쳐 달라고 할 때마다 일정이 사라지면 무엇을 고치는지 볼 수 없다.
    // 새 제안이 오면 그때 바뀐다.
    const turn = started.status === "running" ? await waitForTurn(conversation, started.turnId, isCurrent) : started;
    if (!turn || !isCurrent()) return;
    await finishTurn(turn, sentPhotoIds, "always", isCurrent);
  }
  async function askPlanner(userText: string) {
    const clientRequestId = newId();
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
    wasDelivered.current = true;
    writeStored("session", jobKey, job.id);
    await poll(job.id, (response) => recordLegacy(userText, response));
  }
  async function send(value: string) {
    const userText = value.trim();
    // busy는 다음 렌더에야 바뀐다. 엔터와 버튼이 겹쳐 같은 말이 두 번 나가지 않게 따로 막는다.
    if (!userText || busy || isLoading || mode === "checking" || isSending.current) return;
    isSending.current = true;
    wasDelivered.current = false;
    const isCurrent = currentView();
    let unansweredTurnId: string | null = null;
    setBusy(true);
    setError("");
    setText("");
    setSuggestions([]);
    setActiveRequest(userText);
    requestStartedAt.current = new Date().toISOString();
    try {
      await (usesAgent ? askNeary(userText, isCurrent) : askPlanner(userText));
    } catch (error) {
      if (alive.current) {
        setError(failureText(error));
        // 서버에 들어가지 않은 말은 입력창에 돌려준다. 다시 쓰게 하지 않는다.
        if (!wasDelivered.current) setText((current) => current || userText);
        if (usesAgent) unansweredTurnId = turnInProgress(error);
      }
    } finally {
      isSending.current = false;
      if (alive.current) { setBusy(false); setActiveRequest(""); }
    }
    // 앞선 말에 아직 답하고 있어서 거절됐다면, 그 답을 이어 받아 보여 준다.
    if (unansweredTurnId && conversationId.current && isCurrent())
      void resumeTurn(conversationId.current, unansweredTurnId, null, isCurrent);
  }
  async function confirm() {
    if (!pending || !accepted || busy) return;
    const proposalId = pending.id;
    setBusy(true);
    setPlanError("");
    try {
      const plan = await api<ApiPlan>(
        `/plan-proposals/${proposalId}/confirmations`,
        jsonRequest("POST", { acceptAssumptions: true }),
      );
      apply(mapPlan(plan));
      setPending(null);
      markProposal(proposalId, "confirmed");
      removeStored("session", jobKey);
      onSave();
      const confirmation = "확정한 여행을 내 계정의 보관함에 저장했어요. 변경하고 싶은 부분을 말하면 수정안을 제안할게요.";
      if (usesAgent) nearySays(confirmation);
      else recordLegacy("이 일정으로 할게", confirmation);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        // 만든 지 30분이 지난 제안은 서버가 확정해 주지 않는다.
        markProposal(proposalId, "stale");
        setPlanError("제안한 지 시간이 지나 확정할 수 없어요. 대화에 \"일정 다시 짜줘\"라고 말하면 새로 만들어 드려요.");
      } else setPlanError(failureText(error));
    } finally {
      if (alive.current) setBusy(false);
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
  const placeName = (placeId: string) =>
    places.find((place) => place.id === placeId)?.name ?? photos.find((photo) => photo.placeId === placeId)?.location;
  const confirmedView = toPlanView(undefined, trip.serverPlan, placeName);
  const proposedView = pending ? toPlanView(pending.result, undefined, placeName) : null;
  const planView = proposedView ?? confirmedView;
  // 확정해 둔 일정이 열려 있는 채로 받은 제안은 그 일정의 수정안이다.
  const planKind: PlanKind = !proposedView ? "confirmed" : trip.id ? "revision" : "proposal";
  // 일정 화면에서 보낸 요청에 답하고 있거나, 새 제안을 만들고 있는 동안이다.
  const isRevising = (busy && isPlanRequest) || Object.values(proposalStates).includes("making");
  function keepConfirmedPlan() {
    setPending(null);
    setProposalStates({});
    setPlanError("");
    nearySays("원래 일정을 그대로 둘게요. 다르게 고치고 싶으면 말해 주세요.");
  }
  /** 일정 화면에서 고른 요청을 입력창에 채워, 사용자가 이어 쓰게 한다. */
  function draftRequest(draft: string) {
    setText(draft);
    // 좁은 화면에서는 일정이 대화를 덮고 있다. 접어야 입력창이 보인다.
    if (!window.matchMedia(SIDE_BY_SIDE_QUERY).matches) setIsPlanOpen(false);
    window.setTimeout(() => {
      composer.current?.focus();
      composer.current?.setSelectionRange(draft.length, draft.length);
    }, 0);
  }
  /** 화면을 아무 대화도 열지 않은 상태로 돌린다. 다음에 보내는 말이 새 대화를 만든다. */
  function resetConversation() {
    conversationId.current = null;
    removeStored("local", conversationKey);
    removeStored("session", jobKey);
    removeStored("session", turnKey);
    setEntries([]);
    setSuggestions([]);
    setPending(null);
    setProposalStates({});
    setError("");
    setHasLoadFailed(false);
    setIsPlanOpen(false);
    setPlanError("");
    setIsSessionsOpen(false);
  }
  function startNewConversation() {
    changeView();
    resetConversation();
    setHistory([]);
    removeStored("session", historyKey);
    isQuietTripChange.current = true;
    apply(newTrip());
  }
  return (
    <>
    <section className={s.chat} aria-label="Neary와 여행 대화">
      <header className={s.chatHeader}>
        <NearyProfile />
        <div><h1>Neary</h1><p>취향에서 일정까지, 하나의 대화로</p></div>
        <div className={sessionStyles.actions}>
          {mode === "agent" && (
            <button type="button" className={sessionStyles.labeled} aria-label="지난 대화 보기" aria-expanded={isSessionsOpen} onClick={toggleSessions} disabled={busy || isLoading}>
              <History size={16} aria-hidden="true" /><span>지난 대화</span>
            </button>
          )}
          <button type="button" className={sessionStyles.labeled} aria-label="새 대화 시작" onClick={startNewConversation} disabled={busy || isLoading}>
            <Plus size={16} aria-hidden="true" /><span>새 대화</span>
          </button>
        </div>
      </header>
      {isSessionsOpen && <NearySessions conversations={conversations} hasFailed={hasSessionsFailed} currentId={conversationId.current} onSelect={(selectedId) => void openConversation(selectedId)} />}
      <div ref={transcript} className={s.messages} role="log" aria-label="대화 기록" tabIndex={0}>
        <MessageBubble message={{id:"welcome", author:"neary", text:WELCOME_TEXT[usesAgent ? "agent" : mode === "checking" ? "checking" : "legacy"]}} hideTime />
        {trip.photoIds.length > 0 && <div className={s.inlineCard}><p>담아 둔 장소: {[...new Set(photos.filter((photo) => trip.photoIds.includes(photo.id)).map((photo) => photo.location))].join(" · ")}</p></div>}
        {isLoading && mode === "agent" && <div role="status" className={s.inlineCard}><p>대화를 불러오고 있어요…</p></div>}
        {hasLoadFailed && !isLoading && <div role="alert" className={s.inlineCard}>
          <p>이전 대화를 불러오지 못했어요. 지금 말을 걸면 새 대화로 시작해요.</p>
          <button type="button" className="button-quiet" onClick={() => void start()}>다시 불러오기</button>
        </div>}
        {shown.flatMap((entry) => [
          <MessageBubble key={entry.id} message={{id:entry.id,author:entry.author,text:entry.text,sentAt:entry.sentAt ? new Date(entry.sentAt) : undefined}} hideTime={!entry.sentAt} />,
          entry.cards && entry.cards.length > 0
            ? <NearyCards key={`${entry.id}-cards`} cards={entry.cards} photos={photos} tripPhotoIds={trip.photoIds}
                disabled={busy || isLoading} proposalStates={proposalStates}
                onOpenPhoto={onOpenPhoto} onToggleTrip={onToggleTrip} onAsk={(question) => void send(question)} />
            : null,
        ])}
        {busy && activeRequest && <MessageBubble message={{id:"active",author:"user",text:activeRequest}} hideTime />}
        {busy && <TypingIndicator />}
        {error && <div role="alert" className={s.inlineCard}><p>{error}</p></div>}
        {planView && !isPlanOpen && <button type="button" className={s.reopenButton} onClick={() => setIsPlanOpen(true)}>
          {planKind === "confirmed" ? "확정한 일정 보기" : planKind === "revision" ? "수정안 보기" : "제안된 일정 보기"} <ArrowRight size={14} aria-hidden="true" />
        </button>}
        {!busy && !isLoading && mode !== "checking" && <div className={s.quickReplies} aria-label="추천 질문">
          {prompts.map((prompt) => <button type="button" key={prompt} onClick={() => void send(prompt)}>{prompt} <ArrowRight size={14} aria-hidden="true" /></button>)}
        </div>}
      </div>
      {tripNotice && (
        <div className={s.tripNoticeAnchor}>
          <div key={tripNotice.id} className={s.tripNotice} role="status"><span className={s.tripNoticeMark} aria-hidden="true"><Check size={14} /></span> {tripNotice.text}</div>
        </div>
      )}
      <form className={s.composer} onSubmit={(event) => {event.preventDefault(); void send(text);}}>
        <textarea ref={composer} aria-label="Neary에게 여행 요청" placeholder="어떤 장면을 보고 싶은지, 편하게 이야기해 주세요."
          value={text} maxLength={1000} rows={2} onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
            event.preventDefault(); void send(text);
          }} />
        <div className={s.composerFooter}>
          <small>AI 답변은 틀릴 수 있어요 · 열차 시간과 경로는 출발 전에 한 번 더 확인해 주세요</small>
          <button type="submit" disabled={!text.trim() || busy || isLoading} aria-label="메시지 보내기"><ArrowUp size={18} aria-hidden="true" /></button>
        </div>
      </form>
    </section>
    {planView && isPlanOpen && (
      <div className={s.planSlot}>
        <PlanPanel kind={planKind} view={planView} confirmedView={confirmedView} places={places}
          accepted={accepted} onAcceptedChange={setAccepted} onConfirm={() => void confirm()} onKeepConfirmed={keepConfirmedPlan}
          isRevising={isRevising} busy={busy} error={planError}
          onClose={() => setIsPlanOpen(false)} onOpenSaved={onOpenSaved}
          onAsk={(request) => {
            setIsPlanRequest(true);
            void send(request).finally(() => setIsPlanRequest(false));
          }} onDraft={draftRequest} />
      </div>
    )}
    </>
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
