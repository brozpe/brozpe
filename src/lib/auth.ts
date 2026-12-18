import crypto from 'crypto';
import { cookies } from 'next/headers';

const SESSION_COOKIE = 'brozpe_session';

export interface SessionPayload {
  email: string;
  role: 'SUPERADMIN' | 'BUSINESS';
  businessId?: string;
  businessName?: string;
}

function getSecret(): string {
  return process.env.AUTH_SECRET ?? 'brozpe_dev_secret_change_me';
}

export function createSessionToken(data: SessionPayload): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
  const payload = Buffer.from(JSON.stringify({ ...data, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;

    const expectedSig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
    const bufA = Buffer.from(sig);
    const bufB = Buffer.from(expectedSig);
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return null;
    }

    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return {
      email: parsed.email,
      role: parsed.role ?? 'SUPERADMIN',
      businessId: parsed.businessId,
      businessName: parsed.businessName,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export { SESSION_COOKIE };
