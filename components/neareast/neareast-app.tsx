"use client";
import { useEffect, useRef, useState } from "react";
import { CinematicLanding } from "./cinematic-landing";
import { SiteHeader } from "./site-header";
import { ExploreView } from "./explore-view";
import { MapView } from "./map-view";
import { PlannerView } from "./planner-view";
import { SavedView, type SavedTab } from "./saved-view";
import { AccountPreview } from "./account-preview";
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
  const notice = useRef<HTMLDialogElement>(null);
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
    if (demo) fn();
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
    {landing ? <CinematicLanding onStart={() => setLanding(false)} onAccount={() => setAccountOpen(true)} /> : (
    <div className="app-frame">
      <SiteHeader
        active={section}
        selectedCount={trip.photoIds.length}
        onNavigate={nav}
        onAccount={() => setAccountOpen(true)}
      />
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
          onNavigate={nav}
          onCredits={() => setCredits(true)}
        />
      )}
      {section === "map" && (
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
      {section === "planner" && (
        <PlannerView
          trip={trip}
          setTrip={setTrip}
          preferred={[
            ...tastes,
            ...photos
              .filter((p) => likes.includes(p.id) || saved.includes(p.id))
              .map((p) => p.category),
            ...scenes
              .filter((p) => likes.includes(p.id) || saved.includes(p.id))
              .map((p) => p.category),
          ]}
          onSave={() => {
            setPlans((cur) => [trip, ...cur.filter((p) => p.id !== trip.id)]);
            setTab("trips");
          }}
          saved={plans.includes(trip)}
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
      <AccountPreview
        tastes={tastes}
        onClose={() => setAccountOpen(false)}
        onDone={(selection) => {
          if (selection) setTastes(selection);
          setAccountOpen(false);
          setLanding(false);
          nav("explore");
        }}
      />
    )}
    </>
  );
}
