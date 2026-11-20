"use client";
import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";
import s from "./plan-panel.module.css";

export type MapPoint = {
  key: string;
  /** 핀 안에 적는 글자. 들르는 순서 번호이거나 출발·도착 표시다. */
  label: string;
  name: string;
  latitude: number;
  longitude: number;
  kind: "stop" | "endpoint";
};
export type MapPath = {
  key: string;
  points: [number, number][];
  /** 경로 API가 준 길이 아니라 두 장소를 곧게 이은 선이다. */
  isStraight: boolean;
};

const MAX_FIT_ZOOM = 16;

/** 일정의 장소와 그 사이의 길을 지도에 그린다. */
export function PlanMap({ points, paths }: { points: MapPoint[]; paths: MapPath[] }) {
  const container = useRef<HTMLDivElement>(null);
  // 그릴 내용이 실제로 바뀔 때만 지도를 다시 만든다. 부모가 다시 그려질 때마다 만들면 보던 위치가 초기화된다.
  const signature = JSON.stringify([
    points.map((point) => [point.key, point.label, point.latitude, point.longitude]),
    paths.map((path) => [path.key, path.points.length, path.isStraight]),
  ]);

  useEffect(() => {
    const element = container.current;
    if (!element || points.length === 0) return;
    let map: LeafletMap | null = null;
    let observer: ResizeObserver | null = null;
    let isCancelled = false;
    // Leaflet은 window가 있어야 불러올 수 있다.
    void import("leaflet").then((module) => {
      if (isCancelled) return;
      const L = module.default ?? module;
      map = L.map(element, { scrollWheelZoom: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      }).addTo(map);
      for (const path of paths)
        L.polyline(path.points, { color: "#dfe5b8", weight: 4, opacity: 0.92, dashArray: path.isStraight ? "4 9" : undefined }).addTo(map);
      for (const point of points)
        L.marker([point.latitude, point.longitude], {
          title: point.name,
          keyboard: false,
          icon: L.divIcon({
            className: "",
            html: `<span class="${s.pin} ${point.kind === "endpoint" ? s.pinEndpoint : ""}">${point.label}</span>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
          }),
        }).addTo(map);
      const everyPoint: [number, number][] = [...points.map((point): [number, number] => [point.latitude, point.longitude]), ...paths.flatMap((path) => path.points)];
      map.fitBounds(L.latLngBounds(everyPoint), { padding: [36, 36], maxZoom: MAX_FIT_ZOOM });
      // 패널이 옆에서 밀려 들어오는 동안 크기가 바뀐다. 그때마다 지도를 다시 맞춘다.
      observer = new ResizeObserver(() => map?.invalidateSize());
      observer.observe(element);
    });
    return () => {
      isCancelled = true;
      observer?.disconnect();
      map?.remove();
    };
  }, [signature]);

  if (points.length === 0) return null;
  return <div ref={container} className={s.map} role="img" aria-label={`일정 지도: ${points.map((point) => point.name).join(" → ")}`} />;
}
