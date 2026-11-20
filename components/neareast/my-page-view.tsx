"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { changePassword, deleteAccount, updateNickname } from "@/lib/api/account-api";
import type { AuthUser } from "@/lib/api/auth-api";
import { hasFormErrors } from "@/lib/account-form";
import {
  MAX_PROFILE_NICKNAME_LENGTH,
  WITHDRAWAL_CONFIRM_TEXT,
  getMyPageErrorMessage,
  validatePasswordForm,
  validateProfileNickname,
  type PasswordFormErrors,
  type PasswordFormValues,
} from "@/lib/my-page-form";
import { FormField } from "./form-field";
import styles from "./my-page.module.css";

const EMPTY_PASSWORD_FORM: PasswordFormValues = { currentPassword: "", newPassword: "", newPasswordConfirm: "" };

type FormStatus = { kind: "success" | "error"; message: string } | null;

type MyPageViewProps = {
  currentUser: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onLogout: () => void;
  onAccountDeleted: () => void;
};

export function MyPageView({ currentUser, onUserUpdated, onLogout, onAccountDeleted }: MyPageViewProps) {
  return (
    <main className={`page-shell ${styles.page}`}>
      <header className={styles.pageHeader}>
        <span className="eyebrow">NEAREAST / 마이페이지</span>
        <h1>{currentUser.nickname} 님의 계정</h1>
        <p>{currentUser.email}</p>
      </header>

      <ProfileSection currentUser={currentUser} onUserUpdated={onUserUpdated} />
      <PasswordSection />
      <section className={styles.section} aria-labelledby="my-page-logout-title">
        <div className={styles.sectionHeading}>
          <h2 id="my-page-logout-title">로그아웃</h2>
          <p>이 기기에서 로그아웃해요. 저장한 일정과 대화는 그대로 남아요.</p>
        </div>
        <button type="button" className="button-quiet" onClick={onLogout}>로그아웃</button>
      </section>
      <WithdrawalSection onAccountDeleted={onAccountDeleted} />
    </main>
  );
}

function StatusMessage({ status }: { status: FormStatus }) {
  if (status === null) return null;

  return (
    <p className={status.kind === "success" ? styles.success : styles.error} role={status.kind === "error" ? "alert" : "status"}>
      {status.message}
    </p>
  );
}

function ProfileSection({ currentUser, onUserUpdated }: Pick<MyPageViewProps, "currentUser" | "onUserUpdated">) {
  const [nickname, setNickname] = useState(currentUser.nickname);
  const [nicknameError, setNicknameError] = useState<string>();
  const [status, setStatus] = useState<FormStatus>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isUnchanged = nickname.trim() === currentUser.nickname;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const validationError = validateProfileNickname(nickname);
    setNicknameError(validationError);
    setStatus(null);
    if (validationError) return;

    setIsSaving(true);
    try {
      const updatedUser = await updateNickname(nickname.trim());
      onUserUpdated(updatedUser);
      setStatus({ kind: "success", message: "닉네임을 바꿨어요." });
    } catch (error) {
      setStatus({ kind: "error", message: getMyPageErrorMessage(error) });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className={styles.section} aria-labelledby="my-page-profile-title">
      <div className={styles.sectionHeading}>
        <h2 id="my-page-profile-title">프로필</h2>
        <p>다른 화면에서 보이는 이름이에요.</p>
      </div>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.readOnly}>
          <span>이메일</span>
          <strong>{currentUser.email}</strong>
        </div>
        <FormField
          name="nickname"
          label="닉네임"
          type="text"
          autoComplete="nickname"
          maxLength={MAX_PROFILE_NICKNAME_LENGTH}
          hint={`2~${MAX_PROFILE_NICKNAME_LENGTH}자로 입력해 주세요.`}
          value={nickname}
          errorMessage={nicknameError}
          onChange={(event) => setNickname(event.target.value)}
        />
        <StatusMessage status={status} />
        <button type="submit" className="button-primary" disabled={isSaving || isUnchanged}>
          {isSaving ? "저장하고 있어요…" : "닉네임 저장"}
        </button>
      </form>
    </section>
  );
}

