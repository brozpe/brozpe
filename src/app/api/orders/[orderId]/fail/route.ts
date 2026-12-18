import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAuditLog } from '@/lib/security';
import { dispatchBusinessWebhook } from '@/lib/webhook';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const { orderId } = await context.params;
  let reason = 'Payment failed due to page refresh';
  try {
    const body = await req.json();
    if (typeof body?.reason === 'string' && body.reason.trim()) {
      reason = body.reason.trim().slice(0, 200);
    }
  } catch {
    // optional body
  }

  const order = await prisma.order.findUnique({ where: { orderId } });
  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  // Never mark an already PAID order as FAILED
  if (order.status === 'PAID') {
    return NextResponse.json({ status: 'PAID' });
  }

  if (order.status === 'PENDING') {
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: 'FAILED',
        verifiedVia: 'PAGE_REFRESH_CANCEL',
      },
    });

    await recordAuditLog({
      businessId: updated.businessId,
      action: 'PAYMENT_FAILED_REFRESH',
      actor: 'CHECKOUT_CLIENT',
      details: { orderId: updated.orderId, reason },
    });

    await dispatchBusinessWebhook(updated.id);
  }

  return NextResponse.json({ status: 'FAILED', reason });
}
