"use strict";
const app = document.getElementById("app");
const PAGE_SIZE = 24;
const SELECTION_ACTIONS = new Set(["marker", "photo", "close-photo", "zoom-in", "zoom-out", "zoom-reset"]);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[character]);
const emit = (action, id) => parent.postMessage({ source: "concept-map", action, id }, location.origin);
const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// PR #1 illustration anchors are presentation-only, never GPS or planner inputs.
const REGION_ANCHORS = [
  { pattern: /묵호항역/, x: 314, y: 265, region: "mukhohang" },
  { pattern: /묵호역/, x: 293, y: 325, region: "mukho" },
  { pattern: /동해역/, x: 376, y: 515, region: "donghae" },
  { pattern: /추암역/, x: 428, y: 592, region: "chuam" },
  { pattern: /망상.*(역|승강장)/, x: 247, y: 112, region: "mangsang" },
  { pattern: /하평/, x: 351, y: 395, region: "mukho" },
  { pattern: /수변공원/, x: 373, y: 300, region: "mukhohang" },
  { pattern: /등대|논골담길/, x: 363, y: 258, region: "mukhohang" },
  { pattern: /묵호항|도째비/, x: 337, y: 282, region: "mukhohang" },
  { pattern: /추암/, x: 455, y: 615, region: "chuam" },
  { pattern: /망상/, x: 258, y: 112, region: "mangsang" },
];
const REGION_LABELS = { donghae: "동해역 권역", mukho: "묵호역 권역", mukhohang: "묵호항역 권역", chuam: "추암역 권역", mangsang: "망상 권역", other: "그 외 · 권역 미분류" };
let catalog = { photos: [], places: [], selected: [], likes: [], saved: [], rail: false };
let placesById = new Map();
let opened = null, activePhoto = null, stationFilter = "all", visibleCount = PAGE_SIZE;
let mapFilters = new Set(["station", "spot"]), mapScale = 1, mapFocus = null, toastTimeout;

