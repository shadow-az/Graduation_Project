import api from "./api";
import type { AuthResponse, AuthUser } from "../types";

export async function loginRequest(
  username: string,
  password: string,
): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>("/auth/login/", {
    username,
    password,
  });
  return data;
}

export async function registerRequest(
  username: string,
  password: string,
): Promise<AuthUser> {
  const { data } = await api.post<AuthUser>("/auth/register/", {
    username,
    password,
  });
  return data;
}

export async function fetchMe(): Promise<AuthUser> {
  const { data } = await api.get<AuthUser>("/auth/me/");
  return data;
}

