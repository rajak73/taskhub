import { NextResponse, type NextRequest } from "next/server";

/**
 * Cheap first gate: no session cookie → login page. The real checks (valid
 * session, role, account status) happen in the pages and layouts via guards.
 */
const PROTECTED = ["/app", "/admin", "/onboarding", "/pending", "/change-password"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(p + "/")) && !req.cookies.has("th_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*", "/admin/:path*", "/onboarding", "/pending", "/change-password"] };
