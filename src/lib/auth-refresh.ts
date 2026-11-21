// Server-side POST /auth/refresh, shared by proxy.ts and the API client. The
// backend rotates the refresh token (the old one stops working), so parallel
// callers holding the same token must share ONE request: one in-flight
// promise per token, kept ~10s so late arrivals with the old token reuse it.

import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from "@/features/auth/constants";

export interface FreshCookie {
  name: string;
  value: string;
  options: {
    path?: string;
    domain?: string;
    maxAge?: number;
    expires?: Date;
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: "lax" | "strict" | "none";
  };
}

/** `cookies` are the backend's Set-Cookie lines; `access` is the new access token. */
export interface Refreshed {
  access: string;
  cookies: FreshCookie[];
}

/** "expired": the refresh token is dead (sign in again). "unavailable":
 * backend unreachable or erroring — never a reason to sign anyone out. */
export type RefreshResult = Refreshed | "expired" | "unavailable";

const SAME_SITE = new Set(["lax", "strict", "none"]);
const inflight = new Map<string, Promise<RefreshResult>>();

function parseSetCookie(line: string): FreshCookie | null {
  const [pair, ...attrs] = line.split(";").map((part) => part.trim());
  const eq = pair?.indexOf("=") ?? -1;
  if (!pair || eq < 1) return null;
  const options: FreshCookie["options"] = {};
  for (const attr of attrs) {
    const i = attr.indexOf("=");
    const key = (i < 0 ? attr : attr.slice(0, i)).toLowerCase();
    const val = i < 0 ? "" : attr.slice(i + 1);
    if (key === "path") options.path = val;
    else if (key === "domain") options.domain = val;
    else if (key === "max-age") options.maxAge = Number(val);
    else if (key === "expires") options.expires = new Date(val);
    else if (key === "httponly") options.httpOnly = true;
    else if (key === "secure") options.secure = true;
    else if (key === "samesite" && SAME_SITE.has(val.toLowerCase())) {
      options.sameSite = val.toLowerCase() as "lax" | "strict" | "none";
    }
  }
  return { name: pair.slice(0, eq), value: pair.slice(eq + 1), options };
}

async function callRefresh(refreshToken: string): Promise<RefreshResult> {
  const base = process.env.API_BASE_URL?.replace(/\/+$/, "");
  if (!base) return "unavailable";
  let response: Response;
  try {
    response = await fetch(`${base}/auth/refresh`, {
      method: "POST",
      headers: { Cookie: `${REFRESH_COOKIE_NAME}=${refreshToken}` },
      cache: "no-store",
    });
  } catch {
    return "unavailable";
  }
  if (response.status === 401 || response.status === 403) return "expired";
  if (!response.ok) return "unavailable";
  const cookies = response.headers
    .getSetCookie()
    .map(parseSetCookie)
    .filter((cookie): cookie is FreshCookie => cookie !== null);
  const access = cookies.find((c) => c.name === ACCESS_COOKIE_NAME)?.value;
  return access ? { access, cookies } : "unavailable";
}

export function refreshSession(refreshToken: string): Promise<RefreshResult> {
  const existing = inflight.get(refreshToken);
  if (existing) return existing;
  const promise = callRefresh(refreshToken);
  inflight.set(refreshToken, promise);
  void promise.then((result) => {
    if (typeof result === "string") inflight.delete(refreshToken);
    else setTimeout(() => inflight.delete(refreshToken), 10_000);
  });
  return promise;
}
