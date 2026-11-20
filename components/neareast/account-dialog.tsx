"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { X } from "lucide-react";
import type { Photo, PhotoCategory } from "@/lib/neareast-data";
import { login, signup, type AuthUser } from "@/lib/api/auth-api";
import {
  ACCOUNT_MODE_LABELS,
  MAX_NICKNAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  getAccountErrorMessage,
  hasFormErrors,
  validateAccountForm,
  type AccountFormErrors,
  type AccountFormValues,
  type AccountMode,
} from "@/lib/account-form";
import { apiClient } from "@/lib/api/api-client";
import { FormField } from "./form-field";
import { TasteView } from "./taste-view";
import styles from "./journal.module.css";

const EMPTY_FORM_VALUES: AccountFormValues = { email: "", password: "", nickname: "" };

const ACCOUNT_MODE_DESCRIPTIONS: Record<AccountMode, string> = {
  login: "저장한 여행 일정과 담아둔 장소를 이어서 볼 수 있어요.",
  signup: "가입하면 마음에 든 장면과 여행 일정을 계속 보관할 수 있어요.",
};

const ACCOUNT_SWITCH_PROMPTS: Record<AccountMode, { question: string; nextMode: AccountMode }> = {
  login: { question: "아직 회원이 아니신가요?", nextMode: "signup" },
  signup: { question: "이미 회원이신가요?", nextMode: "login" },
};

type AccountDialogProps = {
  photos: Photo[];
  initialMode?: AccountMode;
  tastes: PhotoCategory[];
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
  onDone: (tastes?: PhotoCategory[]) => Promise<void>;
};

export function AccountDialog({ initialMode = "login", photos, tastes, onClose, onAuthenticated, onDone }: AccountDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [mode, setMode] = useState<AccountMode>(initialMode);
  const [isTasteStep, setIsTasteStep] = useState(false);

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    titleRef.current?.focus();
  }, [isTasteStep, mode]);

  // 새로 가입한 사람만 취향 고르기로 넘어가고, 로그인한 사람은 바로 둘러보기로 간다
  const handleAuthenticated = async (user: AuthUser, mode: AccountMode) => {
    onAuthenticated(user);

    if (mode === "signup") setIsTasteStep(true);
    else await onDone();
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.uploadDialog}
      aria-labelledby="account-dialog-title"
      onClose={onClose}
    >
      <div className={styles.uploadHeader}>
        <div>
          <span className="eyebrow">NEAREAST / 계정</span>
          <h2 ref={titleRef} id="account-dialog-title" tabIndex={-1}>
            {isTasteStep ? "동해에서 만나고 싶은 장면을 골라 주세요" : ACCOUNT_MODE_LABELS[mode]}
          </h2>
          {!isTasteStep && <p className={styles.accountDescription}>{ACCOUNT_MODE_DESCRIPTIONS[mode]}</p>}
        </div>
        <button
          type="button"
          className="button-quiet"
          aria-label="계정 창 닫기"
          onClick={() => dialogRef.current?.close()}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {isTasteStep
        ? <TasteStep photos={photos} initialTastes={tastes} onDone={onDone} />
        : <AccountForm key={mode} mode={mode} onModeChange={setMode} onAuthenticated={handleAuthenticated} />}
    </dialog>
  );
}

type AccountFormProps = {
  mode: AccountMode;
  onModeChange: (mode: AccountMode) => void;
  onAuthenticated: (user: AuthUser, mode: AccountMode) => Promise<void>;
};

