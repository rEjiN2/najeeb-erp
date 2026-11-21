import "server-only";

import { cookies } from "next/headers";

import {
  ACCESS_COOKIE_NAME as BACKEND_ACCESS_COOKIE,
  REFRESH_COOKIE_NAME,
} from "@/features/auth/constants";

import { refreshSession } from "./auth-refresh";
import { readErrorBody, reasonFor, type ApiResult } from "./api-types";

export type { ApiFailure, ApiFailureReason, ApiResult } from "./api-types";

type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

function getBaseUrl(): string {
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) {
    throw new Error(
      "API_BASE_URL is not set. Add it to .env.local (see .env.example).",
    );
  }
  return baseUrl.replace(/\/+$/, "");
}

/**
 * fetch against the backend with the caller's access cookie (the backend
 * authenticates by cookie, not bearer header). On a 401 it renews the session
 * once (POST /auth/refresh, shared by parallel callers) and retries once.
 * Renewing rotates the refresh token, so it only happens where the new
 * cookies can be saved (Server Actions, route handlers); a Server Component
 * render gets the 401 as before, and proxy.ts has normally renewed already.
 * Throws when the backend can't be reached, also while renewing.
 */
async function backendFetch(
  path: string,
  init: Omit<RequestInit, "headers"> & { headers?: Record<string, string> },
): Promise<Response> {
  const store = await cookies();
  const send = (accessToken: string | undefined) =>
    fetch(`${getBaseUrl()}${path}`, {
      ...init,
      headers: {
        ...init.headers,
        ...(accessToken
          ? { Cookie: `${BACKEND_ACCESS_COOKIE}=${accessToken}` }
          : {}),
      },
      cache: "no-store",
    });

  const response = await send(store.get(BACKEND_ACCESS_COOKIE)?.value);
  const refreshToken = store.get(REFRESH_COOKIE_NAME)?.value;
  if (response.status !== 401 || !refreshToken) return response;

  try {
    store.set("__probe", "", { maxAge: 0 }); // Throws where cookies are read-only.
  } catch {
    return response;
  }
  const fresh = await refreshSession(refreshToken);
  if (fresh === "unavailable") throw new Error("Session renewal unreachable");
  if (fresh === "expired") return response;
  for (const { name, value, options } of fresh.cookies) {
    store.set(name, value, options);
  }
  return send(fresh.access);
}

/**
 * Server-side request against the backend. Never throws for HTTP/network
 * failures — callers render a state per `reason` instead of falling back to
 * placeholder data.
 */
async function apiRequest<T>(
  method: ApiMethod,
  path: string,
  body?: unknown,
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await backendFetch(path, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, reason: "unavailable", messages: [] };
  }

  if (!response.ok) {
    return {
      ok: false,
      reason: reasonFor(response.status),
      status: response.status,
      ...(await readErrorBody(response)),
    };
  }

  return { ok: true, data: (await response.json()) as T };
}

export function apiGet<T>(path: string): Promise<ApiResult<T>> {
  return apiRequest<T>("GET", path);
}

export function apiSend<T>(
  method: Exclude<ApiMethod, "GET">,
  path: string,
  body?: unknown,
): Promise<ApiResult<T>> {
  return apiRequest<T>(method, path, body);
}

/**
 * Raw GET against the backend with the caller's cookie, for responses that
 * aren't JSON (PDFs, files) and are streamed straight through. Throws only
 * when the backend can't be reached.
 */
export function apiFetchRaw(path: string): Promise<Response> {
  return backendFetch(path, {});
}
