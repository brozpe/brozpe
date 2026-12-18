import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { generateKeyPair, recordAuditLog } from '@/lib/security';

const createBusinessSchema = z.object({
  name: z.string().min(2).max(60),
  slug: z.string().min(2).max(40).regex(/^[a-z0-9-]+$/),
  upiId: z.string().min(5).includes('@'),
  upiName: z.string().min(2).max(60),
  ownerEmail: z.string().email(),
  ownerPassword: z.string().min(6).max(64),
  webhookUrl: z.string().url().optional().or(z.literal('')),
  telegramChatId: z.string().max(40).optional().or(z.literal('')),
});

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const businesses = await prisma.business.findMany({
    where: session.role === 'BUSINESS' ? { id: session.businessId } : undefined,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      slug: true,
      upiId: true,
      upiName: true,
      ownerEmail: true,
      publicKey: true,
      webhookUrl: true,
      isActive: true,
      createdAt: true,
      _count: {
        select: { orders: true },
      },
    },
  });

  return NextResponse.json({ businesses });
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'SUPERADMIN') {
      return NextResponse.json({ error: 'Only Super Admin can create businesses' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = createBusinessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { name, slug, upiId, upiName, ownerEmail, ownerPassword, webhookUrl, telegramChatId } = parsed.data;
    const existing = await prisma.business.findFirst({
      where: { OR: [{ slug }, { ownerEmail }] },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'Business slug or owner email already exists' },
        { status: 409 }
      );
    }

    const keys = generateKeyPair();
    const ownerPasswordHash = await bcrypt.hash(ownerPassword, 10);

    const business = await prisma.business.create({
      data: {
        name,
        slug,
        upiId,
        upiName,
        ownerEmail,
        ownerPasswordHash,
        publicKey: keys.publicKey,
        secretKeyHash: keys.secretKeyHash,
        listenerTokenHash: keys.listenerTokenHash,
        webhookSecret: keys.webhookSecret,
        webhookUrl: webhookUrl || null,
        telegramChatId: telegramChatId || null,
      },
    });

    await recordAuditLog({
      businessId: business.id,
      action: 'BUSINESS_CREATED',
      actor: session.email,
      details: { name, slug, upiId, ownerEmail },
    });

    return NextResponse.json(
      {
        business: {
          id: business.id,
          name: business.name,
          slug: business.slug,
          upiId: business.upiId,
          upiName: business.upiName,
          ownerEmail: business.ownerEmail,
          publicKey: business.publicKey,
          webhookUrl: business.webhookUrl,
          isActive: business.isActive,
        },
        credentials: {
          secretKey: keys.secretKey,
          listenerToken: keys.listenerToken,
          webhookSecret: keys.webhookSecret,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Create business error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
