import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { hashToken, recordAuditLog } from '@/lib/security';
import { dispatchBusinessWebhook } from '@/lib/webhook';
import { sendPaymentEmail } from '@/lib/mailer';

const merchantVerifySchema = z.object({
  orderId: z.string().min(4),
  utr: z.string().min(6).max(40),
  provider: z.enum(['PAYTM_BUSINESS', 'PHONEPE_BUSINESS', 'BANK_API']),
});

/**
 * Endpoint for Merchant APIs (Paytm Business / PhonePe Business / Bank API).
 * Authenticates via Business Secret Key (`Bearer sk_live_...`).
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Missing secret key' }, { status: 401 });
    }

    const tokenHash = hashToken(authHeader.slice(7).trim());
    const business = await prisma.business.findFirst({
      where: { secretKeyHash: tokenHash, isActive: true },
    });

    if (!business) {
      return NextResponse.json({ error: 'Invalid secret key' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = merchantVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { orderId, utr, provider } = parsed.data;
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const existingUtr = await tx.order.findUnique({ where: { utr } });
      if (existingUtr) {
        return { error: 'UTR_ALREADY_USED' as const };
      }

      const order = await tx.order.findFirst({
        where: {
          orderId,
          businessId: business.id,
          status: 'PENDING',
          expiresAt: { gt: now },
        },
      });

      if (!order) {
        return { error: 'ORDER_NOT_FOUND_OR_EXPIRED' as const };
      }

      const paid = await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'PAID',
          utr,
          verifiedVia: `MERCHANT_API:${provider}`,
          paidAt: now,
        },
      });

      return { order: paid };
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    await recordAuditLog({
      businessId: business.id,
      action: 'PAYMENT_VERIFIED_MERCHANT_API',
      actor: provider,
      details: { orderId, utr },
    });

    await dispatchBusinessWebhook(result.order.id);
    await sendPaymentEmail({
      to: business.ownerEmail,
      businessName: business.name,
      orderId: result.order.orderId,
      amount: result.order.amount,
      status: 'PAID',
      utr,
      verifiedVia: `MERCHANT_API:${provider}`,
    });

    return NextResponse.json({
      verified: true,
      orderId: result.order.orderId,
      utr: result.order.utr,
    });
  } catch (err) {
    console.error('Merchant API verification error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
