"use client";
import { useEffect, useRef, useState } from "react";
import { CinematicLanding } from "./cinematic-landing";
import { SiteHeader } from "./site-header";
import { ExploreView } from "./explore-view";
import { MapView } from "./map-view";
import { PlannerView } from "./planner-view";
import { SavedView, type SavedTab } from "./saved-view";
import { AccountDialog } from "./account-dialog";
import type { AccountMode } from "@/lib/account-form";
import { MyPageView } from "./my-page-view";
import { LoginRequiredView } from "./login-required-view";
import { fetchCurrentUser, logout, type AuthUser } from "@/lib/api/auth-api";
import { ApiError, NetworkError } from "@/lib/api/api-client";
import type { PersonalPhoto } from "./personal-photos";
import { PhotoDetailDialog } from "./photo-detail-dialog";
import { CreditsDialog } from "./credits-dialog";
import {
  photos,
  type Photo,
  type SectionId,
  type PhotoCategory,
} from "@/lib/neareast-data";
import { newTrip, type TripPlan } from "@/lib/neareast-trip";
import s from "./journal.module.css";
const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
const samePlace = (ids: string[]) =>
  photos
    .filter((p) =>
      ids.some(
        (id) => photos.find((x) => x.id === id)?.location === p.location,
      ),
    )
    .map((p) => p.id);
