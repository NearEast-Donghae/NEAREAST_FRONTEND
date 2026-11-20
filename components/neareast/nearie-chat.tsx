"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { photos } from "@/lib/neareast-data";
import { schedule, type TripPlan } from "@/lib/neareast-trip";
import s from "./nearie.module.css";
const prompts = [
  "내일 묵호역에서 바다 여행",
  "동해역에서 철도 사진 여행",
  "담은 장소로 일정 짜줘",
];
export function NearieChat({
  trip,
  apply,
  preferred,
  onSave,
  saved,
}: {
  trip: TripPlan;
  apply: (trip: TripPlan) => void;
  preferred: string[];
  onSave: () => void;
  saved: boolean;
}) {
  const [text, setText] = useState(""),
    [history, setHistory] = useState<{ user: string; answer: string }[]>([]),
    [pending, setPending] = useState<{ plan: TripPlan; base: string } | null>(
      null,
    );
  const transcript = useRef<HTMLDivElement>(null);
  const valid = pending?.base === JSON.stringify(trip) ? pending.plan : null;

  useEffect(() => {
    const log = transcript.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [history]);
  function respond(user: string, answer: string) {
    setHistory((h) => [...h.slice(-9), { user, answer }]);
  }
  function send(value: string) {
    const user = value.trim();
    if (!user) return;
    setText("");
    setPending(null);
    const date = new Date();
    if (user.includes("내일")) date.setDate(date.getDate() + 1);
    const origin =
      user.match(/(묵호역|동해역|추암역)(?:에서|\s*출발)/)?.[1] ?? trip.origin;
    const category = /철도|기차|열차/.test(user)
      ? "철도"
      : /바다|해변/.test(user)
        ? "바다"
        : /마을|골목/.test(user)
          ? "마을"
          : /겨울|눈/.test(user)
            ? "겨울"
            : preferred[0];
    const unique = photos.filter(
      (p, i) => photos.findIndex((x) => x.location === p.location) === i,
    );
    const mentioned = unique.filter(
      (p) =>
        user.includes(p.location) &&
        !(p.location === origin && user.includes(origin + "에서")),
    );
    let ids = [...trip.photoIds];
    if (/빼|제외|삭제/.test(user)) {
      ids = ids.filter(
        (id) =>
          !mentioned.some(
            (p) => photos.find((x) => x.id === id)?.location === p.location,
          ),
      );
      if (ids.length === trip.photoIds.length || !ids.length) {
        respond(
          user,
          "일정에 있는 장소명을 알려주세요. 적어도 한 곳은 남겨야 해요.",
        );
        return;
      }
    } else if (/역순|거꾸로/.test(user)) ids.reverse();
    else if (/먼저|처음/.test(user) && mentioned.length) {
      ids = [mentioned[0].id, ...ids.filter((id) => id !== mentioned[0].id)];
    } else {
      if (!ids.length && user === prompts[2]) {
        respond(
          user,
          "아직 담은 장소가 없어요. “바다 여행”이나 “철도 여행”을 골라주시면 제가 장소부터 추천할게요.",
        );
        return;
      }
      for (const p of mentioned)
        if (
          !ids.some(
            (id) => photos.find((x) => x.id === id)?.location === p.location,
          )
        )
          ids.push(p.id);
      if (!ids.length || /추천|추가/.test(user)) {
        const sorted = [...unique].sort(
          (a, b) =>
            Number(b.category === category) - Number(a.category === category),
        );
        ids.push(
          ...sorted
            .filter(
              (p) =>
                !ids.some(
                  (id) =>
                    photos.find((x) => x.id === id)?.location === p.location,
                ),
            )
            .slice(0, ids.length ? 1 : 3)
            .map((p) => p.id),
        );
      }
    }
    if (!ids.length) {
      respond(user, "먼저 어떤 장면을 보고 싶은지 알려주세요.");
      return;
    }
    const hour = user.match(/(오후\s*|오전\s*)?(\d{1,2})시(?!간)/);
    let start = trip.start;
    if (hour) {
      const h = Number(hour[2]);
      if (h < 24)
        start =
          String(
            hour[1] ? (h % 12) + (hour[1].includes("오후") ? 12 : 0) : h,
          ).padStart(2, "0") + ":00";
    }
    const pace = /버스|대중교통/.test(user)
      ? "대중교통"
      : /자동차|자가용/.test(user)
        ? "자동차"
        : /도보|걸어/.test(user)
          ? "도보"
          : trip.pace;
    const plan = {
      ...trip,
      photoIds: ids,
      id: trip.id || crypto.randomUUID(),
      date:
        user.includes("내일") || user.includes("오늘") || !trip.date
          ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
          : trip.date,
      origin,
      start,
      pace,
    };
    const result = schedule(plan, photos);
    respond(
      user,
      `${plan.date} ${origin} 출발로 제안해요. 첫 장소 도착은 ${start}, 이동 방식은 ${pace}로 잡았어요.\n${result.stops.map((st) => st.time + " " + st.photo.location).join(" → ")}\n첫 방문부터 약 ${result.total}분이에요. 이 일정으로 할까요?`,
    );
    setPending({ plan, base: JSON.stringify(trip) });
  }
  return (
    <>
      <section className={s.card} aria-label="Neary와 여행 대화">
        <header>
          <span className={s.orb} aria-hidden="true">
            <Sparkles size={20} />
          </span>
          <div>
            <h1>Neary</h1>
            <small>TRAVEL PLANNER</small>
          </div>
        </header>
        {!history.length && (
          <>
            <h2>어떤 동해 여행을<br />계획해 볼까요?</h2>
            <p>출발역과 원하는 풍경을 알려주시면 방문 순서와 시간을 제안할게요.</p>
          </>
        )}
        <div ref={transcript} className={s.transcript} role="log" aria-label="대화 기록" tabIndex={history.length ? 0 : undefined}>
          {history.map((m, i) => (
            <div key={i} className={s.turn}>
              <small>나</small>
              <p>{m.user}</p>
              <small>Neary</small>
              <p>{m.answer}</p>
            </div>
          ))}
        </div>
        {valid && (
          <div className={s.choices}>
            <button
              className="button-primary"
              onClick={() => {
                apply(valid);
                setPending(null);
                respond("이 일정으로 할게", "여행 일정에 반영했어요. 일정 요약에서 방문 순서를 확인할 수 있어요.");
              }}
            >
              이 일정으로 할게
            </button>
            <button
              className="button-quiet"
              onClick={() => {
                setPending(null);
                respond("제안 취소", "제안한 일정을 반영하지 않았어요.");
              }}
            >
              제안 취소
            </button>
          </div>
        )}
        <div className={s.choices}>
          {(trip.id ? ["방문 순서 거꾸로", "장소 하나 더 추천"] : prompts).map((p) => (
            <button type="button" key={p} onClick={() => send(p)}>
              {p} ↗
            </button>
          ))}
          {trip.id && !valid && (
            <button type="button" onClick={onSave} disabled={saved}>
              {saved ? "보관함에 저장됨" : "일정 저장"}
            </button>
          )}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <input
            aria-label="Neary에게 여행 요청"
            placeholder="Neary에게 여행 계획을 부탁하세요"
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
            }}
          />
          <button disabled={!text.trim()} aria-label="메시지 보내기">
            <ArrowUp size={19} />
          </button>
        </form>
        <small>대화형 시연 · 실제 AI 및 열차 시간표 미연동</small>
      </section>
      <PlanSummary trip={valid ?? trip} proposed={!!valid} />
    </>
  );
}

function PlanSummary({ trip, proposed }: { trip: TripPlan; proposed: boolean }) {
  const { stops, total } = schedule(trip, photos);
  const planned = !!trip.id;
  const status = proposed ? "확정 전 제안" : planned ? "확정된 일정" : stops.length ? "담아 둔 장소" : "시작 전";

  return (
    <aside className={s.summary} aria-labelledby="neary-plan-summary">
      <div className={s.summaryHeading}>
        <h2 id="neary-plan-summary">일정 요약</h2>
        <span>{status}</span>
      </div>
      {!stops.length ? (
        <p>대화를 시작하면 일정이 여기에 표시돼요.</p>
      ) : (
        <>
          {planned && <p>{trip.date} · {trip.origin} 출발</p>}
          <ol>
            {stops.slice(0, 3).map(({ photo, time }) => (
              <li key={photo.id}>
                {planned && <span>{time}</span>}
                {photo.location}
              </li>
            ))}
          </ol>
          {stops.length > 3 && <p>외 {stops.length - 3}곳</p>}
          {planned && <p className={s.summaryTotal}>{trip.pace} · 예시 소요 {total}분</p>}
        </>
      )}
    </aside>
  );
}
