import { NextResponse, type NextRequest } from "next/server";

const LEGACY_PREFIXES = [
  "/v3",
  "/v2",
  "/v2-demo",
  "/funds",
  "/salary",
  "/money-lent",
  "/allowance",
  "/electricity",
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLegacyRoute = LEGACY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (isLegacyRoute) {
    const target = request.nextUrl.clone();
    target.pathname = "/";
    target.search = "";
    return NextResponse.redirect(target);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
