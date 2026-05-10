import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/auth/jwt';
import { ADMIN_SESSION_COOKIE, verifyAdminToken } from '@/lib/admin/session';

const ADMIN_LOGIN_PATHS = new Set(['/admin/login', '/api/admin/login']);

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const isAdminScope = path.startsWith('/admin') || path.startsWith('/api/admin');
  const isApi = path.startsWith('/api/');

  if (isAdminScope) {
    if (ADMIN_LOGIN_PATHS.has(path)) {
      return NextResponse.next();
    }

    // The legacy POST /api/admin/subscription/activate also accepts an
    // x-admin-key header for curl-driven scripts — let that through; the
    // route still validates the header itself.
    if (req.headers.get('x-admin-key')) {
      return NextResponse.next();
    }

    const adminToken = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    const isAdmin = adminToken ? await verifyAdminToken(adminToken) : false;
    if (isAdmin) return NextResponse.next();

    if (isApi) return NextResponse.json({ error: 'ADMIN_REQUIRED' }, { status: 401 });
    const loginUrl = new URL('/admin/login', req.url);
    if (path !== '/admin') loginUrl.searchParams.set('next', path);
    return NextResponse.redirect(loginUrl);
  }

  // Existing user-scope guard (/sme + /api/sme).
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;
  if (!session) {
    if (isApi) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('next', path);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/sme/:path*', '/api/sme/:path*', '/admin/:path*', '/api/admin/:path*'],
};