function AccountForm({ mode, onModeChange, onAuthenticated }: AccountFormProps) {
  const [formValues, setFormValues] = useState<AccountFormValues>(EMPTY_FORM_VALUES);
  const [formErrors, setFormErrors] = useState<AccountFormErrors>({});
  const [submitErrorMessage, setSubmitErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSignup = mode === "signup";
  const switchPrompt = ACCOUNT_SWITCH_PROMPTS[mode];

  const updateField = (event: ChangeEvent<HTMLInputElement>) => {
    const fieldName = event.target.name as keyof AccountFormValues;

    setFormValues((currentValues) => ({ ...currentValues, [fieldName]: event.target.value }));
    setFormErrors((currentErrors) => ({ ...currentErrors, [fieldName]: undefined }));
  };

  const requestAuthentication = () => {
    const email = formValues.email.trim();
    const { password } = formValues;

    if (isSignup) return signup({ email, password, nickname: formValues.nickname.trim() });
    return login({ email, password });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors = validateAccountForm(mode, formValues);
    setFormErrors(nextErrors);
    setSubmitErrorMessage("");
    if (hasFormErrors(nextErrors)) return;

    setIsSubmitting(true);
    try {
      await onAuthenticated(await requestAuthentication(), mode);
    } catch (error) {
      setSubmitErrorMessage(getAccountErrorMessage(error, mode));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className={styles.uploadForm} onSubmit={handleSubmit} noValidate>
      <FormField
        name="email"
        label="이메일"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={formValues.email}
        errorMessage={formErrors.email}
        onChange={updateField}
      />
      <FormField
        name="password"
        label="비밀번호"
        type="password"
        autoComplete={isSignup ? "new-password" : "current-password"}
        maxLength={MAX_PASSWORD_LENGTH}
        hint={isSignup ? "8자 이상으로 입력해 주세요." : undefined}
        value={formValues.password}
        errorMessage={formErrors.password}
        onChange={updateField}
      />
      {isSignup && (
        <FormField
          name="nickname"
          label="닉네임"
          type="text"
          autoComplete="nickname"
          maxLength={MAX_NICKNAME_LENGTH}
          value={formValues.nickname}
          errorMessage={formErrors.nickname}
          onChange={updateField}
        />
      )}

      {submitErrorMessage !== "" && <p role="alert">{submitErrorMessage}</p>}

      <button type="submit" className={`button-primary ${styles.accountSubmit}`} disabled={isSubmitting}>
        {isSubmitting ? "확인하고 있어요…" : ACCOUNT_MODE_LABELS[mode]}
      </button>

      <p className={styles.accountSwitch}>
        {switchPrompt.question}
        <button type="button" onClick={() => onModeChange(switchPrompt.nextMode)}>
          {ACCOUNT_MODE_LABELS[switchPrompt.nextMode]}
        </button>
      </p>
    </form>
  );
}

type TasteStepProps = {
  photos: Photo[];
  initialTastes: PhotoCategory[];
  onDone: (tastes?: PhotoCategory[]) => Promise<void>;
};

function TasteStep({ photos, initialTastes, onDone }: TasteStepProps) {
  const [selectedTastes, setSelectedTastes] = useState(initialTastes);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  async function finish(skip = false) {
    setIsSaving(true);
    setSaveError("");
    try {
      const photoIds = skip ? [] : selectedTastes.flatMap((category) => {
        const photo = photos.find((item) => item.category === category);
        return photo ? [photo.id] : [];
      });
      if (photoIds.length) await apiClient.put("/users/me/onboarding", {photoIds});
      await onDone(skip ? undefined : selectedTastes);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "취향을 저장하지 못했어요.");
    } finally { setIsSaving(false); }
  }

  const toggleTaste = (category: PhotoCategory) => {
    setSelectedTastes((currentTastes) => (currentTastes.includes(category)
      ? currentTastes.filter((taste) => taste !== category)
      : [...currentTastes, category]));
  };

  return (
    <>
      <p>가입을 마쳤어요. 마음이 가는 장면을 여러 개 골라 주시면 사진 탐색에 먼저 보여 드릴게요. 나중에 골라도 괜찮아요.</p>
      <TasteView selected={selectedTastes} onToggle={toggleTaste} />
      {saveError && <p role="alert">{saveError}</p>}
      <div className={styles.accountActions}>
        <button type="button" className="button-quiet" disabled={isSaving} onClick={() => void finish(true)}>건너뛰기</button>
        <button type="button" className="button-primary" disabled={isSaving} onClick={() => void finish()}>
          내 시선으로 둘러보기
        </button>
      </div>
    </>
  );
}
