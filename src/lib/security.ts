import crypto from 'crypto';
import { prisma } from './prisma';

/**
 * Hash a secret key or listener token using SHA-256 before storing or comparing.
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generate prefixed random keys for businesses.
 */
export function generateKeyPair() {
  const publicKey = `pk_live_${crypto.randomBytes(12).toString('hex')}`;
  const secretKey = `sk_live_${crypto.randomBytes(24).toString('hex')}`;
  const listenerToken = `lst_${crypto.randomBytes(24).toString('hex')}`;
  const webhookSecret = `whsec_${crypto.randomBytes(24).toString('hex')}`;

  return {
    publicKey,
    secretKey,
    secretKeyHash: hashToken(secretKey),
    listenerToken,
    listenerTokenHash: hashToken(listenerToken),
    webhookSecret,
  };
}

/**
 * Sign a webhook payload with HMAC-SHA256 using timestamp + payload to prevent replay attacks.
 */
export function signWebhookPayload(payload: string, secret: string, timestamp: number): string {
  const signedContent = `${timestamp}.${payload}`;
  return crypto.createHmac('sha256', secret).update(signedContent).digest('hex');
}

/**
 * Timing-safe string comparison.
 */
export function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Simple in-memory sliding window rate limiter.
 */
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, limit = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) {
    return false;
  }
  entry.count += 1;
  return true;
}

/**
 * Record an immutable security audit log.
 */
export async function recordAuditLog(params: {
  businessId?: string;
  action: string;
  actor: string;
  ipAddress?: string;
  details?: Record<string, unknown>;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        businessId: params.businessId ?? null,
        action: params.action,
        actor: params.actor,
        ipAddress: params.ipAddress ?? null,
        details: params.details ? JSON.stringify(params.details) : null,
      },
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}