function PasswordSection() {
  const [formValues, setFormValues] = useState<PasswordFormValues>(EMPTY_PASSWORD_FORM);
  const [formErrors, setFormErrors] = useState<PasswordFormErrors>({});
  const [status, setStatus] = useState<FormStatus>(null);
  const [isSaving, setIsSaving] = useState(false);

  const updateField = (event: ChangeEvent<HTMLInputElement>) => {
    const fieldName = event.target.name as keyof PasswordFormValues;

    setFormValues((currentValues) => ({ ...currentValues, [fieldName]: event.target.value }));
    setFormErrors((currentErrors) => ({ ...currentErrors, [fieldName]: undefined }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors = validatePasswordForm(formValues);
    setFormErrors(nextErrors);
    setStatus(null);
    if (hasFormErrors(nextErrors)) return;

    setIsSaving(true);
    try {
      await changePassword({ currentPassword: formValues.currentPassword, newPassword: formValues.newPassword });
      setFormValues(EMPTY_PASSWORD_FORM);
      setStatus({ kind: "success", message: "비밀번호를 바꿨어요. 다른 기기에서는 다시 로그인해야 해요." });
    } catch (error) {
      setStatus({ kind: "error", message: getMyPageErrorMessage(error) });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className={styles.section} aria-labelledby="my-page-password-title">
      <div className={styles.sectionHeading}>
        <h2 id="my-page-password-title">비밀번호 변경</h2>
        <p>비밀번호 변경은 준비 중이에요.</p>
      </div>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <FormField
          name="currentPassword"
          label="지금 비밀번호"
          type="password"
          autoComplete="current-password"
          value={formValues.currentPassword}
          errorMessage={formErrors.currentPassword}
          onChange={updateField}
        />
        <FormField
          name="newPassword"
          label="새 비밀번호"
          type="password"
          autoComplete="new-password"
          hint="8자 이상으로 입력해 주세요."
          value={formValues.newPassword}
          errorMessage={formErrors.newPassword}
          onChange={updateField}
        />
        <FormField
          name="newPasswordConfirm"
          label="새 비밀번호 확인"
          type="password"
          autoComplete="new-password"
          value={formValues.newPasswordConfirm}
          errorMessage={formErrors.newPasswordConfirm}
          onChange={updateField}
        />
        <StatusMessage status={status} />
        <button type="submit" className="button-primary" disabled={true}>
          {isSaving ? "바꾸고 있어요…" : "비밀번호 변경"}
        </button>
      </form>
    </section>
  );
}

function WithdrawalSection({ onAccountDeleted }: Pick<MyPageViewProps, "onAccountDeleted">) {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  return (
    <section className={`${styles.section} ${styles.dangerSection}`} aria-labelledby="my-page-withdrawal-title">
      <div className={styles.sectionHeading}>
        <h2 id="my-page-withdrawal-title">회원 탈퇴</h2>
        <p>회원 탈퇴는 준비 중이에요. 현재 계정과 저장된 기록은 유지돼요.</p>
      </div>
      <button type="button" className={styles.dangerButton} disabled title="회원 탈퇴는 준비 중이에요" onClick={() => setIsConfirmOpen(true)}>회원 탈퇴</button>
      {isConfirmOpen && (
        <WithdrawalDialog onClose={() => setIsConfirmOpen(false)} onAccountDeleted={onAccountDeleted} />
      )}
    </section>
  );
}

function WithdrawalDialog({ onClose, onAccountDeleted }: { onClose: () => void; onAccountDeleted: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [confirmText, setConfirmText] = useState("");
  const [status, setStatus] = useState<FormStatus>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const isConfirmed = confirmText.trim() === WITHDRAWAL_CONFIRM_TEXT;

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isConfirmed) return;

    setIsDeleting(true);
    try {
      await deleteAccount();
      onAccountDeleted();
    } catch (error) {
      setStatus({ kind: "error", message: getMyPageErrorMessage(error) });
      setIsDeleting(false);
    }
  };

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="withdrawal-dialog-title" onClose={onClose}>
      <h2 id="withdrawal-dialog-title">정말 탈퇴할까요?</h2>
      <p>계정, Neary 대화, 저장한 일정과 장소가 모두 지워져요. 지운 정보는 되돌릴 수 없어요.</p>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <FormField
          name="withdrawalConfirm"
          label={`확인을 위해 “${WITHDRAWAL_CONFIRM_TEXT}”를 입력해 주세요`}
          type="text"
          autoComplete="off"
          value={confirmText}
          onChange={(event) => setConfirmText(event.target.value)}
        />
        <StatusMessage status={status} />
        <div className={styles.dialogActions}>
          <button type="button" className="button-quiet" onClick={() => dialogRef.current?.close()}>취소</button>
          <button type="submit" className={styles.dangerButton} disabled={!isConfirmed || isDeleting}>
            {isDeleting ? "탈퇴하고 있어요…" : "탈퇴하기"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
