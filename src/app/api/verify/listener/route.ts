import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { hashToken, recordAuditLog } from '@/lib/security';
import { dispatchBusinessWebhook } from '@/lib/webhook';
import { sendPaymentEmail } from '@/lib/mailer';

const listenerSchema = z.object({
  amount: z.number().positive().optional(),
  utr: z.string().min(6).max(40).optional(),
  orderId: z.string().optional(),
  rawText: z.string().max(1000).optional(),
});

/**
 * Extract amount and 12-digit UTR/reference from common Indian bank credit SMS.
 */
function parseBankSms(rawText: string): { amount?: number; utr?: string } {
  const amountMatch = rawText.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i);
  const utrMatch =
    rawText.match(/(?:utr|ref(?:\s*no)?|upi\s*ref|rrn|txn)[:\s#-]*([a-z0-9]{8,22})/i) ??
    rawText.match(/\b(\d{12})\b/);

  const amount = amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : undefined;
  const utr = utrMatch ? utrMatch[1] : undefined;
  return { amount, utr };
}

/**
 * Endpoint for Android SMS / Notification Listener app (e.g. MacroDroid).
 * Supports either explicit { amount, utr } OR { rawText } for automatic bank SMS parsing.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Missing listener token' }, { status: 401 });
    }

    const tokenHash = hashToken(authHeader.slice(7).trim());
    const business = await prisma.business.findFirst({
      where: { listenerTokenHash: tokenHash, isActive: true },
    });

    if (!business) {
      return NextResponse.json({ error: 'Invalid listener token' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = listenerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid listener payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    let { amount, utr } = parsed.data;
    const { orderId, rawText } = parsed.data;

    if ((!amount || !utr) && rawText) {
      const extracted = parseBankSms(rawText);
      amount = amount ?? extracted.amount;
      utr = utr ?? extracted.utr;
    }

    if (!amount || !utr) {
      return NextResponse.json(
        { error: 'Could not determine amount or UTR from payload' },
        { status: 400 }
      );
    }

    const now = new Date();

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const existingUtr = await tx.order.findUnique({ where: { utr } });
      if (existingUtr) {
        return { error: 'UTR_ALREADY_USED' as const };
      }

      const candidate = await tx.order.findFirst({
        where: {
          businessId: business.id,
          status: 'PENDING',
          amount,
          expiresAt: { gt: now },
          ...(orderId ? { orderId } : {}),
        },
        orderBy: { createdAt: 'asc' },
      });

      if (!candidate) {
        return { error: 'NO_MATCHING_ORDER' as const };
      }

      const paid = await tx.order.update({
        where: { id: candidate.id },
        data: {
          status: 'PAID',
          utr,
          verifiedVia: 'ANDROID_LISTENER',
          paidAt: now,
        },
      });

      return { order: paid };
    });

    if ('error' in updatedOrder) {
      return NextResponse.json({ error: updatedOrder.error }, { status: 409 });
    }

    await recordAuditLog({
      businessId: business.id,
      action: 'PAYMENT_VERIFIED_LISTENER',
      actor: 'ANDROID_LISTENER',
      details: { orderId: updatedOrder.order.orderId, amount, utr },
    });

    await dispatchBusinessWebhook(updatedOrder.order.id);
    await sendPaymentEmail({
      to: business.ownerEmail,
      businessName: business.name,
      orderId: updatedOrder.order.orderId,
      amount,
      status: 'PAID',
      utr,
      verifiedVia: 'ANDROID_LISTENER',
    });

    return NextResponse.json({
      verified: true,
      orderId: updatedOrder.order.orderId,
      utr: updatedOrder.order.utr,
      amount,
    });
  } catch (err) {
    console.error('Listener verification error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
