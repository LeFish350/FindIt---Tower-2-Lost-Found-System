// =====================================================================
// services/authService.ts
// Autentikasi admin: login dan logout.
// =====================================================================
import type { LoginResponse } from "../types";
import {
  ApiError,
  USE_MOCK,
  clearAuthToken,
  request,
  setAuthToken,
} from "./api";

export async function loginAdmin(
  username: string,
  password: string,
): Promise<LoginResponse> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (username.trim() !== "admin" || !password.trim()) {
      throw new ApiError(401, "Username atau password salah (mode mock: gunakan username 'admin').");
    }
    const mockRes: LoginResponse = {
      access_token: "mock-admin-jwt-token",
      token_type: "Bearer",
      expires_in: 3600,
    };
    setAuthToken(mockRes.access_token);
    return mockRes;
  }

  const res = await request<LoginResponse>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: username.trim(), password }),
  });

  setAuthToken(res.access_token);
  return res;
}

export function logoutAdmin(): void {
  clearAuthToken();
}
