import { ApiError, NetworkError } from "./api/api-client";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./account-form";

// 백엔드 ProfileUpdateDto의 닉네임 제한(2~12자)과 같게 맞춘다
export const MIN_PROFILE_NICKNAME_LENGTH = 2;
export const MAX_PROFILE_NICKNAME_LENGTH = 12;
export const WITHDRAWAL_CONFIRM_TEXT = "회원탈퇴";

export type PasswordFormValues = {
  currentPassword: string;
  newPassword: string;
  newPasswordConfirm: string;
};

export type PasswordFormErrors = Partial<Record<keyof PasswordFormValues, string>>;

export function validateProfileNickname(nickname: string): string | undefined {
  const trimmedNickname = nickname.trim();

  if (trimmedNickname === "") return "닉네임을 입력해 주세요.";
  if (trimmedNickname.length < MIN_PROFILE_NICKNAME_LENGTH) return `닉네임은 ${MIN_PROFILE_NICKNAME_LENGTH}자 이상이어야 해요.`;
  if (trimmedNickname.length > MAX_PROFILE_NICKNAME_LENGTH) return `닉네임은 ${MAX_PROFILE_NICKNAME_LENGTH}자 이하로 입력해 주세요.`;
  return undefined;
}

function validateNewPassword(formValues: PasswordFormValues): string | undefined {
  const { currentPassword, newPassword } = formValues;

  if (newPassword === "") return "새 비밀번호를 입력해 주세요.";
  if (newPassword.length < MIN_PASSWORD_LENGTH) return `새 비밀번호는 ${MIN_PASSWORD_LENGTH}자 이상이어야 해요.`;
  if (newPassword.length > MAX_PASSWORD_LENGTH) return `새 비밀번호는 ${MAX_PASSWORD_LENGTH}자 이하로 입력해 주세요.`;
  if (newPassword === currentPassword) return "지금 비밀번호와 다른 비밀번호를 입력해 주세요.";
  return undefined;
}

export function validatePasswordForm(formValues: PasswordFormValues): PasswordFormErrors {
  const isConfirmMismatch = formValues.newPasswordConfirm !== formValues.newPassword;

  return {
    currentPassword: formValues.currentPassword === "" ? "지금 비밀번호를 입력해 주세요." : undefined,
    newPassword: validateNewPassword(formValues),
    newPasswordConfirm: isConfirmMismatch ? "새 비밀번호가 서로 달라요." : undefined,
  };
}

export function getMyPageErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401:
        return "로그인이 만료됐어요. 다시 로그인해 주세요.";
      case 403:
        return "지금 비밀번호가 맞지 않아요.";
      case 422:
        return "입력한 내용을 다시 확인해 주세요.";
      case 429:
        return "시도가 너무 많아요. 잠시 후 다시 시도해 주세요.";
      default:
        return "저장하지 못했어요. 잠시 후 다시 시도해 주세요.";
    }
  }
  if (error instanceof NetworkError) return "서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.";
  return "알 수 없는 오류가 생겼어요. 잠시 후 다시 시도해 주세요.";
}
