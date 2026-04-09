import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { message } from "antd";
import type { AuthUser, AuthResponse } from "../types";
import { loginRequest, registerRequest, fetchMe } from "../services/auth";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  login: async () => {},
  register: async () => {},
  logout: () => {},
});

const ACCESS_KEY = "steel_access_token";
const REFRESH_KEY = "steel_refresh_token";

function saveTokens(data: AuthResponse) {
  localStorage.setItem(ACCESS_KEY, data.access);
  localStorage.setItem(REFRESH_KEY, data.refresh);
}

export function getAccessToken() {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY);
}

function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setIsLoading(false);
      return;
    }
    fetchMe()
      .then((u) => {
        setUser(u);
      })
      .catch(() => {
        clearTokens();
        setUser(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    try {
      const data = await loginRequest(username, password);
      saveTokens(data);
      setUser(data.user);
      message.success("登录成功");
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "登录失败";
      if (errorMessage.includes("401") || errorMessage.includes("No active account") || errorMessage.includes("凭据")) {
        message.error("用户名或密码错误");
      } else {
        message.error(errorMessage);
      }
      throw error;
    }
  }, []);

  const register = useCallback(async (username: string, password: string) => {
    await registerRequest(username, password);
    message.success("注册成功，请使用该账号登录");
  }, []);

  const logout = useCallback(() => {
    clearTokens();
    setUser(null);
    message.success("已退出登录");
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

