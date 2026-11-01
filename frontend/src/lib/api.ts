import axios from "axios";

const normalizeApiUrl = (): string => {
  const envUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (envUrl) {
    let clean = envUrl.replace(/\/+$/, "");
    if (!clean.endsWith("/api/v1")) {
      clean = `${clean}/api/v1`;
    }
    return clean;
  }
  return "http://localhost:5000/api/v1";
};

export const API_BASE_URL = normalizeApiUrl();

// Diagnostic helper: check if deployed on remote domain but still pointing to localhost
export const isLocalhostOnRemoteHost = (): boolean => {
  if (typeof window === "undefined") return false;
  const isRemote =
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1";
  return isRemote && API_BASE_URL.includes("localhost");
};

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 45000, // 45 seconds to allow cloud backends (Render/Railway) to spin up from sleep
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use(
  (config) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("token");
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && typeof window !== "undefined") {
      if (!window.location.pathname.includes("/login")) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export default api;
