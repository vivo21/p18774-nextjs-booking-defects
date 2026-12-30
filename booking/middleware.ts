import { NextResponse, type NextRequest } from "next/server";

/**
 * Test-user injection point. A real deployment would verify a session cookie
 * or an SSO token here; the benchmark deliberately keeps this deterministic.
 */
function resolveUser(request: NextRequest): string {
  return (
    request.headers.get("x-user-id") ||
    request.headers.get("x-test-user") ||
    request.cookies.get("bk_user")?.value ||
    "u_acme_admin"
  );
}

export function middleware(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-user-id", resolveUser(request));
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/api/:path*"],
};
