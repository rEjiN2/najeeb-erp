import { NextResponse, type NextRequest } from "next/server";

import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from "@/features/auth/constants";
import { refreshSession } from "@/lib/auth-refresh";

const PUBLIC_ROUTES = new Set(["/login"]);

/**
 * Auth gate and session renewal. The access cookie expires first; while the
 * refresh cookie is left, this renews the session (POST /auth/refresh, one
 * request per token) before the page renders and hands the new cookies to
 * both the render and the browser, so nobody is sent to /login mid-use. It
 * only checks cookie presence otherwise (no session lookup); the `(protected)`
 * layout re-checks the real session via GET /auth/me.
 *
 * /login?from=… with a refresh cookie left (a page that got a 401 anyway)
 * tries one renewal and goes back to `from`; if the refresh is really dead,
 * the login page shows. A backend that can't be reached never signs anyone
 * out: the request just continues.
 */
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const access = request.cookies.get(ACCESS_COOKIE_NAME)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE_NAME)?.value;
  const isPublic = PUBLIC_ROUTES.has(pathname);
  const from = searchParams.get("from");
  const rescue =
    pathname === "/login" && from?.startsWith("/") && !from.startsWith("//");

  if (!access && !refresh && !isPublic) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (!access && refresh && (!isPublic || rescue)) {
    const fresh = await refreshSession(refresh);
    if (fresh === "unavailable") return NextResponse.next();
    if (fresh === "expired") {
      if (isPublic) return NextResponse.next();
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("from", `${pathname}${request.nextUrl.search}`);
      const response = NextResponse.redirect(loginUrl);
      response.cookies.delete(REFRESH_COOKIE_NAME);
      return response;
    }
    let response: NextResponse;
    if (rescue && from) {
      response = NextResponse.redirect(new URL(from, request.url));
    } else {
      const jar = new Map(
        request.cookies.getAll().map((c) => [c.name, c.value]),
      );
      for (const { name, value } of fresh.cookies) jar.set(name, value);
      const headers = new Headers(request.headers);
      headers.set(
        "cookie",
        [...jar].map(([name, value]) => `${name}=${value}`).join("; "),
      );
      response = NextResponse.next({ request: { headers } });
    }
    for (const { name, value, options } of fresh.cookies) {
      response.cookies.set(name, value, options);
    }
    return response;
  }

  return NextResponse.next();
}

export const config = {
  // Also skips public/ static assets (images, fonts, etc.) by extension —
  // without this, unauthenticated pages like /login couldn't load their own
  // background image, since the gate would redirect the asset request too.
  matcher: [
    "/((?!api|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|woff|woff2|ttf)$).*)",
  ],
};
