import type { Photo } from "./neareast-data";
export type TripPlan = {
  revision?: number;
  serverPlan?: import("./neareast-api").ApiPlan;
  id: string;
  title: string;
  date: string;
  origin: string;
  pace: string;
  start: string;
  hours: number;
  photoIds: string[];
  stays: Record<string, number>;
};
/**
 * 담은 사진 묶음이 어디서 왔는지. Neary 화면에 들어갈 때 어느 대화를 열지 정한다.
 * - untouched: 페이지를 연 뒤 손대지 않았다. 마지막 대화를 열고 그 대화에 담아 둔 사진을 되살린다.
 * - new: 대화 밖에서 빈 상태로 새로 담기 시작했다. 이전 대화에 섞지 않고 새 대화를 연다.
 * - bound: 열려 있는 대화에서 이어 온 묶음이다. 그 대화를 이어 간다.
 */
export type TripOrigin = "untouched" | "new" | "bound";
export function newTrip(): TripPlan {
  return {
    id: "",
    title: "동해의 하루",
    date: "",
    origin: "묵호역",
    pace: "도보",
    start: "09:00",
    hours: 6,
    photoIds: [],
    stays: {},
  };
}
export function schedule(trip: TripPlan, catalog: Photo[]) {
  const [hour, min] = trip.start.split(":").map(Number);
  let elapsed = 0;
  const stops = trip.photoIds
    .flatMap((id) => catalog.find((p) => p.id === id) ?? [])
    .map((photo, index) => {
      const travel = index ? (trip.pace === "도보" ? 25 : 15) : 0;
      elapsed += travel;
      const minute = hour * 60 + min + elapsed;
      const time =
        (minute >= 1440 ? "다음 날 " : "") +
        String(Math.floor(minute / 60) % 24).padStart(2, "0") +
        ":" +
        String(minute % 60).padStart(2, "0");
      const stay = trip.stays[photo.id] ?? 40;
      elapsed += stay;
      return { photo, time, stay, travel };
    });
  return { stops, total: elapsed };
}
export function swapStops(ids: string[], index: number, delta: number) {
  const next = [...ids],
    other = index + delta;
  if (other >= 0 && other < next.length)
    [next[index], next[other]] = [next[other], next[index]];
  return next;
}
