import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAuditLog } from '@/lib/security';
import { dispatchBusinessWebhook } from '@/lib/webhook';
import { sendPaymentEmail } from '@/lib/mailer';

export async function POST(req: NextRequest) {
  try {
    const update = await req.json();
    const cb = update?.callback_query;
    if (!cb) {
      return NextResponse.json({ ok: true });
    }

    const allowedChatId = process.env.TELEGRAM_CHAT_ID;
    if (allowedChatId && String(cb.from?.id) !== String(allowedChatId)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const [action, orderId] = String(cb.data ?? '').split(':');
    if (!orderId || (action !== 'approve' && action !== 'reject')) {
      return NextResponse.json({ ok: true });
    }

    const now = new Date();
    const order = await prisma.order.findUnique({ where: { orderId } });

    if (!order || order.status !== 'PENDING') {
      await answerCallback(cb.id, 'Order already processed or not found.');
      return NextResponse.json({ ok: true });
    }

    const newStatus = action === 'approve' ? 'PAID' : 'FAILED';
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: newStatus,
        verifiedVia: 'TELEGRAM_APPROVE',
        paidAt: action === 'approve' ? now : null,
      },
      include: { business: true },
    });

    await recordAuditLog({
      businessId: updated.businessId,
      action: action === 'approve' ? 'PAYMENT_APPROVED_TELEGRAM' : 'PAYMENT_REJECTED_TELEGRAM',
      actor: `TG:${cb.from?.id}`,
      details: { orderId: updated.orderId, amount: updated.amount },
    });

    if (action === 'approve') {
      await dispatchBusinessWebhook(updated.id);
    }

    await sendPaymentEmail({
      to: updated.business.ownerEmail,
      businessName: updated.business.name,
      orderId: updated.orderId,
      amount: updated.amount,
      status: updated.status,
      verifiedVia: updated.verifiedVia,
    });

    await answerCallback(cb.id, action === 'approve' ? '✅ Marked as PAID' : '❌ Marked as FAILED');
    await editTelegramMessage(
      cb.message?.chat?.id,
      cb.message?.message_id,
      `${action === 'approve' ? '✅ *APPROVED*' : '❌ *REJECTED*'} — Order \`${orderId}\` (₹${updated.amount.toFixed(2)})`
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Telegram webhook error:', err);
    return NextResponse.json({ ok: true });
  }
}

async function answerCallback(callbackQueryId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ callback_query_id: callbackQueryId, text }),
  });
}

async function editTelegramMessage(chatId: number | string, messageId: number, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId || !messageId) return;
  await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'Markdown',
    }),
  });
}
