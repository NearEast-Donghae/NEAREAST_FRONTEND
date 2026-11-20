"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ImagePlus, X } from "lucide-react";
import { type Photo } from "@/lib/neareast-data";
import s from "./journal.module.css";

const imageTypes = ["image/jpeg", "image/png", "image/webp"];

export function SceneUpload({
  photos,
  onClose,
  onPost,
}: {
  photos: Photo[];
  onClose: () => void;
  onPost: (scene: Omit<Photo, "image">, file: File) => Promise<void>;
}) {
  const places = photos.filter(
    (photo, index) =>
      photo.placeId &&
      photos.findIndex((p) => p.placeId === photo.placeId) === index,
  );
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("photo");
    const title = String(data.get("title") ?? "").trim();
    const place = places.find((p) => p.id === data.get("place"));
    if (
      !(file instanceof File) ||
      !preview ||
      !imageTypes.includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setError("5MB 이하의 JPG, PNG 또는 WebP 사진을 선택해 주세요.");
      return;
    }
    if (!title || !place || !data.has("rights")) {
      setError("사진 제목과 장소를 입력하고 공유 권한을 확인해 주세요.");
      return;
    }
    const lat = String(data.get("latitude") ?? "");
    const lng = String(data.get("longitude") ?? "");
    if (Boolean(lat) !== Boolean(lng)) {
      setError("촬영 좌표를 입력하려면 위도와 경도를 모두 적어 주세요.");
      return;
    }
    setBusy(true);
    try {
      await onPost(
        {
          ...place,
          id: `scene-${crypto.randomUUID()}`,
          title,
          displayTitle: title,
          photographedAt: String(data.get("capturedAt") ?? ""),
          photographer: "나",
          provider: "나의 장면",
          sourceUrl: "",
          licenseName: "업로더가 공유 권한을 확인한 사진",
          licenseUrl: "",
          attribution: "나의 장면",
          description: "여행자가 직접 남긴 동해의 장면입니다.",
          tags: ["나의 장면", ...place.tags],
          latitude: lat ? Number(lat) : place.latitude,
          longitude: lng ? Number(lng) : place.longitude,
          userScene: { placeId: place.id, hasCoordinates: Boolean(lat) },
        },
        file,
      );
      dialog.current?.close();
    } catch (error) {
      setError(error instanceof Error ? error.message : "업로드에 실패했어요.");
    } finally {
      setBusy(false);
    }
  }

  const today = new Date().toLocaleDateString("sv-SE");
  return (
    <dialog
      ref={dialog}
      className={s.uploadDialog}
      aria-labelledby="scene-upload-title"
      onClose={onClose}
    >
      <div className={s.uploadHeader}>
        <div>
          <span className="eyebrow">YOUR FIELD JOURNAL</span>
          <h2 id="scene-upload-title">나의 장면 올리기</h2>
        </div>
        <button
          type="button"
          className="button-quiet"
          aria-label="장면 올리기 닫기"
          onClick={() => dialog.current?.close()}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <p>
        사진과 장소를 함께 남겨 보세요. 등록하면 사진 탐색에 공개됩니다. 결측
        정보 확인을 위해 사진이 외부 AI로 전송될 수 있어요.
      </p>
      <form className={s.uploadForm} onSubmit={submit}>
        <div className={s.uploadPreview}>
          {preview ? (
            <img
              src={preview}
              alt="선택한 사진 미리보기"
              onError={() => {
                setPreview("");
                setError("사진을 읽을 수 없어요. 다른 파일을 선택해 주세요.");
              }}
            />
          ) : (
            <>
              <ImagePlus size={20} aria-hidden="true" /> 사진 미리보기
            </>
          )}
        </div>
        <label>
          사진 파일 <small>JPG, PNG, WebP · 최대 5MB</small>
          <input
            required
            type="file"
            name="photo"
            accept={imageTypes.join(",")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              const valid =
                file &&
                imageTypes.includes(file.type) &&
                file.size <= 5 * 1024 * 1024;
              setPreview(valid ? URL.createObjectURL(file) : "");
              setError(
                file && !valid
                  ? "5MB 이하의 JPG, PNG 또는 WebP 사진을 선택해 주세요."
                  : "",
              );
            }}
          />
        </label>
        <label>
          사진 제목
          <input
            name="title"
            maxLength={60}
            placeholder="예: 묵호의 느린 오후"
            required
          />
        </label>
        <div className={s.uploadFields}>
          <label>
            사진 속 장소
            <select name="place" required defaultValue="">
              <option value="" disabled>
                장소 선택
              </option>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.location}
                </option>
              ))}
            </select>
          </label>
          <label>
            촬영일 (선택)
            <input
              disabled
              title="날짜만 입력하는 저장 계약은 아직 연결되지 않았습니다"
              type="date"
              name="capturedAt"
              max={today}
            />
          </label>
          <label>
            촬영 위도 (선택)
            <input
              type="number"
              name="latitude"
              step="any"
              min="37.3"
              max="37.7"
              placeholder="37.55"
            />
          </label>
          <label>
            촬영 경도 (선택)
            <input
              type="number"
              name="longitude"
              step="any"
              min="128.8"
              max="129.3"
              placeholder="129.11"
            />
          </label>
        </div>
        <small>좌표를 비워 두면 선택한 장소의 대표 위치에 연결돼요. 촬영일만 입력하는 기능은 저장 형식이 달라 아직 연결하지 않았어요.</small>
        <label className={s.uploadConsent}>
          <input type="checkbox" name="rights" required />
          직접 촬영했거나 공유 권한이 있으며, 개인정보와 비공개 촬영 장소가
          노출되지 않은 사진입니다.
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} type="submit" className="button-primary">
          <ImagePlus size={16} aria-hidden="true" /> 사진 탐색에 추가
        </button>
      </form>
    </dialog>
  );
}
