import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { createSessionToken, SESSION_COOKIE } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, recordAuditLog } from '@/lib/security';

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') ?? 'local';
  if (!checkRateLimit(`login:${ip}`, 15, 60_000)) {
    return NextResponse.json({ error: 'Too many login attempts' }, { status: 429 });
  }

  const body = await req.json();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const adminEmail = (process.env.ADMIN_EMAIL ?? 'admin@brozpe.in').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'brozpe2026';

  // 1. Check Super Admin
  if (email === adminEmail && password === adminPassword) {
    const token = createSessionToken({ email, role: 'SUPERADMIN' });
    await recordAuditLog({ action: 'SUPERADMIN_LOGIN', actor: email, ipAddress: ip });
    const res = NextResponse.json({ ok: true, role: 'SUPERADMIN' });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  }

  // 2. Check Business Login (case-insensitive)
  const business = await prisma.business.findFirst({
    where: { ownerEmail: { equals: email, mode: 'insensitive' } },
  });

  if (!business || !business.ownerPasswordHash) {
    await recordAuditLog({ action: 'LOGIN_FAILED', actor: email ?? 'unknown', ipAddress: ip });
    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
  }

  const valid = await bcrypt.compare(password, business.ownerPasswordHash);
  if (!valid) {
    await recordAuditLog({
      businessId: business.id,
      action: 'LOGIN_FAILED',
      actor: email,
      ipAddress: ip,
    });
    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
  }

  if (!business.isActive) {
    return NextResponse.json(
      { error: 'This business account is currently stopped by Super Admin.' },
      { status: 403 }
    );
  }

  const token = createSessionToken({
    email,
    role: 'BUSINESS',
    businessId: business.id,
    businessName: business.name,
  });

  await recordAuditLog({
    businessId: business.id,
    action: 'BUSINESS_LOGIN',
    actor: email,
    ipAddress: ip,
  });

  const res = NextResponse.json({ ok: true, role: 'BUSINESS', businessId: business.id });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
  return res;
}
