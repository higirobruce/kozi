import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';

export const ADMIN_SESSION_COOKIE = 'sme_admin_session';
const ADMIN_TTL_SECONDS = 60 * 60 * 24; // 24h

function secret() {
  const v = process.env.NEXTAUTH_SECRET;
  if (!v) throw new Error('NEXTAUTH_SECRET is not set');
  return new TextEncoder().encode(v);
}

export async function signAdminToken(): Promise<string> {
  return await new SignJWT({ role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('admin')
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_TTL_SECONDS}s`)
    .setIssuer('sme-assistant')
    .setAudience('sme-admin')
    .sign(secret());
}

export async function verifyAdminToken(token: string): Promise<boolean> {
  try {
    await jwtVerify(token, secret(), {
      issuer: 'sme-assistant',
      audience: 'sme-admin',
    });
    return true;
  } catch {
    return false;
  }
}

export async function hasAdminSession(): Promise<boolean> {
  const token = cookies().get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return false;
  return await verifyAdminToken(token);
}

export function setAdminCookie(value: string): void {
  cookies().set(ADMIN_SESSION_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: ADMIN_TTL_SECONDS,
  });
}

export function clearAdminCookie(): void {
  cookies().delete(ADMIN_SESSION_COOKIE);
}

export function timingSafeEqual(a: string, b: string): boolean {
  // Constant-time string compare so the login endpoint doesn't leak via timing.
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}