export function NeareastApp() {
  const [landing, setLanding] = useState(true),
    [section, setSection] = useState<SectionId>("explore"),
    [detail, setDetail] = useState<Photo | null>(null),
    [credits, setCredits] = useState(false),
    [focus, setFocus] = useState<string | null>(null),
    [tab, setTab] = useState<SavedTab>("photos"),
    [tastes, setTastes] = useState<PhotoCategory[]>([]),
    [accountOpen, setAccountOpen] = useState(false),
    [personalPhotos, setPersonalPhotos] = useState<PersonalPhoto[]>([]),
    [likes, setLikes] = useState<string[]>([]),
    [saved, setSaved] = useState<string[]>([]),
    [trip, setTrip] = useState<TripPlan>(newTrip),
    [plans, setPlans] = useState<TripPlan[]>([]),
    [scenes, setScenes] = useState<Photo[]>([]),
    [demo, setDemo] = useState(false),
    [pending, setPending] = useState<null | (() => void)>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [accountInitialMode, setAccountInitialMode] = useState<AccountMode>("login");
  const [isSessionChecked, setIsSessionChecked] = useState(false);
  const notice = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    fetchCurrentUser()
      .then(setCurrentUser)
      .catch((error: unknown) => {
        // 백엔드가 꺼져 있어도 로그인 없이 둘러볼 수 있어야 하므로 비로그인으로 시작한다
        const isServerUnavailable = error instanceof NetworkError || error instanceof ApiError;
        if (!isServerUnavailable) throw error;
      })
      .finally(() => setIsSessionChecked(true));
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      // 세션이 이미 만료됐다면(401) 화면에서도 로그아웃 처리만 하면 된다
      const isAlreadyLoggedOut = error instanceof ApiError && error.status === 401;
      if (!isAlreadyLoggedOut) {
        window.alert("로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.");
        return;
      }
    }
    signOutOnScreen();
  };

  // 로그아웃·탈퇴 뒤에는 로그인한 사람만 볼 수 있는 마이페이지에 머물지 않게 한다
  function signOutOnScreen() {
    setCurrentUser(null);
    setSection((currentSection) => (currentSection === "mypage" ? "explore" : currentSection));
  }

  function openAccountDialog(mode: AccountMode = "login") {
    setAccountInitialMode(mode);
    setAccountOpen(true);
  }

  const isLoggedIn = currentUser !== null;

  // 로그인 여부를 확인하는 동안에는 안내 화면이 잠깐 보였다 사라지지 않게 아무것도 그리지 않는다
  function renderLoginRequired(title: string, description: string) {
    if (!isSessionChecked) return null;
    return (
      <LoginRequiredView
        title={title}
        description={description}
        onLogin={() => openAccountDialog("login")}
        onSignup={() => openAccountDialog("signup")}
      />
    );
  }

  function openMyPage() {
    setLanding(false);
    nav("mypage");
  }

  function handleAccountDeleted() {
    signOutOnScreen();
    window.alert("탈퇴가 끝났어요. 그동안 NEAREAST와 함께해 주셔서 고마워요.");
  }

  const sceneUrls = useRef(new Set<string>());
  useEffect(() => {
    const urls = sceneUrls.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);
  useEffect(() => {
    if (pending && !notice.current?.open) notice.current?.showModal();
    if (!pending && notice.current?.open) notice.current.close();
  }, [pending]);
  function guard(fn: () => void) {
    const canUseMemberFeatures = demo || currentUser !== null;
    if (canUseMemberFeatures) fn();
    else setPending(() => fn);
  }
  function nav(next: SectionId) {
    setDetail(null);
    setSection(next);
    window.scrollTo(0, 0);
  }
  const like = (id: string) => guard(() => setLikes((cur) => toggle(cur, id)));
  const save = (p: Photo) =>
    guard(() =>
      setSaved((cur) => {
        if (p.userScene) return toggle(cur, p.id);
        const found = cur.find(
          (id) => photos.find((x) => x.id === id)?.location === p.location,
        );
        return found ? cur.filter((id) => id !== found) : [...cur, p.id];
      }),
    );
  const add = (p: Photo) =>
    guard(() =>
      setTrip((cur) => {
        const found = cur.photoIds.find(
          (id) => photos.find((x) => x.id === id)?.location === p.location,
        );
        return {
          ...cur,
          photoIds: found
            ? cur.photoIds.filter((id) => id !== found)
            : [...cur.photoIds, p.userScene?.placeId ?? p.id],
        };
      }),
    );
  const selected = samePlace(trip.photoIds),
    savedPlaces = [...samePlace(saved), ...scenes.filter((p) => saved.includes(p.id)).map((p) => p.id)];
  return (
    <>
    {landing ? <CinematicLanding
      userNickname={currentUser?.nickname ?? null}
      onStart={() => setLanding(false)}
      canSignupStart={isSessionChecked && currentUser === null}
      onSignupStart={() => openAccountDialog("signup")}
      onAccount={() => openAccountDialog()}
      onLogout={handleLogout}
      onOpenMyPage={openMyPage}
    /> : (
    <div className="app-frame">
      <SiteHeader
        active={section}
        selectedCount={trip.photoIds.length}
        userNickname={currentUser?.nickname ?? null}
        onNavigate={nav}
        onAccount={() => openAccountDialog()}
        onLogout={handleLogout}
        onOpenMyPage={openMyPage}
      />
      {/* 탭을 바꿀 때마다 새 화면이 부드럽게 떠오르도록 key로 다시 그린다 */}
      <div key={section} className="section-transition">
      {section === "explore" && (
        <ExploreView
          savedIds={savedPlaces}
          selectedIds={selected}
          scenes={scenes}
          likes={likes}
          onLike={like}
          guard={guard}
          onPost={(scene, file) => {
            const image = URL.createObjectURL(file);
            sceneUrls.current.add(image);
            setScenes((current) => [{ ...scene, image }, ...current]);
          }}
          tastes={tastes}
          onOpenPhoto={setDetail}
          onToggleSave={save}
          onToggleTrip={add}
          onCredits={() => setCredits(true)}
        />
      )}
      {section === "map" && !isLoggedIn && renderLoginRequired(
        "지도는 로그인 후 이용할 수 있어요",
        "사진 속 장소를 동해 지도에서 찾아보고, 마음에 드는 곳을 여행에 담을 수 있어요.",
      )}
      {section === "map" && isLoggedIn && (
        <MapView
          likes={likes}
          saved={savedPlaces}
          onLike={like}
          onSave={save}
          rail={tastes.includes("철도") && tastes.length === 1}
          photos={photos}
          selectedIds={selected}
          initialId={focus}
          onOpenPhoto={setDetail}
          onToggleTrip={add}
        />
      )}
      {section === "planner" && !isLoggedIn && renderLoginRequired(
        "Neary는 로그인 후 이용할 수 있어요",
        "Neary와 나눈 대화와 함께 짠 여행 일정은 계정에 저장돼요. 로그인하면 바로 이어서 이야기할 수 있어요.",
      )}
      {section === "planner" && isLoggedIn && (
        <PlannerView
          currentUser={currentUser}
          onRequestLogin={() => openAccountDialog()}
          onOpenSaved={() => {
            setTab("trips");
            nav("saved");
          }}
        />
      )}
      {section === "mypage" && currentUser && (
        <MyPageView
          currentUser={currentUser}
          onUserUpdated={setCurrentUser}
          onLogout={handleLogout}
          onAccountDeleted={handleAccountDeleted}
        />
      )}
      {section === "saved" && (
        <SavedView
          photos={[...scenes, ...photos].filter((p) => saved.includes(p.id))}
          allPhotos={photos}
          personalPhotos={personalPhotos}
          onAddPersonalPhoto={(file) => {
            const src = URL.createObjectURL(file);
            sceneUrls.current.add(src);
            setPersonalPhotos((current) => [{ src, name: file.name }, ...current]);
          }}
          onRemovePersonalPhoto={(src) => {
            URL.revokeObjectURL(src);
            sceneUrls.current.delete(src);
            setPersonalPhotos((current) => current.filter((photo) => photo.src !== src));
          }}
          plans={plans}
          tab={tab}
          onTabChange={setTab}
          onOpenPhoto={setDetail}
          onToggleSave={save}
          onOpenPlan={(p) => {
            setTrip(p);
            nav("planner");
          }}
          onDeletePlan={(p) =>
            setPlans((cur) => cur.filter((x) => x.id !== p.id))
          }
          onDiscover={() => nav("explore")}
          onCreateTrip={() => {
            setTrip(newTrip());
            nav("planner");
          }}
        />
      )}
      </div>
      {section !== "explore" && section !== "planner" && (
        <footer className="compact-footer">
          <span>NEAREAST / 동해 여행 기록</span>
          <button onClick={() => setCredits(true)}>사진 출처와 이용조건</button>
          <span>현재 탭 한정 체험</span>
        </footer>
      )}
      <PhotoDetailDialog
        photo={detail}
        liked={!!detail && likes.includes(detail.id)}
        onLike={(p) => like(p.id)}
        saved={!!detail && savedPlaces.includes(detail.id)}
        selected={!!detail && selected.includes(detail.userScene?.placeId ?? detail.id)}
        onClose={() => setDetail(null)}
        onSave={save}
        onAdd={add}
        onMap={(p) => {
          setFocus(p.userScene?.placeId ?? p.id);
          nav("map");
        }}
        onCredits={() => setCredits(true)}
      />
      <CreditsDialog open={credits} onClose={() => setCredits(false)} />
      <dialog
        ref={notice}
        aria-labelledby="demo-title"
        onCancel={() => setPending(null)}
        style={{
          margin: "auto",
          width: "min(420px,92vw)",
          background: "transparent",
          color: "#f3f2e9",
        }}
      >
        <div className={s.panel} style={{ margin: 0 }}>
          <span className="eyebrow">NEAREAST / PREVIEW</span>
          <h2 id="demo-title">회원 기능 체험</h2>
          <p>
            실제 서비스에서는 로그인이 필요한 기능입니다. 이 미리보기는 계정을
            만들지 않으며, 선택·사진·일정은 새로고침하면 사라져요.
          </p>
          <div className={s.row} style={{ marginTop: 18 }}>
            <button
              className="button-primary"
              onClick={() => {
                setDemo(true);
                pending?.();
                setPending(null);
              }}
            >
              저장 없이 체험 계속
            </button>
            <button className="button-quiet" onClick={() => setPending(null)}>
              취소
            </button>
          </div>
        </div>
      </dialog>
    </div>
    )}
    {accountOpen && (
      <AccountDialog
        initialMode={accountInitialMode}
        tastes={tastes}
        onClose={() => setAccountOpen(false)}
        onAuthenticated={setCurrentUser}
        onDone={(selection) => {
          if (selection) setTastes(selection);
          setAccountOpen(false);
          // 첫 화면에서 로그인했을 때만 사진 탐색으로 보내고, 지도·Neary 등에서 로그인하면 그 화면에 그대로 머문다
          if (landing) nav("explore");
          setLanding(false);
        }}
      />
    )}
    </>
  );
}
