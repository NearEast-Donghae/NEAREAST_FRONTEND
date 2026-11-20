"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import type { PhotoCategory } from "@/lib/neareast-data";
import { TasteView } from "./taste-view";
import s from "./journal.module.css";

export function AccountPreview({ tastes, onClose, onDone }: {
  tastes: PhotoCategory[];
  onClose: () => void;
  onDone: (tastes?: PhotoCategory[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [mode, setMode] = useState<"로그인" | "회원가입">("로그인");
  const [showTastes, setShowTastes] = useState(false);
  const [selection, setSelection] = useState(tastes);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => { title.current?.focus(); }, [showTastes]);

  return (
    <dialog ref={dialog} className={s.uploadDialog} aria-labelledby="account-preview-title" aria-describedby="account-preview-description" onClose={onClose}>
      <div className={s.uploadHeader}>
        <div>
          <span className="eyebrow">NEAREAST / 계정 미리보기</span>
          <h2 ref={title} id="account-preview-title" tabIndex={-1}>{showTastes ? "어떤 장면에 마음이 머무나요?" : `${mode} 미리보기`}</h2>
        </div>
        <button type="button" className="button-quiet" aria-label="계정 창 닫기" onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
      </div>
      {showTastes ? <>
        <p id="account-preview-description">좋아하는 풍경을 골라보세요. 사진 탐색에 반영되며, 선택하지 않아도 계속 둘러볼 수 있어요.</p>
        <TasteView selected={selection} onToggle={(category) => setSelection((current) => current.includes(category) ? current.filter((item) => item !== category) : [...current, category])} />
        <div className={s.accountActions}>
          <button type="button" className="button-quiet" onClick={() => setShowTastes(false)}>이전</button>
          <button type="button" className="button-quiet" onClick={() => onDone()}>건너뛰기</button>
          <button type="button" className="button-primary" onClick={() => onDone(selection)}>내 시선으로 둘러보기</button>
        </div>
      </> : <>
        <div className={s.accountModes} role="group" aria-label="계정 방식">
          {(["로그인", "회원가입"] as const).map((option) => (
            <button key={option} type="button" className="button-quiet" aria-pressed={mode === option} onClick={() => setMode(option)}>{option}</button>
          ))}
        </div>
        <p id="account-preview-description">아직 계정이 연결되지 않아 실제 로그인이나 회원가입은 할 수 없어요. 개인정보 입력 없이 사진 취향을 고르는 단계만 체험할 수 있어요.</p>
        <div className={s.accountActions}>
          <button type="button" className="button-primary" onClick={() => setShowTastes(true)}>취향 선택 체험 <ArrowRight size={16} aria-hidden="true" /></button>
        </div>
      </>}
    </dialog>
  );
}
