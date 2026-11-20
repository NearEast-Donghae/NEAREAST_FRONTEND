import { ApiError, apiClient } from "./api-client";
import type { User } from "../neareast-api";
export type AuthUser = User;
export type LoginRequest = { email: string; password: string };
export type SignupRequest = LoginRequest & { nickname: string };
export async function login(credentials: LoginRequest): Promise<AuthUser> {
  await apiClient.post("/sessions", credentials);
  return apiClient.get<AuthUser>("/users/me");
}
export async function signup(credentials: SignupRequest): Promise<AuthUser> {
  await apiClient.post("/users", credentials);
  return login({email: credentials.email, password: credentials.password});
}
export async function logout(): Promise<void> {
  await apiClient.delete("/sessions/current");
}
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try { return await apiClient.get<AuthUser>("/users/me"); }
  catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}
