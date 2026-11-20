"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import type { Photo } from "@/lib/neareast-data";
import type { TripPlan } from "@/lib/neareast-trip";
import {
  api,
  jsonRequest,
  mapPlan,
  type ApiPlan,
  type Job,
  type Proposal,
  type PlanStop,
} from "@/lib/neareast-api";
import s from "./nearie.module.css";

type Turn = { user: string; answer: string };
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
}: {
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
  const transcript = useRef<HTMLDivElement>(null),
    alive = useRef(true);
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
      const next = [...current.slice(-9), { user, answer: response }];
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
      if (alive.current) setBusy(false);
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
  return (
    <>
      <section className={s.card} aria-label="Neary와 여행 대화">
        <header>
          <span className={s.orb}>
            <Sparkles size={20} />
          </span>
          <div>
            <h1>Neary</h1>
            <small>TRAVEL PLANNER</small>
          </div>
        </header>
        {!history.length && (
          <>
            <h2>
              어떤 동해 여행을
              <br />
              계획해 볼까요?
            </h2>
            <p>
              여행 날짜·시작과 종료 시간·이동 방법, 원하는 풍경을 알려 주세요.
            </p>
          </>
        )}
        <div
          ref={transcript}
          className={s.transcript}
          role="log"
          aria-label="대화 기록"
        >
          {history.map((turn, index) => (
            <div className={s.turn} key={index}>
              <small>나</small>
              <p>{turn.user}</p>
              <small>Neary</small>
              <p>{turn.answer}</p>
            </div>
          ))}
        </div>
        {busy && (
          <p role="status">
            장소와 이동 경로를 확인하고 있어요. 잠시 기다려 주세요…
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {pending && (
          <>
            <p>{pending.result.notice}</p>
            {pending.result.assumptions?.map((item, index) => (
              <p key={index}>{item}</p>
            ))}
            <label className="integration-consent">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
              />
              예상 이동 시간과 날씨·출입·주차 등 미확인 조건을 확인했어요.
            </label>
            <div className={s.choices}>
              <button
                className="button-primary"
                disabled={!accepted || busy}
                onClick={confirm}
              >
                이 일정으로 할게
              </button>
              <button
                className="button-quiet"
                disabled={busy}
                onClick={() => {
                  setPending(null);
                  sessionStorage.removeItem(jobKey);
                }}
              >
                제안 취소
              </button>
            </div>
          </>
        )}
        <div className={s.choices}>
          {prompts.map((prompt) => (
            <button
              key={prompt}
              disabled={busy}
              onClick={() => void send(prompt)}
            >
              {prompt} ↗
            </button>
          ))}
          {trip.id && !pending && (
            <button onClick={onSave} disabled={saved}>
              {saved ? "보관함에 저장됨" : "저장 상태 확인"}
            </button>
          )}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(text);
          }}
        >
          <input
            aria-label="Neary에게 여행 요청"
            placeholder="날짜와 이동 방법, 원하는 장면을 알려 주세요"
            value={text}
            maxLength={1000}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && event.nativeEvent.isComposing)
                event.preventDefault();
            }}
          />
          <button disabled={busy || !text.trim()} aria-label="메시지 보내기">
            <ArrowUp size={19} />
          </button>
        </form>
        <small>
          AI 일정 제안 · 교통 API 예상 시간 기준 · 정확한 열차 시각은 별도 확인
        </small>
      </section>
      <PlanSummary trip={trip} proposal={pending?.result} photos={photos} />
    </>
  );
}
function PlanSummary({
  trip,
  proposal,
  photos,
}: {
  trip: TripPlan;
  proposal?: Proposal;
  photos: Photo[];
}) {
  const startsAt = proposal?.conditions?.startsAt ?? trip.serverPlan?.startsAt;
  const travelDate =
    typeof startsAt === "string"
      ? new Date(startsAt).toLocaleDateString("ko-KR", {
          timeZone: "Asia/Seoul",
          year: "numeric",
          month: "long",
          day: "numeric",
        })
      : trip.date;
  const stops: PlanStop[] =
    proposal?.days?.flatMap((day) => day.stops ?? []) ??
    trip.serverPlan?.stops ??
    [];
  const labels = stops.length
    ? stops.map((stop) => ({
        name: stop.name ?? stop.placeSnapshot?.name ?? stop.placeId,
        time: new Date(stop.arrivalAt).toLocaleTimeString("ko-KR", {
          timeZone: "Asia/Seoul",
          hour: "2-digit",
          minute: "2-digit",
        }),
      }))
    : photos
        .filter((photo) => trip.photoIds.includes(photo.id))
        .map((photo) => ({ name: photo.location, time: "" }));
  return (
    <aside className={s.summary} aria-labelledby="neary-plan-summary">
      <div className={s.summaryHeading}>
        <h2 id="neary-plan-summary">일정 요약</h2>
        <span>
          {proposal ? "확정 전 제안" : trip.id ? "저장된 일정" : "담아 둔 장소"}
        </span>
      </div>
      {labels.length ? (
        <>
          <p>{proposal?.title ?? trip.title}</p>
          {travelDate && <p>{travelDate}</p>}
          <ol>
            {labels.map((stop, index) => (
              <li key={index}>
                <span>{stop.time}</span>
                {stop.name}
              </li>
            ))}
          </ol>
          {proposal?.totalTravelSeconds !== undefined && (
            <p className={s.summaryTotal}>
              예상 이동 {Math.round(proposal.totalTravelSeconds / 60)}분
            </p>
          )}
        </>
      ) : (
        <p>사진을 담거나 여행을 요청하면 일정이 여기에 표시돼요.</p>
      )}
    </aside>
  );
}
