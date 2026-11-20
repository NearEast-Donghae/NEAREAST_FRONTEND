import { ApiError, NetworkError } from "./api/api-client";

export type AccountMode = "login" | "signup";

export type AccountFormValues = {
  email: string;
  password: string;
  nickname: string;
};

export type AccountFormErrors = Partial<Record<keyof AccountFormValues, string>>;

// 백엔드 LoginDto·SignupDto의 제한과 같게 맞춘다
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_NICKNAME_LENGTH = 40;

export const ACCOUNT_MODE_LABELS: Record<AccountMode, string> = {
  login: "로그인",
  signup: "회원가입",
};

function validateEmail(email: string): string | undefined {
  if (email.trim() === "") return "이메일을 입력해 주세요.";
  if (!EMAIL_PATTERN.test(email.trim())) return "이메일 형식이 올바르지 않아요.";
  return undefined;
}

function validatePassword(password: string): string | undefined {
  if (password === "") return "비밀번호를 입력해 주세요.";
  if (password.length < MIN_PASSWORD_LENGTH) return `비밀번호는 ${MIN_PASSWORD_LENGTH}자 이상이어야 해요.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `비밀번호는 ${MAX_PASSWORD_LENGTH}자 이하로 입력해 주세요.`;
  return undefined;
}

function validateNickname(nickname: string): string | undefined {
  if (nickname.trim() === "") return "닉네임을 입력해 주세요.";
  if (nickname.trim().length > MAX_NICKNAME_LENGTH) return `닉네임은 ${MAX_NICKNAME_LENGTH}자 이하로 입력해 주세요.`;
  return undefined;
}

export function validateAccountForm(mode: AccountMode, formValues: AccountFormValues): AccountFormErrors {
  const formErrors: AccountFormErrors = {
    email: validateEmail(formValues.email),
    password: validatePassword(formValues.password),
  };

  if (mode === "signup") {
    formErrors.nickname = validateNickname(formValues.nickname);
  }

  return formErrors;
}

export function hasFormErrors(formErrors: Partial<Record<string, string>>): boolean {
  return Object.values(formErrors).some((message) => message !== undefined);
}

function getApiErrorMessage(error: ApiError, mode: AccountMode): string {
  switch (error.status) {
    case 401:
      return "이메일 또는 비밀번호가 맞지 않아요.";
    case 409:
      return "이미 가입된 이메일이에요. 로그인해 주세요.";
    case 422:
      return "입력한 내용을 다시 확인해 주세요.";
    case 429:
      return "시도가 너무 많아요. 잠시 후 다시 시도해 주세요.";
    default:
      return `${ACCOUNT_MODE_LABELS[mode]}에 실패했어요. 잠시 후 다시 시도해 주세요.`;
  }
}

export function getAccountErrorMessage(error: unknown, mode: AccountMode): string {
  if (error instanceof ApiError) return getApiErrorMessage(error, mode);
  if (error instanceof NetworkError && error.isTimeout) return "응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.";
  if (error instanceof NetworkError) return "서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.";
  return "알 수 없는 오류가 생겼어요. 잠시 후 다시 시도해 주세요.";
}
