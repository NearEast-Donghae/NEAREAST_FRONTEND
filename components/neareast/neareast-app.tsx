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
import { newTrip, type TripPlan } from "@/lib/neareast-trip";
import { useSimilarPhotos } from "@/lib/similar-photos";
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
  const [likes, setLikes] = useState<string[]>([]),
    [saved, setSaved] = useState<string[]>([]);
  const [trip, setTrip] = useState<TripPlan>(newTrip),
    [plans, setPlans] = useState<TripPlan[]>([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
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
    setLikes(combined.filter((photo) => photo.liked).map((photo) => photo.id));
    setSaved(savedPhotos.map((photo) => photo.id));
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
      setLikes([]);
      setPersonalPhotos([]);
      setPlans([]);
      setTrip(newTrip());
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
  const like = (id: string) =>
    guard(
      () =>
        void mutate(`like:${id}`, () =>
          api(
            `/photos/${id}/likes/me`,
            jsonRequest(likes.includes(id) ? "DELETE" : "PUT"),
          ),
        ),
    );
  const save = (photo: Photo) =>
    guard(
      () =>
        void mutate(`save:${photo.id}`, () =>
          api(
            `/users/me/saved-photos/${photo.id}`,
            jsonRequest(saved.includes(photo.id) ? "DELETE" : "PUT"),
          ),
        ),
    );
  const add = (photo: Photo) =>
    guard(() => {
      setError("");
      if (!photo.placeId) {
        setDetail(photo);
        setError(
          "장소가 확인되지 않은 사진이에요. 장소 정보가 있는 사진을 선택해 주세요.",
        );
        return;
      }
      if (photo.routeCoordinatesAvailable === false) {
        setDetail(photo);
        setError("장소 이름은 확인됐지만 이동 기준 좌표가 아직 없어요. 사진은 보관함에 저장할 수 있어요.");
        return;
      }
      // 담아도 화면은 그대로 둔다. 다 고른 뒤 오른쪽 아래 버튼으로 Neary에게 넘어간다.
      if (!trip.photoIds.includes(photo.id) && trip.photoIds.length >= MAX_TRIP_PHOTOS) {
        setError(`사진은 ${MAX_TRIP_PHOTOS}장까지 담을 수 있어요.`);
        return;
      }
      // 같은 장소의 사진도 장면이 다르면 따로 담는다. 무엇을 찍고 싶은지가 추천의 기준이다.
      setTrip((current) => ({
        ...newTrip(),
        photoIds: current.photoIds.includes(photo.id)
          ? current.photoIds.filter((id) => id !== photo.id)
          : [...current.photoIds, photo.id],
      }));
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
    }
    setTrip(newTrip());
    setSection("explore");
    await refresh();
  }
  function accountDeleted() {
    // 계정이 이미 없으므로 먼저 로그아웃 상태로 바꾼다. 그대로 두면 세션 만료 안내가 뜬다.
    if (user) {
      sessionStorage.removeItem(`neareast-history:${user.id}`);
      sessionStorage.removeItem(`neareast-job:${user.id}`);
    }
    setUser(null);
    setTrip(newTrip());
    setSection("explore");
    void refresh().catch((error) => setError(error.message));
  }
  const selected = trip.photoIds;
  const similarToDetail = useSimilarPhotos(detail ? [detail.id] : NO_PHOTO_IDS, catalogPlaces, 6);
  const similarToTrip = useSimilarPhotos(trip.photoIds, catalogPlaces, 12);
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
          {loading && (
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
          <div key={section} className="section-transition">
          {section === "explore" && (
            <ExploreView
              photos={photos}
              scenes={[]}
              likes={likes}
              onLike={like}
              guard={guard}
              onPost={uploadScene}
              savedIds={saved}
              selectedIds={selected}
              tastes={tastes}
              onOpenPhoto={setDetail}
              onToggleSave={save}
              onToggleTrip={add}
              onCredits={() => setCredits(true)}
              similarToTrip={similarToTrip}
            />
          )}
          {section === "map" && (
            <MapView
              places={catalogPlaces}
              photos={photos}
              likes={likes}
              saved={saved}
              onLike={like}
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
              setTrip={setTrip}
              preferred={tastes}
              onSave={() =>
                void refresh().catch((error) => setError(error.message))
              }
              saved={!!trip.id && plans.some((plan) => plan.id === trip.id)}
              photos={allPhotos}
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
                setTrip(newTrip());
                nav("planner");
              }}
            />
          )}
          </div>
          {(section === "explore" || section === "map") && (
            <TripTray
              photos={allPhotos.filter((photo) => trip.photoIds.includes(photo.id))}
              onPlan={() => nav("planner")}
              onClear={() => setTrip(newTrip())}
            />
          )}
          <PhotoDetailDialog
            photo={detail}
            actionError={error}
            liked={!!detail && likes.includes(detail.id)}
            onLike={(photo) => like(photo.id)}
            saved={!!detail && saved.includes(detail.id)}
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
