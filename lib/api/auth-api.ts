import { ApiError, apiClient, setCsrfToken } from "./api-client";

export type AuthUser = {
  id: string;
  email: string;
  nickname: string;
};

export type LoginRequest = {
  email: string;
  password: string;
};

export type SignupRequest = LoginRequest & {
  nickname: string;
};

type AuthResponse = {
  user: AuthUser & { createdAt: string };
  csrfToken: string;
};

const UNAUTHORIZED_STATUS = 401;

function toAuthUser(response: AuthResponse): AuthUser {
  setCsrfToken(response.csrfToken);

  const { id, email, nickname } = response.user;
  return { id, email, nickname };
}

export async function login(loginRequest: LoginRequest): Promise<AuthUser> {
  return toAuthUser(await apiClient.post<AuthResponse>("/auth/login", loginRequest));
}

export async function signup(signupRequest: SignupRequest): Promise<AuthUser> {
  return toAuthUser(await apiClient.post<AuthResponse>("/auth/signup", signupRequest));
}

export async function logout(): Promise<void> {
  await apiClient.post<void>("/auth/logout");
  setCsrfToken(null);
}

/** 로그인 쿠키가 살아 있으면 사용자를, 로그인돼 있지 않으면 null을 돌려준다. */
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    return toAuthUser(await apiClient.get<AuthResponse>("/users/me"));
  } catch (error) {
    const isLoggedOut = error instanceof ApiError && error.status === UNAUTHORIZED_STATUS;
    if (!isLoggedOut) throw error;

    setCsrfToken(null);
    return null;
  }
}
