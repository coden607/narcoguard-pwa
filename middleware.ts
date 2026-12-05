import { NextResponse, type NextRequest } from "next/server"
import { LEGACY_ALIAS_HOST, PRODUCTION_ORIGIN } from "@/lib/auth-origin"

/**
 * The Vercel alias is not a home for the app: www is canonical. A request that
 * arrives on the alias is sent to the same path on www, so auth cookies,
 * redirect targets and email links never split across two hosts. Preview
 * deployments and localhost have their own hosts and are never redirected.
 */
export function middleware(request: NextRequest) {
  if (request.nextUrl.hostname === LEGACY_ALIAS_HOST) {
    const url = new URL(request.nextUrl.pathname + request.nextUrl.search, PRODUCTION_ORIGIN)
    return NextResponse.redirect(url, 308)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
