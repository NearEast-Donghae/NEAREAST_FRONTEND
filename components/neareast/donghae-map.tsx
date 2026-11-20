"use client";

import { divIcon } from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import { MapPin, Navigation } from "lucide-react";
import { useEffect, useMemo } from "react";
import type { Photo } from "@/lib/neareast-data";

const pinIcon = divIcon({
  className: "neareast-pin-icon",
  html: '<span class="neareast-map-pin"><span></span></span>',
  iconSize: [28, 36],
  iconAnchor: [14, 33],
  popupAnchor: [0, -30],
});
const activePinIcon = divIcon({
  className: "neareast-pin-icon is-active",
  html: '<span class="neareast-map-pin"><span></span></span>',
  iconSize: [28, 36],
  iconAnchor: [14, 33],
  popupAnchor: [0, -30],
});

type DonghaeMapProps = {
  photos: Photo[];
  route?: boolean;
  selectedId: string | null;
  onSelect: (photo: Photo) => void;
};

export default function DonghaeMap({
  photos,
  selectedId,
  onSelect,
  route,
}: DonghaeMapProps) {
  const places = useMemo(() => {
    const grouped = new Map<string, Photo[]>();
    for (const photo of photos) {
      const key = `${photo.latitude},${photo.longitude}`;
      grouped.set(key, [...(grouped.get(key) ?? []), photo]);
    }
    return [...grouped.values()].map((scenes) => ({
      name: [...new Set(scenes.map((scene) => scene.location))].join(" · "),
      scenes,
      photo: scenes[0],
    }));
  }, [photos]);

  return (
    <div className="map-canvas">
      <MapContainer
        center={[37.55, 129.115]}
        zoom={12}
        scrollWheelZoom={false}
        className="donghae-leaflet"
        zoomControl
      >
        <FocusPlace photo={photos.find((photo) => photo.id === selectedId)} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors · tiles <a href="https://www.openstreetmap.de/" target="_blank" rel="noreferrer">OpenStreetMap.de</a>'
          url="https://tile.openstreetmap.de/{z}/{x}/{y}.png"
        />
        {route && photos.length > 1 && (
          <Polyline
            positions={photos.map((p) => [p.latitude, p.longitude])}
            pathOptions={{ color: "#78681f", dashArray: "6 8", weight: 4 }}
          />
        )}
        {places.map(({ name, scenes, photo }) => (
          <Marker
            key={`${photo.latitude},${photo.longitude}`}
            position={[photo.latitude, photo.longitude]}
            icon={
              scenes.some((scene) => scene.id === selectedId)
                ? activePinIcon
                : pinIcon
            }
            title={`${name} 권역`}
            alt={`${name} 권역의 사진 ${scenes.length}장`}
            eventHandlers={{ click: () => onSelect(photo) }}
          >
            <Popup>
              <div className="map-popup">
                <span>
                  <MapPin aria-hidden="true" /> {name}
                </span>
                <strong>{scenes.length}개의 사진 장면</strong>
                <button onClick={() => onSelect(photo)}>
                  이 장면 살펴보기 <Navigation aria-hidden="true" />
                </button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      <div className="map-attribution-note">
        <MapPin aria-hidden="true" /> 마커는 장소 권역을 나타내며 정확한 촬영
        지점이 아닙니다.
      </div>
    </div>
  );
}

function FocusPlace({ photo }: { photo?: Photo }) {
  const map = useMap();
  const latitude = photo?.latitude,
    longitude = photo?.longitude;
  useEffect(() => {
    if (
      latitude !== undefined &&
      longitude !== undefined &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude)
    ) {
      map.stop();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        map.setView([latitude, longitude], 14, { animate: false });
      } else {
        const distance = map.project(map.getCenter()).distanceTo(map.project([latitude, longitude]));
        const duration = Math.min(450, Math.max(260, distance * 0.6)) / 1000;
        map.flyTo([latitude, longitude], 14, { duration, easeLinearity: 0.25 });
      }
    }
    // MapContainer removes the map and cancels its animations before child cleanup.
  }, [map, latitude, longitude]);
  return null;
}
