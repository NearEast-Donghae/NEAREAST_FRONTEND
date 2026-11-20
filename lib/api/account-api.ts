import { apiClient, setCsrfToken } from "./api-client";
import type { AuthUser } from "./auth-api";

export type PasswordChangeRequest = {
  currentPassword: string;
  newPassword: string;
};

export async function updateNickname(nickname: string): Promise<AuthUser> {
  const { id, email, nickname: savedNickname } = await apiClient.patch<AuthUser>("/users/me", { nickname });
  return { id, email, nickname: savedNickname };
}

/** 비밀번호를 바꾸면 백엔드가 지금 기기를 뺀 다른 기기의 로그인을 모두 끊는다. */
export async function changePassword(passwordChangeRequest: PasswordChangeRequest): Promise<void> {
  await apiClient.put<void>("/users/me/password", passwordChangeRequest);
}

export async function deleteAccount(): Promise<void> {
  await apiClient.delete<void>("/users/me");
  setCsrfToken(null);
}
