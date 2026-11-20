"use client";

import Image from "next/image";
import { useState, type ChangeEvent } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { SavedSectionHeading } from "./saved-section-heading";
import s from "./journal.module.css";

export type PersonalPhoto = { src: string; name: string; id?: string };
const formats = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 5 * 1024 * 1024;
const maxPhotos = 20;

export function PersonalPhotos({
  photos,
  onAdd,
  onRemove,
}: {
  photos: PersonalPhoto[];
  onAdd: (file: File) => Promise<void>;
  onRemove: (src: string) => void;
}) {
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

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
          {photos.map(({ src, name }) => (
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
              <div className="saved-photo-copy">
                <div className="min-w-0">
                  <strong className="truncate" title={name}>
                    {name}
                  </strong>
                </div>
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
