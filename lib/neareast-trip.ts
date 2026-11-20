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
