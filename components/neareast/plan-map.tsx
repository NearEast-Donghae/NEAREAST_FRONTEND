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
  /** 이어진 선 여러 개. 점은 [위도, 경도]다. */
  lines: [number, number][][];
  /** 경로 API가 준 길이 아니라 두 장소를 곧게 이은 선이다. */
  isStraight: boolean;
  /** 마지막 장소에서 도착지로 돌아가는 길. 들르는 길과 겹쳐도 구분되게 옅게 그린다. */
  isReturn: boolean;
};

const MAX_FIT_ZOOM = 16;
const PIN_SIZE = 30;
// 이보다 가까운 핀은 한 자리에 포개져 번호가 가려진다(약 60m). 옆으로 나란히 편다.
const OVERLAP_DEGREES = 0.0006;
const SPREAD_PIXELS = 26;

/** 거의 같은 자리에 있는 핀들이 서로를 가리지 않게, 묶음마다 가로로 얼마씩 비켜 놓을지 정한다. */
function spreadOffsets(points: MapPoint[]): number[] {
  const offsets = points.map(() => 0);
  const grouped = new Set<number>();
  points.forEach((point, index) => {
    if (grouped.has(index)) return;
    const group = points
      .map((other, otherIndex) => ({ other, otherIndex }))
      .filter(({ other, otherIndex }) => !grouped.has(otherIndex) && Math.abs(other.latitude - point.latitude) < OVERLAP_DEGREES && Math.abs(other.longitude - point.longitude) < OVERLAP_DEGREES)
      .map(({ otherIndex }) => otherIndex);
    group.forEach((member, position) => {
      grouped.add(member);
      offsets[member] = (position - (group.length - 1) / 2) * SPREAD_PIXELS;
    });
  });
  return offsets;
}

/** 일정의 장소와 그 사이의 길을 지도에 그린다. */
export function PlanMap({ points, paths }: { points: MapPoint[]; paths: MapPath[] }) {
  const container = useRef<HTMLDivElement>(null);
  // 그릴 내용이 실제로 바뀔 때만 지도를 다시 만든다. 부모가 다시 그려질 때마다 만들면 보던 위치가 초기화된다.
  const signature = JSON.stringify([
    points.map((point) => [point.key, point.label, point.latitude, point.longitude]),
    paths.map((path) => [path.key, path.lines.map((line) => line.length), path.isStraight, path.isReturn]),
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
      // 돌아가는 길을 먼저 깔아, 같은 도로를 오가도 들르는 길이 위에 또렷이 남게 한다.
      for (const path of [...paths].sort((first, second) => Number(second.isReturn) - Number(first.isReturn))) {
        const dashArray = path.isStraight ? "4 9" : path.isReturn ? "2 8" : undefined;
        // 어두운 테두리를 먼저 그려 지도 위의 도로 색과 섞이지 않게 한다.
        if (!dashArray) L.polyline(path.lines, { color: "#171914", weight: 7, opacity: 0.55 }).addTo(map);
        L.polyline(path.lines, { color: "#dfe5b8", weight: path.isReturn ? 3 : 4, opacity: path.isReturn ? 0.6 : 0.95, dashArray, lineCap: "round", lineJoin: "round" }).addTo(map);
      }
      const offsets = spreadOffsets(points);
      points.forEach((point, index) => {
        L.marker([point.latitude, point.longitude], {
          title: point.name,
          keyboard: false,
          // 번호 핀이 출발·도착 표시보다 위에 오게 한다.
          zIndexOffset: point.kind === "stop" ? 500 : 0,
          icon: L.divIcon({
            className: "",
            html: `<span class="${s.pin} ${point.kind === "endpoint" ? s.pinEndpoint : ""}">${point.label}</span>`,
            iconSize: [PIN_SIZE, PIN_SIZE],
            iconAnchor: [PIN_SIZE / 2 - offsets[index], PIN_SIZE / 2],
          }),
        }).addTo(map!);
      });
      const everyPoint: [number, number][] = [...points.map((point): [number, number] => [point.latitude, point.longitude]), ...paths.flatMap((path) => path.lines.flat())];
      map.fitBounds(L.latLngBounds(everyPoint), { padding: [40, 40], maxZoom: MAX_FIT_ZOOM });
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
