"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { Photo, PhotoCategory } from "@/lib/neareast-data";
import { api, jsonRequest, type User } from "@/lib/neareast-api";
import { TasteView } from "./taste-view";
import s from "./journal.module.css";

export function AccountPreview({
  tastes,
  photos,
  user,
  onClose,
  onDone,
  onLogout,
}: {
  tastes: PhotoCategory[];
  photos: Photo[];
  user: User | null;
  onClose: () => void;
  onDone: () => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"로그인" | "회원가입">("로그인");
  const [authenticated, setAuthenticated] = useState(!!user);
  const [selection, setSelection] = useState(tastes);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (user) setAuthenticated(true);
  }, [user]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email"));
    const password = String(values.get("password"));
    try {
      if (mode === "회원가입")
        await api(
          "/users",
          jsonRequest("POST", {
            email,
            password,
            nickname: String(values.get("nickname")),
          }),
        );
      await api("/sessions", jsonRequest("POST", { email, password }));
      setAuthenticated(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "로그인에 실패했어요.");
    } finally {
      setBusy(false);
    }
  }
  async function finish() {
    setBusy(true);
    setError("");
    try {
      const photoIds = selection.flatMap((category) => {
        const photo = photos.find((item) => item.category === category);
        return photo ? [photo.id] : [];
      });
      if (photoIds.length)
        await api("/users/me/onboarding", jsonRequest("PUT", { photoIds }));
      await onDone();
      onClose();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "취향 저장에 실패했어요.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={s.uploadDialog}
      aria-labelledby="account-title"
      onClose={() => {
        if (authenticated && !user) void onDone();
        onClose();
      }}
    >
      <div className={s.uploadHeader}>
        <h2 id="account-title">
          {authenticated
            ? user
              ? `${user.nickname}님의 취향`
              : "어떤 장면에 마음이 머무나요?"
            : mode}
        </h2>
        <button
          className="button-quiet"
          aria-label="계정 창 닫기"
          onClick={() => dialog.current?.close()}
        >
          <X size={18} />
        </button>
      </div>
      {authenticated ? (
        <>
          <p>좋아하는 풍경을 고르면 추천의 초기 취향으로 저장돼요.</p>
          <TasteView
            selected={selection}
            onToggle={(category) =>
              setSelection((current) =>
                current.includes(category)
                  ? current.filter((item) => item !== category)
                  : [...current, category],
              )
            }
          />
          <div className={s.accountActions}>
            <button className="button-primary" disabled={busy} onClick={finish}>
              {busy ? "저장 중…" : "내 시선으로 둘러보기"}
            </button>
            <button
              className="button-quiet"
              disabled={busy}
              onClick={async () => {
                await onLogout();
                onClose();
              }}
            >
              로그아웃
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={s.accountModes}>
            {(["로그인", "회원가입"] as const).map((option) => (
              <button
                key={option}
                className="button-quiet"
                aria-pressed={mode === option}
                disabled={busy}
                onClick={() => {
                  setMode(option);
                  setError("");
                }}
              >
                {option}
              </button>
            ))}
          </div>
          <form className={s.uploadForm} onSubmit={submit}>
            <label>
              이메일
              <input name="email" type="email" autoComplete="email" required />
            </label>
            {mode === "회원가입" && (
              <label>
                닉네임
                <input
                  name="nickname"
                  autoComplete="nickname"
                  required
                  maxLength={40}
                />
              </label>
            )}
            <label>
              비밀번호
              <input
                name="password"
                type="password"
                autoComplete={
                  mode === "회원가입" ? "new-password" : "current-password"
                }
                minLength={8}
                maxLength={128}
                required
              />
            </label>
            <button className="button-primary" disabled={busy}>
              {busy ? "처리 중…" : mode}
            </button>
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