function findPhoto(id) { return catalog.photos.find((photo) => photo.id === id); }
function layerKind(kind) {
  if (kind === "station") return "station";
  if (["shop", "cafe", "restaurant"].includes(kind)) return "shop";
  if (["event", "festival"].includes(kind)) return "event";
  return "spot";
}
function displayPlace(photo) {
  return placesById.get(photo?.placeId) ?? {
    id: "unlocated:" + (photo?.id ?? "none"), name: photo?.location ?? "장소 정보 미등록",
    address: null, kind: "poi", latitude: null, longitude: null,
  };
}
function anchorFor(place) { return REGION_ANCHORS.find((anchor) => anchor.pattern.test(place.name)); }
function regionFor(place) { return anchorFor(place)?.region ?? "other"; }
function diagramPosition(place) {
  if (!place) return null;
  const anchor = anchorFor(place);
  if (anchor) return anchor;
  const { latitude, longitude } = place;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  // Out-of-frame or unlocated places stay in the photo list instead of receiving invented GPS.
  const x = 258 + (longitude - 129.0893) * 2820;
  const y = 112 + (37.5938 - latitude) * 4240;
  return x >= 20 && x <= 570 && y >= 20 && y <= 690 ? { x, y } : null;
}
function filteredPhotos() {
  return catalog.photos.filter((photo) => {
    const place = displayPlace(photo);
    return mapFilters.has(layerKind(place.kind)) && (stationFilter === "all" || regionFor(place) === stationFilter);
  });
}
function currentPhotos() { return filteredPhotos().slice(0, visibleCount); }
function safeExternalLink(url, label) {
  try {
    const parsed = new URL(url);
    if (!["https:", "http:"].includes(parsed.protocol)) return "";
    return '<a href="' + escapeHtml(parsed.href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(label) + "</a>";
  } catch { return ""; }
}
function sourceMarkup(photo) {
  return "<span>" + escapeHtml(photo.provider) + " · " + escapeHtml(photo.photographer) + "</span>" + safeExternalLink(photo.sourceUrl, "사진 출처 ↗") + safeExternalLink(photo.licenseUrl, photo.licenseName);
}
function photoCard(photo, index) {
  const place = displayPlace(photo), liked = catalog.likes.includes(photo.id), saved = catalog.saved.includes(photo.id);
  const selected = catalog.selected.includes(photo.id);
  const shape = photo.aspect === "portrait" || index % 4 === 0 ? "tall" : "short";
  const status = Number.isFinite(place.latitude) && Number.isFinite(place.longitude)
    ? "장소 대표 위치 · 정확한 촬영 지점과 다를 수 있어요"
    : "장소 좌표 미등록 · 개념도 표시는 촬영 좌표가 아니에요";
  const id = escapeHtml(photo.id), title = escapeHtml(photo.displayTitle);
  return '<article class="photo-card ' + shape + '" data-photo="' + id + '" data-context="map">'
    + '<img src="/api/backend/photos/' + encodeURIComponent(photo.id) + '/image" alt="' + title + '" loading="lazy">'
    + '<button class="photo-open" data-action="photo" data-id="' + id + '" aria-label="' + title + ' 사진 정보 보기" aria-expanded="false"></button>'
    + '<div class="photo-front-caption"><h3>' + title + "</h3><p>" + escapeHtml(place.name) + "</p></div>"
    + '<section class="photo-info glass" aria-label="사진 정보" inert><button class="photo-close" data-action="close-photo" aria-label="사진 정보 닫기">' + icon("close") + "</button>"
    + "<h3>" + escapeHtml(place.name) + "</h3><p>" + escapeHtml(place.address || "주소 정보 미등록") + '<br><span class="tiny">' + (place.address ? "등록된 장소 대표 주소" : "주소 확인이 필요해요") + "</span></p>"
    + '<div class="source-line">' + sourceMarkup(photo) + "<span>" + escapeHtml(photo.photographedAt || "촬영 시기 미상") + "</span></div>"
    + '<span class="status-note">' + status + '</span><div class="info-bottom">'
    + '<button class="outline-btn" data-action="detail" data-id="' + id + '">장소 상세 ' + icon("arrow") + "</button>"
    + '<button class="outline-btn" data-action="add-plan" data-id="' + id + '">' + (selected ? "여행에서 빼기" : "여행에 담기") + " " + icon("plus") + "</button></div></section>"
    + '<div class="photo-actions"><button class="photo-action ' + (liked ? "liked" : "") + '" data-action="like" data-id="' + id + '" aria-label="' + title + ' 좋아요" aria-pressed="' + liked + '">' + icon("heart") + "<span>" + (photo.apiLikeCount ?? 0) + "</span></button>"
    + '<button class="photo-action ' + (saved ? "saved" : "") + '" data-action="save-photo" data-id="' + id + '" aria-label="' + title + ' 저장" aria-pressed="' + saved + '">' + icon("save") + "<span>" + (saved ? "저장됨" : "저장") + "</span></button></div></article>";
}
function mapTransform() {
  return "translate(" + ((300 - (mapFocus?.x ?? 300)) * mapScale) + "px," + ((360 - (mapFocus?.y ?? 360)) * mapScale) + "px) scale(" + mapScale + ")";
}
function markerPlaces() {
  const photoPlaces = currentPhotos().map(displayPlace);
  const otherPlaces = catalog.places.filter((place) => ["station", "shop", "event"].includes(layerKind(place.kind)));
  return [...new Map([...otherPlaces, ...photoPlaces].map((place) => [place.id, place])).values()]
    .filter((place) => diagramPosition(place) && mapFilters.has(layerKind(place.kind)) && (stationFilter === "all" || regionFor(place) === stationFilter));
}
function mapMarkers() {
  const selectedPlace = displayPlace(findPhoto(activePhoto)), labelPositions = [];
  return markerPlaces().map((place) => {
    const position = diagramPosition(place), kind = layerKind(place.kind), selected = place.id === selectedPlace.id;
    const showLabel = selected || !labelPositions.some((point) => Math.abs(point.x - position.x) < 75 && Math.abs(point.y - position.y) < 22);
    if (showLabel) labelPositions.push(position);
    return '<g class="marker ' + kind + (selected ? " active" : "") + '" role="button" tabindex="0" aria-label="' + escapeHtml(place.name) + ' 지도 포인트" data-action="marker" data-place="' + escapeHtml(place.id) + '" transform="translate(' + position.x + " " + position.y + ')"><title>' + escapeHtml(place.name) + '</title><circle class="halo" r="19"/><circle class="pin" r="' + (kind === "station" ? 6 : 4) + '"/>'
      + (showLabel ? '<text class="label" x="' + (kind === "station" ? -12 : 10) + '" y="' + (kind === "station" ? -13 : 4) + '" text-anchor="' + (kind === "station" ? "end" : "start") + '">' + escapeHtml(place.name) + "</text>" : "") + "</g>";
  }).join("");
}
function mapSelection() {
  const photo = findPhoto(activePhoto);
  if (!photo) return '<div><strong>사진에서 출발할 곳을 찾아보세요.</strong><p>사진을 누르면 장소 정보가 펼쳐져요.</p></div>';
  const place = displayPlace(photo);
  return icon(place.kind === "station" ? "train" : "pin") + "<div><strong>" + escapeHtml(place.name) + "</strong><p>" + (diagramPosition(place) ? "개념도 위치 · 실제 길찾기용 아님" : "개념도 범위 밖 또는 위치 정보 미등록") + "</p></div>";
}
function mapPage() {
  const filtered = filteredPhotos();
  const filters = [["station","train","철도역"],["spot","camera","출사 후보"],["shop","cup","가게"],["event","calendar","행사"]];
  return '<main id="main" class="page map-page"><div class="page-head"><h1>사진에서 시작하는 여행</h1><div class="row"><span class="pill">' + icon("eye") + " " + (catalog.rail ? "철도" : "풍경") + ' 중심의 시선</span></div></div><div class="map-layout"><section class="map-wrap" aria-label="동해 지도">' + mapArt()
    + '<div class="map-filters">' + filters.map(([id, glyph, title]) => '<button class="map-filter ' + (mapFilters.has(id) ? "active" : "") + '" data-action="map-filter" data-id="' + id + '" aria-pressed="' + mapFilters.has(id) + '">' + icon(glyph) + title + "</button>").join("") + "</div>"
    + '<div class="map-controls"><button data-action="zoom-in" aria-label="지도 확대">' + icon("plus") + '</button><button data-action="zoom-out" aria-label="지도 축소">' + icon("minus") + '</button><button data-action="zoom-reset" aria-label="지도 전체보기">' + icon("compass") + "</button></div>"
    + '<div class="map-north"><span>N</span>' + icon("send") + '</div><div id="mapSelected" class="map-selected glass">' + mapSelection() + '</div><div class="map-caption"><span>동해 지역 개념도 · 실제 길찾기용 아님</span><span>표시한 사진의 장소 · 정확한 촬영 지점 아님</span></div>'
    + '</section><section class="photo-pane" aria-label="추천 사진"><div class="photo-pane-head"><p><span class="dot"></span> 당신의 취향에 닿는 장면들 <span id="photoCount">' + filtered.length + '</span></p>'
    + '<select class="select" id="stationFilter" aria-label="역별 사진 필터" title="역·권역은 장소명 기준 탐색용 분류이며 이동 거리를 뜻하지 않아요"><option value="all">모든 역 · 권역</option>' + Object.entries(REGION_LABELS).map(([id, label]) => '<option value="' + id + '"' + (stationFilter === id ? " selected" : "") + ">" + label + "</option>").join("") + "</select></div>"
    + '<div id="mapPhotos" class="mosaic">' + (currentPhotos().map(photoCard).join("") || '<div class="no-photos">이 조건에 맞는 등록 사진이 아직 없어요.<br><button class="outline-btn" data-action="reset-filters">전체 장면 보기</button></div>') + "</div>"
    + (filtered.length > visibleCount ? '<button class="outline-btn" data-action="more-photos">사진 더 보기</button>' : "") + "</section></div></main>";
}
function markOpenedCard() {
  for (const card of app.querySelectorAll("[data-photo]")) {
    const isOpen = card.dataset.photo === opened;
    card.classList.toggle("is-open", isOpen);
    card.querySelector(".photo-info").inert = !isOpen;
    card.querySelector(".photo-open").setAttribute("aria-expanded", String(isOpen));
  }
}
function animateMapMove(previousTransform) {
  const group = app.querySelector("#mapScaleGroup"), nextTransform = group?.style.transform;
  if (!previousTransform || !nextTransform || prefersReducedMotion()) return;
  const from = new DOMMatrix(previousTransform), to = new DOMMatrix(nextTransform);
  const distance = Math.hypot(to.e - from.e, to.f - from.f);
  group.animate([{ transform: previousTransform }, { transform: nextTransform }], {
    duration: Math.min(450, Math.max(260, distance * 0.6)), easing: "cubic-bezier(.25, .8, .35, 1)",
  });
}
function draw() {
  const top = app.querySelector(".map-page")?.scrollTop ?? 0, side = app.querySelector(".photo-pane")?.scrollTop ?? 0;
  const focused = document.activeElement?.dataset;
  app.innerHTML = mapPage();
  markOpenedCard();
  app.querySelector(".map-page").scrollTop = top;
  app.querySelector(".photo-pane").scrollTop = side;
  if (focused?.action) [...app.querySelectorAll("[data-action]")].find((button) => button.dataset.action === focused.action && button.dataset.id === focused.id && button.dataset.place === focused.place)?.focus({ preventScroll: true });
}
function updateSelection() {
  const group = app.querySelector("#mapScaleGroup"), previous = getComputedStyle(group).transform;
  group.getAnimations().forEach((animation) => animation.cancel());
  group.style.transform = mapTransform();
  animateMapMove(previous);
  app.querySelector("#mapMarkers").innerHTML = mapMarkers();
  app.querySelector("#mapSelected").innerHTML = mapSelection();
  markOpenedCard();
}
function toast(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  element.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => element.classList.remove("visible"), 3200);
}
window.addEventListener("message", (event) => {
  if (event.source !== parent || event.origin !== location.origin || event.data?.source !== "neareast") return;
  const incoming = event.data;
  if (!Array.isArray(incoming.photos) || !Array.isArray(incoming.places)) return;
  catalog = incoming;
  placesById = new Map(catalog.places.map((place) => [place.id, place]));
  if (incoming.initial && findPhoto(incoming.initial)) {
    activePhoto = opened = incoming.initial;
    stationFilter = "all";
    mapFilters.add(layerKind(displayPlace(findPhoto(activePhoto)).kind));
    visibleCount = Math.max(PAGE_SIZE, filteredPhotos().findIndex((photo) => photo.id === activePhoto) + 1);
    mapFocus = diagramPosition(displayPlace(findPhoto(activePhoto)));
  }
  draw();
  if (incoming.initial) app.querySelector(".is-open")?.scrollIntoView({ block: "nearest" });
});
app.addEventListener("change", (event) => {
  if (event.target.id !== "stationFilter") return;
  stationFilter = event.target.value;
  opened = activePhoto = mapFocus = null;
  visibleCount = PAGE_SIZE;
  draw();
});
app.addEventListener("keydown", (event) => {
  if (event.target.matches('g[role="button"]') && ["Enter", " "].includes(event.key)) {
    event.preventDefault();
    event.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
  if (event.key === "Escape" && opened) {
    const photoId = opened;
    opened = null;
    markOpenedCard();
    [...app.querySelectorAll(".photo-open")].find((button) => button.dataset.id === photoId)?.focus();
  }
});
app.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id, place: placeId } = button.dataset;
  switch (action) {
    case "marker": {
      const target = currentPhotos().find((photo) => photo.placeId === placeId);
      mapFocus = diagramPosition(placesById.get(placeId));
      if (!target) { toast("현재 사진 목록에 이 장소의 사진이 없어요."); break; }
      activePhoto = opened = target.id;
      break;
    }
    case "photo":
      activePhoto = id;
      mapFocus = diagramPosition(displayPlace(findPhoto(id)));
      opened = opened === id ? null : id;
      break;
    case "close-photo": {
      const photoId = opened;
      opened = null;
      [...app.querySelectorAll(".photo-open")].find((candidate) => candidate.dataset.id === photoId)?.focus();
      break;
    }
    case "map-filter":
      mapFilters.has(id) ? mapFilters.delete(id) : mapFilters.add(id);
      opened = activePhoto = mapFocus = null;
      visibleCount = PAGE_SIZE;
      if (mapFilters.has(id) && !catalog.places.some((place) => layerKind(place.kind) === id)) toast("아직 등록된 " + (id === "event" ? "행사" : "가게") + " 정보가 없어요.");
      break;
    case "reset-filters": mapFilters = new Set(["station", "spot"]); stationFilter = "all"; visibleCount = PAGE_SIZE; break;
    case "more-photos": visibleCount += PAGE_SIZE; break;
    case "zoom-in": mapScale = Math.min(2, mapScale + 0.2); break;
    case "zoom-out": mapScale = Math.max(0.8, mapScale - 0.2); break;
    case "zoom-reset": mapScale = 1; mapFocus = null; break;
    case "detail": case "add-plan": case "like": case "save-photo":
      if (findPhoto(id)) emit(action, id);
      return;
    default: return;
  }
  if (SELECTION_ACTIONS.has(action)) {
    updateSelection();
    if (action === "marker") app.querySelector(".is-open")?.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  } else draw();
});
draw();
emit("ready");
