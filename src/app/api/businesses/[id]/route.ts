import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { recordAuditLog } from '@/lib/security';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== 'SUPERADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json();

  if (typeof body.ownerPassword === 'string') {
    if (body.ownerPassword.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }
    const ownerPasswordHash = await bcrypt.hash(body.ownerPassword, 10);
    const business = await prisma.business.update({
      where: { id },
      data: { ownerPasswordHash },
      select: { id: true, name: true },
    });
    await recordAuditLog({
      businessId: business.id,
      action: 'BUSINESS_PASSWORD_CHANGED',
      actor: session.email,
    });
    return NextResponse.json({ ok: true, business });
  }

  if (typeof body.telegramChatId === 'string') {
    const business = await prisma.business.update({
      where: { id },
      data: { telegramChatId: body.telegramChatId.trim() || null },
      select: { id: true, name: true, telegramChatId: true },
    });
    await recordAuditLog({
      businessId: business.id,
      action: 'BUSINESS_TELEGRAM_UPDATED',
      actor: session.email,
      details: { telegramChatId: business.telegramChatId },
    });
    return NextResponse.json({ ok: true, business });
  }

  if (typeof body.ownerEmail === 'string') {
    const email = body.ownerEmail.trim().toLowerCase();
    if (!email.includes('@')) {
      return NextResponse.json({ error: 'Valid email required' }, { status: 400 });
    }
    const business = await prisma.business.update({
      where: { id },
      data: { ownerEmail: email },
      select: { id: true, name: true, ownerEmail: true },
    });
    await recordAuditLog({
      businessId: business.id,
      action: 'BUSINESS_EMAIL_UPDATED',
      actor: session.email,
      details: { ownerEmail: business.ownerEmail },
    });
    return NextResponse.json({ ok: true, business });
  }

  if (typeof body.webhookUrl === 'string') {
    const url = body.webhookUrl.trim();
    const business = await prisma.business.update({
      where: { id },
      data: { webhookUrl: url || null },
      select: { id: true, name: true, webhookUrl: true },
    });
    await recordAuditLog({
      businessId: business.id,
      action: 'BUSINESS_WEBHOOK_UPDATED',
      actor: session.email,
      details: { webhookUrl: business.webhookUrl },
    });
    return NextResponse.json({ ok: true, business });
  }

  if (typeof body.isActive !== 'boolean') {
    return NextResponse.json({ error: 'isActive or ownerPassword required' }, { status: 400 });
  }

  const business = await prisma.business.update({
    where: { id },
    data: { isActive: body.isActive },
    select: { id: true, name: true, isActive: true },
  });

  await recordAuditLog({
    businessId: business.id,
    action: body.isActive ? 'BUSINESS_ACTIVATED' : 'BUSINESS_STOPPED',
    actor: session.email,
  });

  return NextResponse.json({ business });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== 'SUPERADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;

  const business = await prisma.business.delete({
    where: { id },
    select: { id: true, name: true },
  });

  await recordAuditLog({
    action: 'BUSINESS_DELETED',
    actor: session.email,
    details: { businessId: business.id, name: business.name },
  });

  return NextResponse.json({ deleted: true, id: business.id });
}
