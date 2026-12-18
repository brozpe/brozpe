import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, hashToken, recordAuditLog } from '@/lib/security';
import { buildUpiDeepLink, generateUpiQrDataUrl } from '@/lib/upi';
import { sendTelegramOrderAlert } from '@/lib/telegram';

const createOrderSchema = z.object({
  amount: z.number().positive().max(100000),
  customerRef: z.string().max(120).optional(),
  businessId: z.string().optional(),
  note: z.string().max(80).optional(),
  returnUrl: z.string().url().optional(),
});

export async function GET(req: NextRequest) {
  const businessId = req.nextUrl.searchParams.get('businessId');
  const orders = await prisma.order.findMany({
    where: businessId ? { businessId } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      business: {
        select: { name: true, slug: true },
      },
    },
  });

  return NextResponse.json({ orders });
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') ?? 'local';
    if (!checkRateLimit(`orders:${ip}`, 100, 60_000)) {
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid order payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const authHeader = req.headers.get('authorization');
    let business = null;

    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const tokenHash = hashToken(token);
      business = await prisma.business.findFirst({
        where: { secretKeyHash: tokenHash, isActive: true },
      });
    } else if (parsed.data.businessId) {
      business = await prisma.business.findUnique({
        where: { id: parsed.data.businessId, isActive: true },
      });
    }

    if (!business) {
      return NextResponse.json({ error: 'Unauthorized or invalid business' }, { status: 401 });
    }

    const orderId = `BP_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min expiry

    const upiDeepLink = buildUpiDeepLink({
      upiId: business.upiId,
      upiName: business.upiName,
      amount: parsed.data.amount,
      orderId,
      note: parsed.data.note,
    });

    const qrDataUrl = await generateUpiQrDataUrl(upiDeepLink);

    const order = await prisma.order.create({
      data: {
        orderId,
        businessId: business.id,
        amount: parsed.data.amount,
        status: 'PENDING',
        upiDeepLink,
        customerRef: parsed.data.customerRef ?? null,
        metadata: parsed.data.returnUrl ? JSON.stringify({ returnUrl: parsed.data.returnUrl }) : null,
        expiresAt,
      },
    });

    await recordAuditLog({
      businessId: business.id,
      action: 'ORDER_CREATED',
      actor: authHeader ? 'API_KEY' : 'DASHBOARD',
      ipAddress: ip,
      details: { orderId, amount: parsed.data.amount },
    });

    await sendTelegramOrderAlert({
      orderId,
      businessName: business.name,
      amount: parsed.data.amount,
      chatId: business.telegramChatId,
    });

    return NextResponse.json(
      {
        order: {
          id: order.id,
          orderId: order.orderId,
          amount: order.amount,
          currency: order.currency,
          status: order.status,
          upiDeepLink: order.upiDeepLink,
          qrDataUrl,
          expiresAt: order.expiresAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Create order error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
