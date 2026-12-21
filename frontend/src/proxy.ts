import { type NextRequest, NextResponse } from "next/server";
import { auth0 } from "./lib/server/auth/auth0";

export async function proxy(request: NextRequest) {
  const response = await auth0.middleware(request);

  const pathname = request.nextUrl.pathname;
  const isProtectedRoute =
    pathname === "/admin" ||
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/") ||
    pathname === "/championships" ||
    pathname.startsWith("/championships/");

  if (isProtectedRoute) {
    const session = await auth0.getSession(request).catch(() => null);

    if (!session) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
