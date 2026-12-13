import { refreshAccessToken } from "@/lib/axios/auth";
import env from "@/lib/env";
import { useAuthStore } from "@/lib/stores/auth";
import { useShopSession } from "@/lib/stores/shop-session";
import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { toast } from "sonner";

const axiosInstance = axios.create({
  baseURL: env.VITE_API_URL,
  withCredentials: true
});

axiosInstance.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

// Mọi request 401 trong lúc đang refresh dùng chung 1 lần gọi /auth/refresh
let refreshPromise: Promise<string> | null = null;

/** Hết phiên: xoá token và phiên cửa hàng; chỉ chuyển /login khi ở trang /admin (plan §8, E4). */
function endSession() {
  useAuthStore.getState().clear();
  useShopSession.getState().logout();
  if (window.location.pathname.startsWith("/admin")) {
    window.location.assign("/login");
  }
}

const LOCKED_MESSAGE = "This account has been locked";

// Token đã báo "bị khoá": nhiều request cùng lúc của một phiên chỉ ra một toast (plan quan-ly-nguoi-dung §6.5)
let lockedToken: string | null = null;

/** 403 `LOCK_ACCOUNT` (tài khoản vừa bị khoá): đăng xuất phiên + toast nguyên văn message server, mỗi phiên một lần. */
function handleLockedAccount(error: AxiosError<{ errorCode?: string; message?: string }>) {
  const token = String(error.config?.headers?.Authorization ?? "");
  if (token && token === lockedToken) return;
  lockedToken = token;
  toast.error(error.response?.data?.message || LOCKED_MESSAGE);
  endSession();
}

axiosInstance.interceptors.response.use(
  (response) => response,

  async (error: AxiosError<{ errorCode?: string; message?: string }>) => {
    const originalRequest = error.config as RetriableConfig | undefined;

    if (error.response?.status === 403 && error.response.data?.errorCode === "LOCK_ACCOUNT") {
      handleLockedAccount(error);
      return Promise.reject(error);
    }

    // Chỉ thử refresh với 401 của request đã đăng nhập (có refresh token), mỗi request tối đa 1 lần
    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      !useAuthStore.getState().refreshToken
    ) {
      return Promise.reject(error);
    }
    originalRequest._retry = true;

    try {
      refreshPromise ??= refreshAccessToken().finally(() => {
        refreshPromise = null;
      });
      const newToken = await refreshPromise;
      originalRequest.headers.Authorization = `Bearer ${newToken}`;
      return axiosInstance(originalRequest);
    } catch (refreshError) {
      // Mọi request đang chờ cùng nhận lỗi (trước đây bị treo vĩnh viễn)
      endSession();
      return Promise.reject(refreshError);
    }
  }
);

export default axiosInstance;
