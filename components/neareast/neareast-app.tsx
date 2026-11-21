"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CinematicLanding } from "./cinematic-landing";
import { SiteHeader } from "./site-header";
import { ExploreView } from "./explore-view";
import { MapView } from "./map-view";
import { PlannerView } from "./planner-view";
import { TripTray } from "./trip-tray";
import { SavedView, type SavedTab } from "./saved-view";
import { AccountDialog } from "./account-dialog";
import { MyPageView } from "./my-page-view";
import { LoginRequiredView } from "./login-required-view";
import type { AccountMode } from "@/lib/account-form";
import { PhotoDetailDialog } from "./photo-detail-dialog";
import { CreditsDialog } from "./credits-dialog";
import type { PersonalPhoto } from "./personal-photos";
import type { Photo, SectionId, PhotoCategory } from "@/lib/neareast-data";
import { newTrip, type TripOrigin, type TripPlan } from "@/lib/neareast-trip";
import { fetchSimilarPhotos, useSimilarPhotos } from "@/lib/similar-photos";
import {
  api,
  allItems,
  jsonRequest,
  mapPhoto,
  mapPlan,
  ApiError,
  type ApiPhoto,
  type ApiPlan,
  type Place,
  type User,
} from "@/lib/neareast-api";

// 백엔드 계획 요청이 받는 selectedPhotoIds 최대 개수와 같다
const MAX_TRIP_PHOTOS = 30;
const NO_PHOTO_IDS: string[] = [];
// 닮은 사진 가운데 갈 수 있는 장소의 것을 고르려고 넉넉히 받아 본다
const STAND_IN_CANDIDATES = 12;

