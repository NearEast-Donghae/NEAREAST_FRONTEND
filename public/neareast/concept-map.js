const app = document.getElementById("app");
let picked = [],
  opened = null;
const emit = (action, id) =>
  parent.postMessage({ source: "concept-map", action, id }, location.origin);
function draw() {
  app.innerHTML = mapPage();
  for (const button of app.querySelectorAll('[data-action="add-plan"]')) {
    if (picked.includes(photo(button.dataset.id).asset))
      button.textContent = "여행에서 빼기";
  }
  const card = opened && app.querySelector(`[data-photo="${opened}"]`);
  if (card) {
    card.classList.add("is-open");
    card.querySelector(".photo-info").inert = false;
    card.querySelector(".photo-open").setAttribute("aria-expanded", "true");
  }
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
        return;
      }
      activePhoto = opened = target.id;
      break;
    }
    case "photo":
      activePhoto = id;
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
  const top = app.querySelector(".map-page").scrollTop,
    side = app.querySelector(".photo-pane").scrollTop;
  draw();
  app.querySelector(".map-page").scrollTop = top;
  app.querySelector(".photo-pane").scrollTop = side;
  if (action === "marker")
    app.querySelector(".is-open")?.scrollIntoView({ block: "nearest" });
});
draw();
emit("ready");
