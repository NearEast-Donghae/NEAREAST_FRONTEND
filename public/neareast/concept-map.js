const app = document.getElementById("app");
let picked = [],
  opened = null;
// 가까운 곳은 짧게, 먼 곳도 0.45초 안에 끝나게 한다 (길게 미끄러지면 어지럽다)
const MAP_MOVE_MIN_MS = 260;
const MAP_MOVE_MAX_MS = 450;
const MAP_MOVE_MS_PER_UNIT = 0.6;
// 바로 출발해 빠르게 다가간 뒤 끝에서만 살짝 감속한다
const MAP_MOVE_EASE = "cubic-bezier(.25, .8, .35, 1)";
// 지도 안에서만 바뀌는 동작 — 화면 전체를 다시 그리지 않고 바뀐 부분만 고쳐 CSS 전환이 이어지게 한다
const SELECTION_ACTIONS = new Set(["marker", "photo", "close-photo", "zoom-in", "zoom-out", "zoom-reset"]);
const emit = (action, id) =>
  parent.postMessage({ source: "concept-map", action, id }, location.origin);
const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// 움직이는 도중에 다시 눌러도 끊기지 않도록, 지금 '보이는' 위치에서 다음 위치로 이어서 움직인다
function currentMapTransform() {
  const mapGroup = app.querySelector("#mapScaleGroup");
  if (!mapGroup) return null;

  const visibleTransform = getComputedStyle(mapGroup).transform;
  return visibleTransform && visibleTransform !== "none" ? visibleTransform : mapGroup.style.transform;
}

function getMoveDuration(previousTransform, nextTransform) {
  const from = new DOMMatrix(previousTransform);
  const to = new DOMMatrix(nextTransform);
  const moveDistance = Math.hypot(to.e - from.e, to.f - from.f);
  return Math.min(MAP_MOVE_MAX_MS, Math.max(MAP_MOVE_MIN_MS, moveDistance * MAP_MOVE_MS_PER_UNIT));
}

function animateMapMove(previousTransform) {
  const mapGroup = app.querySelector("#mapScaleGroup");
  const nextTransform = mapGroup?.style.transform;
  if (!previousTransform || !nextTransform || prefersReducedMotion()) return;

  mapGroup.animate([{ transform: previousTransform }, { transform: nextTransform }], {
    duration: getMoveDuration(previousTransform, nextTransform),
    easing: MAP_MOVE_EASE,
  });
}

function markOpenedCard() {
  for (const card of app.querySelectorAll("[data-photo]")) {
    const isOpen = card.dataset.photo === opened;
    card.classList.toggle("is-open", isOpen);
    card.querySelector(".photo-info").inert = !isOpen;
    card.querySelector(".photo-open").setAttribute("aria-expanded", String(isOpen));
  }
}

function markActiveMarker() {
  const activePlace = place(photo(activePhoto));
  for (const marker of app.querySelectorAll(".marker")) {
    marker.classList.toggle("active", PLACES[marker.dataset.place] === activePlace);
  }
}

function draw() {
  const previousTransform = currentMapTransform();
  app.innerHTML = mapPage();
  for (const button of app.querySelectorAll('[data-action="add-plan"]')) {
    if (picked.includes(photo(button.dataset.id).asset))
      button.textContent = "여행에서 빼기";
  }
  markOpenedCard();
  animateMapMove(previousTransform);
}

/** 고른 장소·사진만 바뀔 때: 지도 이동, 표시 점, 아래 안내, 사진 카드만 고친다 */
function updateSelection() {
  const mapGroup = app.querySelector("#mapScaleGroup");
  const previousTransform = currentMapTransform();
  mapGroup.getAnimations().forEach((animation) => animation.cancel());
  mapGroup.style.transform = mapTransform();
  animateMapMove(previousTransform);

  markActiveMarker();
  app.querySelector("#mapSelected").innerHTML = mapSelection();
  markOpenedCard();
}

window.addEventListener("message", (e) => {
  if (
    e.source !== parent ||
    e.origin !== location.origin ||
    e.data?.source !== "neareast"
  )
    return;
  const data = e.data;
  state.likes = BASE_PHOTOS.filter((p) => data.likes.includes(p.asset)).map(
    (p) => p.id,
  );
  state.saved = BASE_PHOTOS.filter((p) => data.saved.includes(p.asset)).map(
    (p) => p.id,
  );
  state.choices = data.rail ? ["rail-donghae"] : defaults.choices;
  picked = data.selected;
  if (data.initial) {
    activePhoto =
      BASE_PHOTOS.find((p) => p.asset === data.initial)?.id ?? activePhoto;
    mapFocus = place(photo(activePhoto));
  }
  draw();
});
app.addEventListener("change", (e) => {
  if (e.target.id === "stationFilter") {
    stationFilter = e.target.value;
    opened = null;
    draw();
  }
});
app.addEventListener("keydown", (e) => {
  if (e.target.matches("g[role=button]") && ["Enter", " "].includes(e.key)) {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
});
app.addEventListener("click", (e) => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const { action, id, place: key } = b.dataset;
  switch (action) {
    case "marker": {
      const target = BASE_PHOTOS.find((p) => p.place === key);
      if (!target) {
        toast(PLACES[key].name + " · " + PLACES[key].description);
        mapFocus = PLACES[key];
        break;
      }
      activePhoto = opened = target.id;
      mapFocus = place(target);
      break;
    }
    case "photo":
      activePhoto = id;
      mapFocus = place(photo(id));
      opened = opened === id ? null : id;
      break;
    case "close-photo":
      opened = null;
      break;
    case "map-filter":
      mapFilters.has(id) ? mapFilters.delete(id) : mapFilters.add(id);
      opened = null;
      break;
    case "reset-filters":
      mapFilters = new Set(["station", "spot"]);
      stationFilter = "all";
      break;
    case "zoom-in":
      mapScale = Math.min(2, mapScale + 0.2);
      break;
    case "zoom-out":
      mapScale = Math.max(0.8, mapScale - 0.2);
      break;
    case "zoom-reset":
      mapScale = 1;
      mapFocus = null;
      break;
    case "detail":
    case "add-plan":
    case "like":
    case "save-photo":
      emit(action, photo(id).asset);
      return;
    default:
      return;
  }

  if (SELECTION_ACTIONS.has(action)) {
    updateSelection();
    if (action === "marker") {
      app.querySelector(".is-open")?.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
    return;
  }

  const top = app.querySelector(".map-page").scrollTop,
    side = app.querySelector(".photo-pane").scrollTop;
  draw();
  app.querySelector(".map-page").scrollTop = top;
  app.querySelector(".photo-pane").scrollTop = side;
});
draw();
emit("ready");
