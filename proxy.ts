import { NextResponse, type NextRequest } from "next/server";
import { verifyJwt } from "@/lib/auth/jwt";
import { AUTH_COOKIE_NAME } from "@/lib/auth/constants";

// Note: Public routes (`/`, `/about`, `/network`, `/membership`, `/opportunities`,
// `/events-calendar`, `/resources`, `/ecosystem`, `/join`, `/login`, `/contact`) remain open.
// Administrative & Business Intelligence Hub prefixes require a verified HMAC-SHA256 session.
const PROTECTED_PREFIXES = [
  "/dashboard",
  "/members",
  "/directory",
  "/settings",
  "/portal",
  "/dues",
  "/events",
  "/marketplace",
  "/opportunity-admin",
  "/growth-admin",
  "/connections",
  "/referrals",
  "/communications",
  "/sponsorships",
  "/milestones",
  "/stories",
  "/checkin",
  "/documents",
  "/meetings",
  "/board",
  "/voting",
  "/committees",
  "/analytics",
  "/advocacy",
];

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected) {
    const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-evo-pathname", pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const sessionCookie = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const user = sessionCookie ? verifyJwt(sessionCookie) : null;

  if (!user || !user.sub) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-evo-pathname", pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
