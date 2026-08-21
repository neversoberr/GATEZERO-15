import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

// ============================================================
// Edge middleware — coarse route protection per role.
// Fine-grained checks happen again in pages/APIs (defense in
// depth), but this keeps unauthorized users off dashboards fast.
// ============================================================

const ROUTE_ROLES: { prefix: string; roles: string[] }[] = [
  { prefix: '/admin', roles: ['ADMIN', 'SUPERADMIN'] },
  { prefix: '/org', roles: ['ORGANIZER', 'TEAM'] },
  { prefix: '/promoter', roles: ['PROMOTER'] },
  { prefix: '/checkin', roles: ['CHECKIN', 'ORGANIZER', 'TEAM', 'ADMIN', 'SUPERADMIN'] },
  { prefix: '/account', roles: ['CUSTOMER', 'ORGANIZER', 'TEAM', 'PROMOTER', 'CHECKIN', 'ADMIN', 'SUPERADMIN'] },
];

async function readRole(req: NextRequest): Promise<string | null> {
  const token = req.cookies.get('gz_session')?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.SESSION_SECRET ?? 'dev-secret'));
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const match = ROUTE_ROLES.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));
  if (!match) return NextResponse.next();

  const role = await readRole(req);
  if (!role || !match.roles.includes(role)) {
    const login = req.nextUrl.clone();
    login.pathname = '/auth/login';
    login.searchParams.set('next', pathname);
    login.searchParams.set('denied', match.prefix);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/org/:path*', '/promoter/:path*', '/checkin/:path*', '/account/:path*'],
};
