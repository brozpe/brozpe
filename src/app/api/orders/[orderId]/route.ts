import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { generateUpiQrDataUrl } from '@/lib/upi';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const { orderId } = await context.params;

  const order = await prisma.order.findUnique({
    where: { orderId },
    include: {
      business: {
        select: { name: true, upiId: true, upiName: true },
      },
    },
  });

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  // Auto-expire if past expiresAt and still PENDING
  if (order.status === 'PENDING' && new Date() > order.expiresAt) {
    const expired = await prisma.order.update({
      where: { id: order.id },
      data: { status: 'EXPIRED' },
    });
    return NextResponse.json({
      order: {
        orderId: expired.orderId,
        amount: expired.amount,
        currency: expired.currency,
        status: expired.status,
        expiresAt: expired.expiresAt,
        businessName: order.business.name,
      },
    });
  }

  const qrDataUrl =
    order.status === 'PENDING' ? await generateUpiQrDataUrl(order.upiDeepLink) : null;

  let returnUrl: string | null = null;
  if (order.metadata) {
    try {
      returnUrl = JSON.parse(order.metadata).returnUrl ?? null;
    } catch {
      returnUrl = null;
    }
  }

  return NextResponse.json({
    order: {
      orderId: order.orderId,
      amount: order.amount,
      currency: order.currency,
      status: order.status,
      upiDeepLink: order.upiDeepLink,
      qrDataUrl,
      utr: order.utr,
      paidAt: order.paidAt,
      expiresAt: order.expiresAt,
      businessName: order.business.name,
      returnUrl,
    },
  });
}
