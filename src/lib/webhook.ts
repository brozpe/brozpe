import { prisma } from './prisma';
import { signWebhookPayload } from './security';

export async function dispatchBusinessWebhook(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { business: true },
  });

  if (!order || !order.business.webhookUrl) {
    return;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const payloadObj = {
    event: order.status === 'PAID' ? 'payment.captured' : `payment.${order.status.toLowerCase()}`,
    orderId: order.orderId,
    businessSlug: order.business.slug,
    amount: order.amount,
    currency: order.currency,
    status: order.status,
    utr: order.utr,
    verifiedVia: order.verifiedVia,
    paidAt: order.paidAt?.toISOString() ?? null,
    customerRef: order.customerRef,
  };

  const payload = JSON.stringify(payloadObj);
  const signature = signWebhookPayload(payload, order.business.webhookSecret, timestamp);

  let statusCode: number | null = null;
  let responseBody: string | null = null;
  let success = false;

  try {
    const res = await fetch(order.business.webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-BrozPe-Signature': signature,
        'X-BrozPe-Timestamp': String(timestamp),
        'User-Agent': 'BrozPe-Webhook/1.0',
      },
      body: payload,
      signal: AbortSignal.timeout(8000),
    });
    statusCode = res.status;
    responseBody = (await res.text()).slice(0, 500);
    success = res.ok;
  } catch (err) {
    responseBody = err instanceof Error ? err.message : 'Webhook delivery failed';
  }

  await prisma.webhookLog.create({
    data: {
      orderId: order.id,
      url: order.business.webhookUrl,
      payload,
      statusCode,
      responseBody,
      success,
      attempt: 1,
    },
  });
}