export function NeareastApp() {
  const [landing, setLanding] = useState(true),
    [section, setSection] = useState<SectionId>("explore");
  const [detail, setDetail] = useState<Photo | null>(null),
    [credits, setCredits] = useState(false);
  const [focus, setFocus] = useState<string | null>(null),
    [tab, setTab] = useState<SavedTab>("photos");
  const [tastes, setTastes] = useState<PhotoCategory[]>([]),
    [accountOpen, setAccountOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null),
    [photos, setPhotos] = useState<Photo[]>([]);
  const [catalogPlaces, setCatalogPlaces] = useState<Place[]>([]);
  const [allPhotos, setAllPhotos] = useState<Photo[]>([]),
    [personalPhotos, setPersonalPhotos] = useState<PersonalPhoto[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  // 서버가 준 저장 수에는 이때까지의 내 저장이 들어 있다. 그 뒤에 누른 것만 화면에서 더하고 뺀다.
  const [savedAtLoad, setSavedAtLoad] = useState<string[]>([]);
  const [trip, setTrip] = useState<TripPlan>(newTrip),
    [plans, setPlans] = useState<TripPlan[]>([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  // 위치를 알 수 없는 사진은 일정에 넣을 수 없다. 그 사진을 담으면 닮은 장면이 있는 다른 장소의 사진이
  // 대신 담긴다: { 고른 사진: 대신 담긴 사진 }. 화면에는 고른 사진을 보여 준다.
  const [standIns, setStandIns] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [tripOrigin, setTripOrigin] = useState<TripOrigin>("untouched");
  // 새로 담다가 전부 빼면 담기 전 상태로 돌아간다. 그때의 출처를 기억해 둔다.
  const originBeforeNew = useRef<TripOrigin>("untouched");
  const [accountMode, setAccountMode] = useState<AccountMode>("login");
  const pending = useRef(new Set<string>());
  const afterLogin = useRef<(() => void) | null>(null);
  const refresh = useCallback(async () => {
    const [places, profile] = await Promise.all([
      allItems<Place>("/places"),
      api<User>("/users/me").catch((error) => {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }),
    ]);
    const publicPhotos = await allItems<ApiPhoto>("/photos");
    let owned: ApiPhoto[] = [],
      savedPhotos: ApiPhoto[] = [],
      userPlans: ApiPlan[] = [];
    if (profile) {
      [owned, savedPhotos, userPlans] = await Promise.all([
        allItems<ApiPhoto>("/photos?mine=true"),
        allItems<ApiPhoto>("/users/me/saved-photos"),
        allItems<ApiPlan>("/plans"),
      ]);
      userPlans = await Promise.all(
        userPlans.map((plan) => api<ApiPlan>(`/plans/${plan.id}`)),
      );
      const onboarding = await api<{ photoIds: string[] }>(
        "/users/me/onboarding",
      );
      setTastes([
        ...new Set(
          publicPhotos
            .filter((photo) => onboarding.photoIds.includes(photo.id))
            .map((photo) => mapPhoto(photo, places).category),
        ),
      ]);
    } else setTastes([]);
    setUser(profile);
    setCatalogPlaces(places);
    const combined = [
      ...new Map(
        [...publicPhotos, ...savedPhotos, ...owned].map((photo) => [
          photo.id,
          photo,
        ]),
      ).values(),
    ];
    setPhotos(publicPhotos.map((photo) => mapPhoto(photo, places)));
    setAllPhotos(combined.map((photo) => mapPhoto(photo, places)));
    setSaved(savedPhotos.map((photo) => photo.id));
    setSavedAtLoad(savedPhotos.map((photo) => photo.id));
    setPersonalPhotos(
      owned
        .filter((photo) => photo.publicationStatus !== "hidden")
        .map((photo) => ({
          src: `/api/backend/photos/${photo.id}/image`,
          name: photo.title,
          id: photo.id,
        })),
    );
    setPlans(userPlans.map(mapPlan));
    setError("");
    setLoading(false);
  }, []);
  useEffect(() => {
    void refresh().catch((error) => {
      setError(error.message);
      setLoading(false);
    });
  }, [refresh]);
  useEffect(() => {
    function expire() {
      if (!user) return;
      setAccountOpen(true);
      setUser(null);
      setSaved([]);
      setSavedAtLoad([]);
      setPersonalPhotos([]);
      setPlans([]);
      resetTrip();
      setSection("explore");
    }
    window.addEventListener("neareast-auth-expired", expire);
    return () => window.removeEventListener("neareast-auth-expired", expire);
  }, [user]);
  function guard(action: () => void) {
    if (loading) return;
    if (user) action();
    else {
      afterLogin.current = action;
      setAccountMode("login");
      setAccountOpen(true);
    }
  }
  function nav(next: SectionId) {
    setDetail(null);
    setSection(next);
    window.scrollTo(0, 0);
  }
  /** 계정이 바뀌거나 없어졌다. 담은 사진을 비우고 처음 연 상태로 돌린다. */
  function resetTrip() {
    setTrip(newTrip());
    setTripOrigin("untouched");
  }
  /** 담은 사진이 바뀔 때, 이 묶음을 Neary가 어느 대화로 맞을지 정한다. */
  function noteTripChange(previousCount: number, nextCount: number, startsNewTrip: boolean) {
    // Neary 화면에서 담거나 뺀 것은 열려 있는 대화의 일이다.
    if (section === "planner") setTripOrigin("bound");
    else if (startsNewTrip && nextCount > 0) {
      if (tripOrigin !== "new") originBeforeNew.current = tripOrigin;
      setTripOrigin("new");
    } else if (nextCount === 0 && previousCount > 0 && tripOrigin === "new")
      setTripOrigin(originBeforeNew.current);
  }
  async function mutate(key: string, operation: () => Promise<unknown>) {
    if (pending.current.has(key)) return;
    pending.current.add(key);
    setError("");
    try {
      await operation();
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "요청에 실패했어요.");
    } finally {
      pending.current.delete(key);
    }
  }
  const save = (photo: Photo) =>
    guard(() => {
      const key = `save:${photo.id}`;
      if (pending.current.has(key)) return;
      const wasSaved = saved.includes(photo.id);
      const without = (ids: string[]) => ids.filter((id) => id !== photo.id);
      // 누르자마자 반영한다. 서버가 거절하면 되돌리고 이유를 알린다.
      setSaved((ids) => (wasSaved ? without(ids) : [...ids, photo.id]));
      void mutate(key, async () => {
        try {
          await api(`/users/me/saved-photos/${photo.id}`, jsonRequest(wasSaved ? "DELETE" : "PUT"));
        } catch (error) {
          setSaved((ids) => (wasSaved ? [...without(ids), photo.id] : without(ids)));
          throw error;
        }
      });
    });
  /** 화면에 보여 줄 저장 수. 서버가 저장 수를 주지 않으면 숫자를 보여 주지 않는다. */
  const countSaves = (photo: Photo) =>
    photo.apiSaveCount == null
      ? undefined
      : Math.max(0, photo.apiSaveCount + Number(saved.includes(photo.id)) - Number(savedAtLoad.includes(photo.id)));
  /** 담은 목록을 바꾸고, 그 묶음을 Neary가 어느 대화로 맞을지 정한다. */
  function changeTrip(photoIds: string[]) {
    // 빈 상태에서 담기 시작했거나, 이어 갈 대화가 없는 일정을 보다가 담았다면 새 여행이다.
    const startsNewTrip = trip.photoIds.length === 0 || (!!trip.id && !trip.serverPlan?.conversationId);
    noteTripChange(trip.photoIds.length, photoIds.length, startsNewTrip);
    setTrip({ ...newTrip(), photoIds });
  }
  const isFull = () => {
    if (trip.photoIds.length < MAX_TRIP_PHOTOS) return false;
    setError(`사진은 ${MAX_TRIP_PHOTOS}장까지 담을 수 있어요.`);
    return true;
  };
  /**
   * 위치를 알 수 없는 사진을 담는다. 그곳으로 안내할 수는 없으므로, 닮은 장면이 있고 갈 수 있는 장소를 대신 일정에 넣는다.
   */
  async function addStandIn(photo: Photo) {
    if (isFull() || pending.current.has(`stand-in:${photo.id}`)) return;
    pending.current.add(`stand-in:${photo.id}`);
    try {
      const similar = await fetchSimilarPhotos(photo.id, catalogPlaces, STAND_IN_CANDIDATES);
      const standIn = similar.find((candidate) => candidate.placeId && candidate.routeCoordinatesAvailable !== false && !trip.photoIds.includes(candidate.id));
      if (!standIn) {
        setError("이 장면과 닮은, 갈 수 있는 장소를 아직 찾지 못했어요. 사진은 보관함에 저장할 수 있어요.");
        return;
      }
      setStandIns((current) => ({ ...current, [photo.id]: standIn.id }));
      changeTrip([...trip.photoIds, standIn.id]);
      setNotice(`이 사진은 위치를 알 수 없어요. 닮은 장면을 볼 수 있는 곳(${standIn.location})을 대신 일정에 넣었어요.`);
    } catch {
      setError("닮은 장면을 찾지 못했어요. 잠시 후 다시 담아 주세요.");
    } finally {
      pending.current.delete(`stand-in:${photo.id}`);
    }
  }
  const add = (photo: Photo) =>
    guard(() => {
      setError("");
      setNotice("");
      const standInId = standIns[photo.id];
      if (standInId && trip.photoIds.includes(standInId)) {
        // 대신 담긴 장소를 뺀다.
        changeTrip(trip.photoIds.filter((id) => id !== standInId));
        return;
      }
      if (!photo.placeId || photo.routeCoordinatesAvailable === false) {
        void addStandIn(photo);
        return;
      }
      // 담아도 화면은 그대로 둔다. 다 고른 뒤 오른쪽 아래 버튼으로 Neary에게 넘어간다.
      // 같은 장소의 사진도 장면이 다르면 따로 담는다. 무엇을 찍고 싶은지가 추천의 기준이다.
      if (trip.photoIds.includes(photo.id)) changeTrip(trip.photoIds.filter((id) => id !== photo.id));
      else if (!isFull()) changeTrip([...trip.photoIds, photo.id]);
    });
  async function upload(file: File, scene?: Omit<Photo, "image">) {
    const body = new FormData();
    body.set("file", file);
    body.set("title", scene?.title ?? file.name);
    body.set("rightsConfirmed", "true");
    const uploaded = await api<ApiPhoto>("/photos", { method: "POST", body });
    if (scene)
      await api(
        `/photos/${uploaded.id}`,
        jsonRequest("PATCH", {
          subjectPlaceIds: scene.placeId ? [scene.placeId] : [],
          publicationStatus: "published",
          ...(scene.userScene?.hasCoordinates
            ? {
                cameraLatitude: scene.latitude,
                cameraLongitude: scene.longitude,
              }
            : {}),
        }),
      );
    await refresh();
  }
  async function logout() {
    await api("/sessions/current", jsonRequest("DELETE"));
    if (user) {
      sessionStorage.removeItem(`neareast-history:${user.id}`);
      sessionStorage.removeItem(`neareast-job:${user.id}`);
      sessionStorage.removeItem(`neareast-turn:${user.id}`);
    }
    resetTrip();
    setSection("explore");
    await refresh();
  }
  function accountDeleted() {
    // 계정이 이미 없으므로 먼저 로그아웃 상태로 바꾼다. 그대로 두면 세션 만료 안내가 뜬다.
    if (user) {
      sessionStorage.removeItem(`neareast-history:${user.id}`);
      sessionStorage.removeItem(`neareast-job:${user.id}`);
      sessionStorage.removeItem(`neareast-turn:${user.id}`);
    }
    setUser(null);
    resetTrip();
    setSection("explore");
    void refresh().catch((error) => setError(error.message));
  }
  // 대신 담긴 사진의 자리에는 사용자가 고른 사진을 보여 준다.
  const chosenFor = new Map(Object.entries(standIns).filter(([, standInId]) => trip.photoIds.includes(standInId)).map(([chosenId, standInId]) => [standInId, chosenId]));
  const selected = [...trip.photoIds, ...chosenFor.values()];
  const trayPhotos = trip.photoIds.flatMap((photoId) => allPhotos.find((photo) => photo.id === (chosenFor.get(photoId) ?? photoId)) ?? []);
  const similarToDetail = useSimilarPhotos(detail ? [detail.id] : NO_PHOTO_IDS, catalogPlaces, 6);
  return (
    <>
      {landing ? (
        <CinematicLanding
          onStart={() => setLanding(false)}
          onAccount={() => openAccount("login")}
          userNickname={user?.nickname ?? null}
          canSignupStart={!loading && !user}
          onSignupStart={() => openAccount("signup")}
          onLogout={() => void mutate("logout", logout)}
          onOpenMyPage={openMyPage}
        />
      ) : (
        <div className="app-frame">
          <SiteHeader
            active={section}
            selectedCount={trip.photoIds.length}
            onNavigate={nav}
            onAccount={() => openAccount("login")}
            userNickname={user?.nickname ?? null}
            onLogout={() => void mutate("logout", logout)}
            onOpenMyPage={openMyPage}
          />
          {/* 사진 탐색은 갤러리 자리에 직접 불러오는 중이라고 알리므로, 여기서는 다른 탭에만 보인다 */}
          {loading && section !== "explore" && (
            <p role="status" className="page-shell">
              동해의 사진을 불러오고 있어요…
            </p>
          )}
          {error && (
            <div role="alert" className="page-shell integration-alert">
              {error}{" "}
              <button
                className="button-quiet"
                onClick={() =>
                  void refresh().catch((error) => setError(error.message))
                }
              >
                다시 확인
              </button>
            </div>
          )}
          {notice && !error && (
            <p role="status" className="page-shell integration-alert">{notice}</p>
          )}
          <div key={section} className="section-transition">
          {section === "explore" && (
            <ExploreView
              photos={photos}
              scenes={[]}
              countSaves={countSaves}
              guard={guard}
              onPost={uploadScene}
              savedIds={saved}
              selectedIds={selected}
              tastes={tastes}
              onOpenPhoto={setDetail}
              onToggleSave={save}
              onToggleTrip={add}
              onCredits={() => setCredits(true)}
              isLoading={loading}
            />
          )}
          {section === "map" && (
            <MapView
              places={catalogPlaces}
              photos={photos}
              saved={saved}
              onSave={save}
              rail={tastes.length === 1 && tastes.includes("철도")}
              selectedIds={selected}
              initialId={focus}
              onOpenPhoto={setDetail}
              onToggleTrip={add}
            />
          )}
          {(section === "planner" || section === "saved" || section === "mypage") && !user && !loading && (
            <LoginRequiredView title={section === "planner" ? "Neary는 로그인 후 이용할 수 있어요" : "로그인하고 내 기록을 확인하세요"}
              description="마음에 든 사진과 여행 일정을 계정에 보관하고 이어서 볼 수 있어요."
              onLogin={() => openAccount("login")} onSignup={() => openAccount("signup")} />
          )}
          {section === "mypage" && user && (
            <MyPageView currentUser={user} onUserUpdated={setUser}
              onLogout={() => void mutate("logout", logout)} onAccountDeleted={accountDeleted} />
          )}
          {section === "planner" && user && (
            <PlannerView
              key={user.id}
              trip={trip}
              setTrip={(next) => {
                // Neary 화면에서 바뀐 담은 사진은 열려 있는 대화의 것이다.
                setTrip(next);
                setTripOrigin("bound");
              }}
              tripOrigin={tripOrigin}
              onTripBound={() => setTripOrigin("bound")}
              preferred={tastes}
              onSave={() =>
                void refresh().catch((error) => setError(error.message))
              }
              saved={!!trip.id && plans.some((plan) => plan.id === trip.id)}
              photos={allPhotos}
              places={catalogPlaces}
              userId={user.id}
              onOpenSaved={() => { setTab("trips"); nav("saved"); }}
              onOpenPhoto={setDetail}
              onToggleTrip={add}
            />
          )}
          {section === "saved" && user && (
            <SavedView
              photos={allPhotos.filter((photo) => saved.includes(photo.id))}
              allPhotos={allPhotos}
              personalPhotos={personalPhotos}
              onAddPersonalPhoto={(file) => upload(file)}
              onRemovePersonalPhoto={(src) => {
                const photo = personalPhotos.find((item) => item.src === src);
                if (photo?.id)
                  void mutate(`remove:${photo.id}`, () =>
                    api(`/photos/${photo.id}`, jsonRequest("DELETE")),
                  );
              }}
              onRenamePersonalPhoto={async (photoId, name) => {
                // 응답으로 받은 이름을 바로 화면에 반영한다. 전체를 다시 불러오면 저장 직전 값이 돌아올 수 있다.
                const renamed = await api<ApiPhoto>(`/photos/${photoId}`, jsonRequest("PATCH", { title: name }));
                setPersonalPhotos((current) =>
                  current.map((photo) => (photo.id === photoId ? { ...photo, name: renamed.title } : photo)),
                );
                setAllPhotos((current) =>
                  current.map((photo) => (photo.id === photoId ? { ...photo, title: renamed.title, displayTitle: renamed.title } : photo)),
                );
              }}
              plans={plans}
              tab={tab}
              onTabChange={setTab}
              onOpenPhoto={setDetail}
              onToggleSave={save}
              onOpenPlan={(plan) =>
                void mutate(`open:${plan.id}`, async () => {
                  const full = await api<ApiPlan>(`/plans/${plan.id}`);
                  setTrip(mapPlan(full));
                  setTripOrigin("bound");
                  nav("planner");
                })
              }
              onDeletePlan={(plan) =>
                void mutate(`delete:${plan.id}`, () =>
                  api(`/plans/${plan.id}`, jsonRequest("DELETE")),
                )
              }
              onDiscover={() => nav("explore")}
              onCreateTrip={() => {
                // 새 여행은 새 대화에서 시작한다.
                setTrip(newTrip());
                setTripOrigin("new");
                nav("planner");
              }}
            />
          )}
          </div>
          {(section === "explore" || section === "map") && (
            <TripTray
              photos={trayPhotos}
              onPlan={() => nav("planner")}
              onClear={() => {
                noteTripChange(trip.photoIds.length, 0, false);
                setTrip(newTrip());
              }}
            />
          )}
          <PhotoDetailDialog
            photo={detail}
            actionError={error}
            saved={!!detail && saved.includes(detail.id)}
            saveCount={detail ? countSaves(detail) : undefined}
            savedIds={saved}
            selected={!!detail && selected.includes(detail.id)}
            onClose={() => setDetail(null)}
            onSave={save}
            onAdd={add}
            onMap={(photo) => {
              setFocus(photo.id);
              nav("map");
            }}
            onCredits={() => setCredits(true)}
            similarPhotos={similarToDetail}
            onOpenPhoto={setDetail}
          />
          <CreditsDialog
            open={credits}
            photos={photos}
            onClose={() => setCredits(false)}
          />
        </div>
      )}
      {accountOpen && (
        <AccountDialog
          initialMode={accountMode}
          tastes={tastes}
          photos={photos}
          onClose={() => { afterLogin.current = null; setAccountOpen(false); void refresh().catch((error) => setError(error.message)); }}
          onAuthenticated={setUser}
          onDone={async () => {
            await refresh();
            setAccountOpen(false);
            setLanding(false);
            const resume = afterLogin.current;
            afterLogin.current = null;
            resume?.();
          }}
        />
      )}
    </>
  );
  function openAccount(mode: AccountMode) {
    setAccountMode(mode);
    setAccountOpen(true);
  }
  function openMyPage() {
    setLanding(false);
    nav("mypage");
  }
  async function uploadScene(scene: Omit<Photo, "image">, file: File) {
    await upload(file, scene);
  }
}
