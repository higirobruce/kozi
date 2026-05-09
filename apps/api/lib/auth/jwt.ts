import { SignJWT, jwtVerify, type JWTPayload } from 'jose';

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function secret() {
  const v = process.env.NEXTAUTH_SECRET;
  if (!v) throw new Error('NEXTAUTH_SECRET is not set');
  return new TextEncoder().encode(v);
}

export type SessionPayload = JWTPayload & {
  sub: string; // user id
  phone: string;
};

export async function signSession(payload: { userId: string; phone: string }): Promise<string> {
  return await new SignJWT({ phone: payload.phone })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .setIssuer('sme-assistant')
    .setAudience('sme-assistant')
    .sign(secret());
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: 'sme-assistant',
      audience: 'sme-assistant',
    });
    return payload as SessionPayload;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE = 'sme_session';
export const SESSION_MAX_AGE = SESSION_TTL_SECONDS;
