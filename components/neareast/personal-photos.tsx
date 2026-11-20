"use client";

import Image from "next/image";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Check, ImagePlus, Pencil, Trash2, X } from "lucide-react";
import { SavedSectionHeading } from "./saved-section-heading";
import s from "./journal.module.css";

export type PersonalPhoto = { src: string; name: string; id?: string };
const formats = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 5 * 1024 * 1024;
const maxPhotos = 20;
// 백엔드가 받는 사진 제목 길이(1~200자)와 같게 맞춘다
const MAX_NAME_LENGTH = 200;

export function PersonalPhotos({
  photos,
  onAdd,
  onRemove,
  onRename,
}: {
  photos: PersonalPhoto[];
  onAdd: (file: File) => Promise<void>;
  onRemove: (src: string) => void;
  onRename: (photoId: string, name: string) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  const startRenaming = (photoId: string, currentName: string) => {
    setEditingId(photoId);
    setDraftName(currentName);
    setError("");
  };

  const saveName = async (event: FormEvent<HTMLFormElement>, photoId: string, currentName: string) => {
    event.preventDefault();
    const nextName = draftName.trim();
    if (nextName === "") {
      setError("사진 이름을 입력해 주세요.");
      return;
    }
    if (nextName === currentName) {
      setEditingId(null);
      return;
    }

    setIsRenaming(true);
    try {
      await onRename(photoId, nextName);
      setEditingId(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "이름을 바꾸지 못했어요.");
    } finally {
      setIsRenaming(false);
    }
  };

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (
      !formats.includes(file.type) ||
      file.size === 0 ||
      file.size > maxBytes
    ) {
      setError("5MB 이하의 JPG, PNG 또는 WebP 사진을 선택해 주세요.");
      return;
    }

    if (
      !window.confirm(
        "직접 촬영했거나 업로드 권한이 있는 사진인가요? 비공개 저장하며 AI 결측 분석에 사용될 수 있습니다.",
      )
    )
      return;
    setError("");
    setChecking(true);
    const src = URL.createObjectURL(file);
    try {
      const image = new window.Image();
      image.src = src;
      await image.decode();
      await onAdd(file);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "사진을 저장하지 못했어요.",
      );
    } finally {
      URL.revokeObjectURL(src);
      setChecking(false);
    }
  }

  return (
    <section
      className={`${s.savedSection} ${s.personalPhotos}`}
      aria-labelledby="personal-photos-title"
    >
      <SavedSectionHeading
        titleId="personal-photos-title"
        title="내가 찍은 사진"
        description="내 계정에 비공개로 저장됩니다. 결측 정보 분석을 위해 사진이 외부 AI로 전송될 수 있어요."
        action={
          <label className="button-primary">
            <ImagePlus size={16} aria-hidden="true" /> 사진 추가
            <input
              type="file"
              className="sr-only"
              accept={formats.join(",")}
              aria-describedby="personal-photo-formats"
              disabled={checking || photos.length >= maxPhotos}
              onChange={add}
            />
          </label>
        }
      />
      <small id="personal-photo-formats">
        JPG, PNG, WebP · 장당 5MB 이하 · 최대 {maxPhotos}장
      </small>
      {checking && <p role="status">사진을 확인하고 있어요.</p>}
      {photos.length >= maxPhotos && (
        <p role="status">
          사진을 더 추가하려면 먼저 보관 중인 사진을 지워 주세요.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {photos.length ? (
        <div className="saved-photo-grid">
          {photos.map(({ src, name, id }) => (
            <article className="saved-photo-card" key={src}>
              <div className="saved-photo-image">
                <Image
                  src={src}
                  alt={name}
                  fill
                  sizes="(max-width: 700px) 88vw, 29vw"
                  unoptimized
                />
              </div>
              {id && editingId === id ? (
                <form className={`saved-photo-copy ${s.renameForm}`} onSubmit={(event) => void saveName(event, id, name)}>
                  <input
                    className={s.renameInput}
                    aria-label="사진 이름"
                    value={draftName}
                    maxLength={MAX_NAME_LENGTH}
                    autoFocus
                    disabled={isRenaming}
                    onChange={(event) => setDraftName(event.target.value)}
                    onFocus={(event) => event.currentTarget.select()}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setEditingId(null);
                    }}
                  />
                  <button type="submit" disabled={isRenaming} aria-label="이름 저장">
                    <Check aria-hidden="true" />
                  </button>
                  <button type="button" disabled={isRenaming} onClick={() => setEditingId(null)} aria-label="이름 바꾸기 취소">
                    <X aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <div className="saved-photo-copy">
                  <div className="min-w-0">
                    <strong className="truncate" title={name}>
                      {name}
                    </strong>
                  </div>
                  <div className={s.photoActions}>
                    {id && (
                      <button type="button" onClick={() => startRenaming(id, name)} aria-label={`${name} 이름 바꾸기`}>
                        <Pencil aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onRemove(src);
                        setError("");
                      }}
                      aria-label={`${name} 지우기`}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="saved-empty">
          <span className="saved-empty-icon">
            <ImagePlus aria-hidden="true" />
          </span>
          <h2>아직 담은 사진이 없어요.</h2>
          <p>여행 중 직접 찍은 첫 장면을 담아보세요.</p>
        </div>
      )}
    </section>
  );
}
